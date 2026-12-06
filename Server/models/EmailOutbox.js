const mongoose = require('mongoose');

const emailOutboxSchema = new mongoose.Schema(
  {
    notification: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Notification',
      default: undefined,
    },
    to: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    text: { type: String, required: true },
    html: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'sent', 'failed'],
      default: 'pending',
    },
    attempts: { type: Number, min: 0, default: 0 },
    nextAttemptAt: { type: Date, required: true, default: Date.now },
    lockedAt: { type: Date, default: null },
    lastError: { type: String, default: null, maxlength: 1000 },
    sentAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

emailOutboxSchema.index({ status: 1, nextAttemptAt: 1 });
emailOutboxSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('EmailOutbox', emailOutboxSchema);
