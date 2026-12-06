// In-app notification entries, scoped to the user who should receive them.

const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'user reference is required'],
    },
    type: {
      type: String,
      enum: ['status_change', 'official_comment', 'upvote_milestone', 'assignment'],
      required: [true, 'type is required'],
    },
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      default: null, // nullable — a future account-level notification wouldn't need one
    },
    message: {
      type: String,
      required: [true, 'message is required'],
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// The list is sorted by createdAt; unread count is a separate user/read query.
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
