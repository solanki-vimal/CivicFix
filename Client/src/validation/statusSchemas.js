// Mirrors Server/validators/issueValidators.js (updateStatusSchema). The server
// stays the source of truth; this just gives instant feedback.

import { z } from 'zod';

export const STATUSES = ['pending', 'open', 'in_progress', 'resolved', 'rejected'];
export const PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const ALLOWED_STATUS_TRANSITIONS = {
  pending: ['open', 'rejected'],
  open: ['in_progress', 'resolved', 'rejected'],
  in_progress: ['open', 'resolved', 'rejected'],
  resolved: ['open'],
  rejected: ['open'],
};

export const availableStatuses = (currentStatus) => [
  currentStatus,
  ...(ALLOWED_STATUS_TRANSITIONS[currentStatus] || []),
];

// A reason is needed only when the issue is being CHANGED to rejected. When an
// already-rejected issue is left alone, the reason field is hidden, so it must
// never block saving a priority or assignee change.
export const buildStatusSchema = (currentStatus) =>
  z
    .object({
      status: z.enum(STATUSES),
      priority: z.enum(PRIORITIES),
      assignedTo: z.string(), // '' means unassigned
      rejectionReason: z.string().trim().max(500, 'The reason must be under 500 characters'),
      note: z.string().trim().max(500, 'The note must be under 500 characters'),
    })
    .superRefine((values, ctx) => {
      if (
        values.status !== currentStatus &&
        !ALLOWED_STATUS_TRANSITIONS[currentStatus]?.includes(values.status)
      ) {
        ctx.addIssue({ code: 'custom', path: ['status'], message: 'That status change is not allowed' });
      }
      if (values.status === 'rejected' && values.status !== currentStatus && !values.rejectionReason) {
        ctx.addIssue({ code: 'custom', path: ['rejectionReason'], message: 'Give a reason for rejecting this issue' });
      }
    });
