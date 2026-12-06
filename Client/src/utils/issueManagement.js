// Who may manage an issue, and how form values become the PATCH body.
// Plain functions (no React) so they can be tested directly.

import { idOf } from './ids';

export const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };

// Mirrors the server's rule so users aren't shown controls that would only
// return 403: staff and dept admins act only within their own department; a
// super admin acts anywhere. The server still enforces this on every request.
export const canManageIssue = (user, issue) => {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if (user.role === 'staff' || user.role === 'dept_admin') {
    return !!user.department && idOf(user.department) === idOf(issue.department);
  }
  return false;
};

// Assigning issues to staff is a department admin's job (and a super admin's).
export const canAssign = (user) => !!user && (user.role === 'dept_admin' || user.role === 'super_admin');

export const toDefaults = (issue) => ({
  status: issue.status,
  priority: issue.priority,
  assignedTo: idOf(issue.assignedTo),
  rejectionReason: issue.rejectionReason || '',
  note: '',
});

// Only what actually changed, because the server rejects an empty update and
// writes a timeline entry only when the status changes. The note and the
// rejection reason are meaningful only alongside a status change, so they are
// sent only then (a rejection's reason doubles as its timeline note).
export const buildPayload = (values, issue) => {
  const payload = {};

  if (values.status !== issue.status) {
    payload.status = values.status;
    if (values.status === 'rejected') payload.rejectionReason = values.rejectionReason;
    else if (values.note) payload.note = values.note;
  }
  if (values.priority !== issue.priority) payload.priority = values.priority;
  if (values.assignedTo !== idOf(issue.assignedTo)) payload.assignedTo = values.assignedTo || null;

  return payload;
};
