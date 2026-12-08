// "Manage this issue": status, priority and (for department admins and super
// admins) assignee. Shown only to roles allowed to act on THIS issue; the
// server enforces the same rule, so this only avoids offering a dead end.

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import FormField from './FormField';
import { STATUS_LABELS } from './StatusBadge';
import { useAuth } from '../context/AuthContext';
import * as issueApi from '../api/issueApi';
import * as userApi from '../api/userApi';
import { availableStatuses, buildStatusSchema, PRIORITIES } from '../validation/statusSchemas';
import { PRIORITY_LABELS, buildPayload, canAssign, canManageIssue, toDefaults } from '../utils/issueManagement';
import { idOf } from '../utils/ids';
import './forms.css';
import './IssueStatusPanel.css';

export default function IssueStatusPanel({ issue, onUpdated }) {
  const { user } = useAuth();
  const allowed = canManageIssue(user, issue);
  const showAssignee = allowed && canAssign(user);

  const [staff, setStaff] = useState([]);
  const [staffState, setStaffState] = useState('idle'); // idle | loading | ready | failed
  const [serverError, setServerError] = useState('');
  const [saved, setSaved] = useState(false);

  const resolver = useMemo(() => zodResolver(buildStatusSchema(issue.status)), [issue.status]);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver, defaultValues: toDefaults(issue) });

  // Re-sync the form when the server's values change (after saving, or when
  // someone else changes the issue). Unchanged refetches don't trigger this,
  // so they never wipe what the user is typing.
  const assigneeId = idOf(issue.assignedTo);
  useEffect(() => {
    reset(toDefaults(issue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issue.status, issue.priority, assigneeId, issue.rejectionReason, reset]);

  const departmentId = idOf(issue.department);
  useEffect(() => {
    if (!showAssignee) return;
    let cancelled = false;
    setStaffState('loading');
    userApi
      .getUsers({ role: 'staff', department: departmentId, isActive: 'true', limit: 100 })
      .then((res) => {
        if (cancelled) return;
        setStaff(res.data);
        setStaffState('ready');
      })
      .catch(() => !cancelled && setStaffState('failed'));
    return () => {
      cancelled = true;
    };
  }, [showAssignee, departmentId]);

  if (!allowed) return null;

  const values = watch();
  const payload = buildPayload(values, issue);
  const hasChanges = Object.keys(payload).length > 0;
  const statusChanged = values.status !== issue.status;

  // Keep the current assignee selectable even if they're no longer in the
  // department's staff list (role changed, deactivated); otherwise the select
  // would silently show "Unassigned" for someone who is assigned.
  const assigneeOptions = [...staff];
  if (assigneeId && !staff.some((member) => member._id === assigneeId)) {
    assigneeOptions.unshift({
      _id: assigneeId,
      name: `${issue.assignedTo?.name || 'Current assignee'} (not in the current staff list)`,
    });
  }

  const onSubmit = async (formValues) => {
    const changes = buildPayload(formValues, issue);
    if (Object.keys(changes).length === 0) return;
    setServerError('');
    setSaved(false);
    try {
      await issueApi.updateIssueStatus(issue._id, changes);
      setSaved(true);
      await onUpdated?.();
    } catch (err) {
      setServerError(err.response?.data?.message || 'Could not save your changes. Please try again.');
    }
  };

  return (
    <section className="manage-panel" aria-labelledby="manage-heading">
      <h2 id="manage-heading">Manage this issue</h2>
      <p className="manage-hint">Status changes are recorded in the timeline for everyone to see.</p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="manage-grid">
          <FormField as="select" id="manage-status" label="Status" error={errors.status} {...register('status')}>
            {availableStatuses(issue.status).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </FormField>

          <FormField as="select" id="manage-priority" label="Priority" error={errors.priority} {...register('priority')}>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </FormField>

          {showAssignee && (
            <FormField as="select" id="manage-assignee" label="Assigned to" error={errors.assignedTo} {...register('assignedTo')}>
              <option value="">Unassigned</option>
              {assigneeOptions.map((member) => (
                <option key={member._id} value={member._id}>
                  {member.name}
                </option>
              ))}
            </FormField>
          )}
        </div>

        {showAssignee && staffState === 'failed' && (
          <p className="field-error">Could not load the staff list, so assigning is unavailable right now.</p>
        )}
        {showAssignee && staffState === 'ready' && staff.length === 0 && (
          <p className="manage-hint">No active staff belong to this department yet.</p>
        )}

        {statusChanged && values.status === 'rejected' && (
          <FormField
            as="textarea"
            id="manage-reason"
            label="Reason for rejection"
            rows={3}
            maxLength={500}
            error={errors.rejectionReason}
            {...register('rejectionReason')}
          />
        )}
        {statusChanged && values.status !== 'rejected' && (
          <FormField
            as="textarea"
            id="manage-note"
            label="Note for the timeline (optional)"
            rows={2}
            maxLength={500}
            error={errors.note}
            {...register('note')}
          />
        )}

        {serverError && (
          <div className="form-banner-error" role="alert">
            {serverError}
          </div>
        )}

        <div className="manage-actions">
          <button type="submit" className="btn btn-primary" disabled={!hasChanges || isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </button>
          {!hasChanges && !saved && <p className="manage-unchanged">Change a field to enable saving.</p>}
          {saved && !hasChanges && (
            <p className="manage-saved" role="status">
              Changes saved.
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
