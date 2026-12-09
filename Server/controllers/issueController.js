// Comments (POST/GET /api/issues/:id/comments) live in
// controllers/commentController.js, routes/commentRoutes.js — nested under
// /:id/comments in routes/issueRoutes.js.
//
// Image handling (Multer/Cloudinary) is wired into createIssue below via
// utils/uploadToCloudinary.js — no longer deferred.

const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const Issue = require('../models/Issue');
const IssueVote = require('../models/IssueVote');
const User = require('../models/User');
const StatusHistory = require('../models/StatusHistory');
const Notification = require('../models/Notification');
const EmailOutbox = require('../models/EmailOutbox');
const AppError = require('../utils/AppError');
const { resolveDepartmentForCategory } = require('./categoryController');
const { uploadIssueImages, deleteIssueImages } = require('../utils/uploadToCloudinary');
const { emitToIssueAdmins, emitToIssueRoom, emitToUser } = require('../config/socket');
const { buildIssueStatusEmail } = require('../utils/sendEmail');
const { sendSuccess } = require('../utils/apiResponse');
const { canTransitionIssueStatus } = require('../utils/issueStatusTransitions');

const STATUS_LABELS = {
  pending: 'Pending',
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

const UPVOTE_MILESTONES = new Set([5, 10, 25, 50, 100]);

const populateIssueRefs = (query) =>
  query
    .populate('category', 'name color icon')
    .populate('department', 'name')
    .populate('reportedBy', 'name avatar')
    .populate('assignedTo', 'name avatar');

// @desc   Create a new issue — auto-routed to a department via its category
// @route  POST /api/issues
// @access Citizen
const createIssue = asyncHandler(async (req, res, next) => {
  const { title, description, category, lng, lat, address } = req.body;

  // This is the auto-routing mechanism itself: the department is derived
  // from the category, never trusted from the client body.
  let department;
  try {
    department = await resolveDepartmentForCategory(category);
  } catch (error) {
    return next(error); // AppError from resolveDepartmentForCategory (400)
  }

  // req.files comes from the upload.array('images', MAX_ISSUE_IMAGES) middleware in
  // issueRoutes.js — already validated for type/size/count by Multer.
  const { urls: images, publicIds } = await uploadIssueImages(req.files);

  let session;
  let issue;
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      [issue] = await Issue.create(
        [{
          title,
          description,
          category,
          department,
          reportedBy: req.user._id,
          location: { type: 'Point', coordinates: [lng, lat] },
          address,
          images,
        }],
        { session }
      );

      // The initial timeline entry is committed with the report itself.
      await StatusHistory.create(
        [{ issue: issue._id, fromStatus: null, toStatus: 'pending', changedBy: req.user._id }],
        { session }
      );
    });
  } catch (error) {
    await deleteIssueImages(publicIds);
    throw error;
  } finally {
    if (session) await session.endSession();
  }

  // Admin dashboard: new issue counter increments live
  emitToIssueAdmins(issue.department, 'newIssue', {
    issueId: issue._id,
    title: issue.title,
    department: issue.department,
  });

  const populatedIssue = await populateIssueRefs(Issue.findById(issue._id));
  sendSuccess(res, populatedIssue, { statusCode: 201 });
});

// @desc   List issues with filters: category, status, department,
//         lng/lat/radius (geospatial), page, limit
// @route  GET /api/issues
// @access Public
const getIssues = asyncHandler(async (req, res) => {
  const { category, status, department, lng, lat, radius, page, limit } = req.query;

  const filter = {};
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (department) filter.department = department;

  const usingGeo = lng !== undefined && lat !== undefined;
  if (usingGeo) {
    filter.location = {
      $near: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radius,
      },
    };
  }

  const skip = (page - 1) * limit;

  let query = Issue.find(filter).skip(skip).limit(limit);
  // $near already sorts by distance — an explicit sort would conflict with it,
  // so only apply the default newest-first sort when no geo filter is active.
  if (!usingGeo) {
    query = query.sort({ createdAt: -1 });
  }
  query = populateIssueRefs(query);

  // $near sorts by distance and cannot be used in countDocuments (which runs an aggregation pipeline).
  // $geoWithin with $centerSphere counts matching documents within the radius without requiring sort.
  const countFilter = usingGeo
    ? {
        ...filter,
        location: {
          $geoWithin: {
            $centerSphere: [[lng, lat], radius / 6378100],
          },
        },
      }
    : filter;

  const [issues, total] = await Promise.all([query, Issue.countDocuments(countFilter)]);

  sendSuccess(res, issues, { meta: { pagination: { page, limit, total } } });
});

// Department queue is private and derives its department from the signed-in
// staff/admin account. Clients can narrow to issues assigned to themselves,
// but can never choose another department or assignee.
const getQueueIssues = asyncHandler(async (req, res, next) => {
  if (!req.user.department) {
    return next(new AppError('Your account is not assigned to a department', 403));
  }

  const { status, assignedToMe, page, limit } = req.query;
  const filter = { department: req.user.department };
  if (status) filter.status = status;
  if (assignedToMe === 'true') filter.assignedTo = req.user._id;

  const skip = (page - 1) * limit;
  const [issues, total] = await Promise.all([
    populateIssueRefs(Issue.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)),
    Issue.countDocuments(filter),
  ]);

  sendSuccess(res, issues, { meta: { pagination: { page, limit, total } } });
});

// @desc   The logged-in citizen's own reported issues
// @route  GET /api/issues/mine
// @access Citizen
const getMyIssues = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const skip = (page - 1) * limit;

  const filter = { reportedBy: req.user._id };

  const [issues, total] = await Promise.all([
    populateIssueRefs(Issue.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)),
    Issue.countDocuments(filter),
  ]);

  sendSuccess(res, issues, { meta: { pagination: { page, limit, total } } });
});

// @desc   Full issue detail with populated refs
// @route  GET /api/issues/:id
// @access Public
const getIssueById = asyncHandler(async (req, res, next) => {
  const issue = await populateIssueRefs(Issue.findById(req.params.id));
  if (!issue) {
    return next(new AppError('Issue not found', 404));
  }
  // Status timeline — embedded directly in
  // the detail response rather than a separate endpoint, since the detail
  // page always needs both together. Comments stay separate (own
  // pagination, can legitimately grow long).
  const statusHistory = await StatusHistory.find({ issue: issue._id })
    .sort({ createdAt: 1 })
    .populate('changedBy', 'name avatar role');

  sendSuccess(res, { ...issue.toObject(), statusHistory });
});

// @desc   Update status, assignee, priority, or rejection reason.
//         Writes a StatusHistory record for every change. Staff and Dept
//         Admins are scoped to their own department; Super Admin can update
//         any issue — this scoping isn't spelled out in the API doc's
//         endpoint table, but matches the role permissions described in
//         section 2 of the project doc (Staff/Dept Admin act within their
//         own department).
// @route  PATCH /api/issues/:id/status
// @access Staff / Dept Admin / Super Admin
const updateIssueStatus = asyncHandler(async (req, res, next) => {
  const session = await mongoose.startSession();
  let issueId;
  let statusEvent;
  let notificationPayload;

  try {
    await session.withTransaction(async () => {
      const issue = await Issue.findById(req.params.id).session(session);
      if (!issue) {
        throw new AppError('Issue not found', 404);
      }

      if (
        req.user.role !== 'super_admin' &&
        (!req.user.department || String(req.user.department) !== String(issue.department))
      ) {
        throw new AppError('You can only update issues within your own department', 403);
      }

      const { status, assignedTo, priority, rejectionReason, note } = req.body;
      const fromStatus = issue.status;

      if (status && !canTransitionIssueStatus(fromStatus, status)) {
        throw new AppError(`Issue status cannot change from ${fromStatus} to ${status}`, 400);
      }

      if (status) issue.status = status;
      if (assignedTo !== undefined) {
        if (assignedTo === null) {
          issue.assignedTo = null;
        } else {
          const assignee = await User.findOne({
            _id: assignedTo,
            role: 'staff',
            department: issue.department,
            isActive: true,
          }).select('_id').session(session);

          if (!assignee) {
            throw new AppError('Assignee must be an active staff member in this issue department', 400);
          }
          issue.assignedTo = assignee._id;
        }
      }
      if (priority) issue.priority = priority;

      if (status === 'rejected') {
        issue.rejectionReason = rejectionReason;
      } else if (status && status !== 'rejected') {
        issue.rejectionReason = null;
      }

      if (status === 'resolved' && fromStatus !== 'resolved') {
        issue.resolvedAt = new Date();
      } else if (status && status !== 'resolved' && fromStatus === 'resolved') {
        issue.resolvedAt = null;
      }

      await issue.save({ session });

      // Keep the timeline in the same transaction as the issue update.
      if (status && status !== fromStatus) {
        await StatusHistory.create(
          [{
            issue: issue._id,
            fromStatus,
            toStatus: status,
            changedBy: req.user._id,
            note: status === 'rejected' ? rejectionReason : note,
          }],
          { session }
        );
        statusEvent = {
          issueId: issue._id,
          fromStatus,
          toStatus: status,
          changedAt: new Date(),
        };

        const message = `“${issue.title}” changed from ${STATUS_LABELS[fromStatus] || fromStatus} to ${STATUS_LABELS[status] || status}.`;
        const [notification] = await Notification.create(
          [{
            user: issue.reportedBy,
            type: 'status_change',
            issue: issue._id,
            message,
          }],
          { session }
        );
        notificationPayload = notification.toObject();

        const reporter = await User.findById(issue.reportedBy)
          .select('name email isActive')
          .session(session);
        if (reporter?.isActive && reporter.email) {
          const emailMessage = buildIssueStatusEmail({
            to: reporter.email,
            recipientName: reporter.name,
            issueTitle: issue.title,
            issueId: issue._id,
            fromStatus,
            toStatus: status,
          });
          await EmailOutbox.create(
            [{ ...emailMessage, notification: notification._id, nextAttemptAt: new Date() }],
            { session }
          );
        }
      }
      issueId = issue._id;
    });
  } finally {
    await session.endSession();
  }

  if (statusEvent) emitToIssueRoom(issueId, 'statusUpdate', statusEvent);
  if (notificationPayload) emitToUser(notificationPayload.user, 'notification:new', notificationPayload);

  const populated = await populateIssueRefs(Issue.findById(issueId));
  sendSuccess(res, populated, { message: 'Status updated' });
});

// @desc   Check whether the current citizen has voted on this issue
// @route  GET /api/issues/:id/upvote
// @access Citizen
const getUpvoteState = asyncHandler(async (req, res, next) => {
  const issueExists = await Issue.exists({ _id: req.params.id });
  if (!issueExists) return next(new AppError('Issue not found', 404));

  const hasUpvoted = !!(await IssueVote.exists({ issue: req.params.id, user: req.user._id }));
  sendSuccess(res, { hasUpvoted });
});

// @desc   Toggle a vote stored separately from the issue document
// @route  PATCH /api/issues/:id/upvote
// @access Citizen
const toggleUpvote = asyncHandler(async (req, res, next) => {
  const toggleInTransaction = async () => {
    const session = await mongoose.startSession();
    let result;
    let notificationPayload;
    try {
      await session.withTransaction(async () => {
        result = null;
        notificationPayload = null;
        const issue = await Issue.findById(req.params.id)
          .select('upvoteCount reportedBy title')
          .session(session);
        if (!issue) throw new AppError('Issue not found', 404);

        const existingVote = await IssueVote.findOne({ issue: issue._id, user: req.user._id }).session(session);

        if (existingVote) {
          await IssueVote.deleteOne({ _id: existingVote._id }, { session });
          const updatedIssue = await Issue.findByIdAndUpdate(
            issue._id,
            [{ $set: { upvoteCount: { $max: [0, { $subtract: [{ $ifNull: ['$upvoteCount', 0] }, 1] }] } } }],
            { returnDocument: 'after', session, updatePipeline: true }
          ).select('upvoteCount');
          result = { upvoteCount: updatedIssue.upvoteCount, hasUpvoted: false };
        } else {
          await IssueVote.create([{ issue: issue._id, user: req.user._id }], { session });
          const updatedIssue = await Issue.findByIdAndUpdate(
            issue._id,
            { $inc: { upvoteCount: 1 } },
            { returnDocument: 'after', session }
          ).select('upvoteCount');
          result = { upvoteCount: updatedIssue.upvoteCount, hasUpvoted: true };

          if (
            UPVOTE_MILESTONES.has(updatedIssue.upvoteCount) &&
            String(issue.reportedBy) !== String(req.user._id)
          ) {
            const alreadyNotified = await Notification.exists({
              issue: issue._id,
              type: 'upvote_milestone',
              milestone: updatedIssue.upvoteCount,
            }).session(session);
            if (!alreadyNotified) {
              const message = `Your issue “${issue.title}” has reached ${updatedIssue.upvoteCount} upvotes.`;
              const [notification] = await Notification.create(
                [{
                  user: issue.reportedBy,
                  type: 'upvote_milestone',
                  issue: issue._id,
                  milestone: updatedIssue.upvoteCount,
                  message,
                }],
                { session }
              );
              notificationPayload = notification.toObject();
            }
          }
        }
      });
      return { result, notificationPayload };
    } finally {
      await session.endSession();
    }
  };

  let outcome;
  try {
    outcome = await toggleInTransaction();
  } catch (error) {
    // A simultaneous request by the same user can hit the unique vote index.
    // Retry once so the two toggles still settle to the correct final state.
    const isDuplicateVote = error.code === 11000 &&
      error.keyPattern?.issue === 1 && error.keyPattern?.user === 1;
    if (!isDuplicateVote) throw error;
    outcome = await toggleInTransaction();
  }

  if (outcome.notificationPayload) {
    emitToUser(outcome.notificationPayload.user, 'notification:new', outcome.notificationPayload);
  }
  sendSuccess(res, outcome.result);
});


module.exports = {
  createIssue,
  getIssues,
  getQueueIssues,
  getMyIssues,
  getIssueById,
  updateIssueStatus,
  getUpvoteState,
  toggleUpvote,
};
