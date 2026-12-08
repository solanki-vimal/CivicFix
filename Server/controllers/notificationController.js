const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');
const { emitToUser } = require('../config/socket');
const { sendSuccess } = require('../utils/apiResponse');

const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const filter = { user: req.user._id };
  const skip = (page - 1) * limit;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...filter, isRead: false }),
  ]);

  sendSuccess(res, notifications, {
    meta: { unreadCount, pagination: { page, limit, total } },
  });
});

const markNotificationRead = asyncHandler(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(new AppError('Invalid notification ID', 400));
  }

  const notification = await Notification.findOne({ _id: req.params.id, user: req.user._id });
  if (!notification) return next(new AppError('Notification not found', 404));

  if (!notification.isRead) {
    notification.isRead = true;
    await notification.save();
    const unreadCount = await Notification.countDocuments({ user: req.user._id, isRead: false });
    emitToUser(req.user._id, 'notification:read', {
      notificationId: String(notification._id),
      unreadCount,
    });
    return sendSuccess(res, notification, { meta: { unreadCount } });
  }

  const unreadCount = await Notification.countDocuments({ user: req.user._id, isRead: false });
  sendSuccess(res, notification, { meta: { unreadCount } });
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { user: req.user._id, isRead: false },
    { $set: { isRead: true } }
  );
  emitToUser(req.user._id, 'notification:read-all', { unreadCount: 0 });
  sendSuccess(res, { updatedCount: result.modifiedCount }, { meta: { unreadCount: 0 } });
});

module.exports = { listNotifications, markNotificationRead, markAllNotificationsRead };
