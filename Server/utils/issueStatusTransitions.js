// Allowed lifecycle transitions for an issue. Reopened or rejected issues
// return to `open` before following the normal workflow again.
const ALLOWED_STATUS_TRANSITIONS = {
  pending: ['open', 'rejected'],
  open: ['in_progress', 'resolved', 'rejected'],
  in_progress: ['open', 'resolved', 'rejected'],
  resolved: ['open'],
  rejected: ['open'],
};

const canTransitionIssueStatus = (fromStatus, toStatus) =>
  fromStatus === toStatus || ALLOWED_STATUS_TRANSITIONS[fromStatus]?.includes(toStatus) === true;

module.exports = { ALLOWED_STATUS_TRANSITIONS, canTransitionIssueStatus };
