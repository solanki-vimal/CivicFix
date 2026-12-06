// One record per user vote keeps the issue document bounded as an issue
// receives more support. The compound index enforces one vote per user/issue.

const mongoose = require('mongoose');

const issueVoteSchema = new mongoose.Schema(
  {
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: [true, 'issue reference is required'],
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'user reference is required'],
    },
  },
  { timestamps: true }
);

issueVoteSchema.index({ issue: 1, user: 1 }, { unique: true });
issueVoteSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('IssueVote', issueVoteSchema);
