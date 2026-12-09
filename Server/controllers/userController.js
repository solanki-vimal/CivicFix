// - GET /api/users is also open to dept_admin (scoped to the staff of their
//   own department) because assigning an issue needs a list of assignable staff.
// - PATCH /api/users/:id/role also keeps Department.headAdmin consistent.

const mongoose = require('mongoose');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const Department = require('../models/Department');
const AppError = require('../utils/AppError');
const { disconnectUserSockets, refreshUserAdminRooms } = require('../config/socket');
const { sendSuccess } = require('../utils/apiResponse');

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const profileData = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  department: user.department || null,
  createdAt: user.createdAt,
});

const lockSuperAdminRoster = async (session) => {
  const anchor = await User.findOneAndUpdate(
    { role: 'super_admin', isActive: true },
    { $inc: { adminRosterVersion: 1 } },
    { session, returnDocument: 'after', sort: { _id: 1 } }
  );
  if (!anchor) throw new AppError('At least one active super admin must remain', 400);
};

const getMyProfile = asyncHandler(async (req, res) => {
  await req.user.populate('department', 'name');
  sendSuccess(res, profileData(req.user));
});

const updateMyProfile = asyncHandler(async (req, res) => {
  req.user.name = req.body.name;
  await req.user.save();
  await req.user.populate('department', 'name');
  sendSuccess(res, profileData(req.user), { message: 'Profile updated' });
});

// @desc   List users with filters (role, department, isActive, search by
//         name/email) and pagination. Dept admins only ever see the staff of
//         their own department, whatever filters they pass.
// @route  GET /api/users
// @access Super Admin / Dept Admin
const getUsers = asyncHandler(async (req, res, next) => {
  const { role, department, isActive, search, page, limit } = req.query;
  const filter = {};

  if (req.user.role === 'dept_admin') {
    if (!req.user.department) {
      return next(new AppError('Your account is not assigned to a department', 403));
    }
    filter.department = req.user.department;
    filter.role = 'staff';
  } else {
    if (role) filter.role = role;
    if (department) filter.department = department;
  }

  if (isActive !== undefined) filter.isActive = isActive === 'true';

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter)
      .select('name email role department isActive avatar createdAt lastLogin')
      .populate('department', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  sendSuccess(res, users, { meta: { pagination: { page, limit, total } } });
});

// @desc   Change a user's role (and department)
// @route  PATCH /api/users/:id/role
// @access Super Admin
const updateUserRole = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid user ID', 400);
  }

  const { role } = req.body;
  const session = await mongoose.startSession();
  let user;

  try {
    await session.withTransaction(async () => {
      user = await User.findById(req.params.id).session(session);
      if (!user) {
        throw new AppError('User not found', 404);
      }

      // Stops a super admin from demoting themselves and leaving the platform
      // with nobody able to manage users.
      if (String(user._id) === String(req.user._id)) {
        throw new AppError('You cannot change your own role', 400);
      }

      if (user.isActive && user.role === 'super_admin' && role !== 'super_admin') {
        await lockSuperAdminRoster(session);
        const remainingAdmins = await User.countDocuments({
          _id: { $ne: user._id }, role: 'super_admin', isActive: true,
        }).session(session);
        if (remainingAdmins === 0) {
          throw new AppError('At least one active super admin must remain', 400);
        }
      }

      let department = null;
      if (role === 'staff' || role === 'dept_admin') {
        const found = await Department.findOne({ _id: req.body.department, isActive: true }).session(session);
        if (!found) {
          throw new AppError('department must reference an existing, active department', 400);
        }
        department = found._id;
      }

      // The user role/department and every head-admin reference change commit
      // together, so a failure cannot leave department leadership out of sync.
      user.role = role;
      user.department = department;
      await user.save({ session });

      await Department.updateMany(
        { headAdmin: user._id, ...(role === 'dept_admin' ? { _id: { $ne: department } } : {}) },
        { $set: { headAdmin: null } },
        { session }
      );

      // A newly promoted department admin fills a vacant post without
      // displacing a current head. The conditional update is race-safe.
      if (role === 'dept_admin') {
        await Department.updateOne(
          { _id: department, headAdmin: null },
          { $set: { headAdmin: user._id } },
          { session }
        );
      }
    });
  } finally {
    await session.endSession();
  }

  await user.populate('department', 'name');
  await refreshUserAdminRooms(user._id, user.role, user.department?._id || user.department);

  sendSuccess(res, {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department || null,
    isActive: user.isActive,
  }, { message: 'Role updated' });
});

// Activate or deactivate an account. A super admin cannot deactivate their
// own account or leave the platform without another active super admin.
const updateUserStatus = asyncHandler(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(new AppError('Invalid user ID', 400));
  }
  const { isActive } = req.body;
  const session = await mongoose.startSession();
  let user;
  try {
    await session.withTransaction(async () => {
      user = await User.findById(req.params.id).session(session);
      if (!user) throw new AppError('User not found', 404);
      if (!isActive && String(user._id) === String(req.user._id)) {
        throw new AppError('You cannot deactivate your own account', 400);
      }
      if (!isActive && user.role === 'super_admin' && user.isActive) {
        await lockSuperAdminRoster(session);
        const otherActiveAdmins = await User.countDocuments({
          _id: { $ne: user._id }, role: 'super_admin', isActive: true,
        }).session(session);
        if (otherActiveAdmins === 0) {
          throw new AppError('At least one active super admin must remain', 400);
        }
      }
      user.isActive = isActive;
      await user.save({ session });
    });
  } finally {
    await session.endSession();
  }
  if (!isActive) disconnectUserSockets(user._id);
  await user.populate('department', 'name');
  sendSuccess(res, {
      _id: user._id, name: user.name, email: user.email, role: user.role,
      department: user.department || null, isActive: user.isActive,
    }, { message: isActive ? 'User activated' : 'User deactivated' });
});

module.exports = { getUsers, getMyProfile, updateMyProfile, updateUserRole, updateUserStatus };
