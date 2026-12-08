// Department issue queue for staff and department admins. The department
// scope comes from the signed-in user's account; the server still applies
// role checks to status changes made from an issue's detail page.

import { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import IssueCard from '../components/IssueCard';
import { STATUS_LABELS } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { idOf } from '../utils/ids';
import * as issueApi from '../api/issueApi';
import './QueuePage.css';

const PAGE_SIZE = 20;

export default function QueuePage() {
  const { user } = useAuth();
  const departmentId = idOf(user?.department);
  const [status, setStatus] = useState('');
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [issues, setIssues] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    if (!departmentId) {
      setIssues([]);
      setTotal(0);
      setError('Your account is not assigned to a department. Ask an administrator to update your account.');
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError('');
    issueApi
      .getQueueIssues({ status, assignedToMe, page: 1, limit: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        setIssues(res.data);
        setTotal(res.meta.pagination.total);
        setPage(1);
      })
      .catch(() => !cancelled && setError('Could not load the department queue. Please try again.'))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [departmentId, status, assignedToMe]);

  const loadMore = useCallback(() => {
    const nextPage = page + 1;
    setLoading(true);
    issueApi
      .getQueueIssues({ status, assignedToMe, page: nextPage, limit: PAGE_SIZE })
      .then((res) => {
        setIssues((previous) => [...previous, ...res.data]);
        setPage(nextPage);
      })
      .catch(() => setError('Could not load more issues.'))
      .finally(() => setLoading(false));
  }, [assignedToMe, page, status]);

  const hasMore = issues.length < total;
  const sentinelRef = useInfiniteScroll({ hasMore, loading, onLoadMore: loadMore });

  return (
    <div className="queue-shell">
      <Navbar />
      <main className="queue-content">
        <div className="queue-header">
          <div>
            <h1>Issue queue</h1>
            <p>{assignedToMe ? 'Reports assigned to you, newest first.' : 'Reports assigned to your department, newest first.'}</p>
          </div>
          <div className="queue-filters">
            <label className="queue-assigned-filter">
              <input type="checkbox" checked={assignedToMe} onChange={(event) => setAssignedToMe(event.target.checked)} />
              <span>Assigned to me</span>
            </label>
            <label className="queue-status-filter">
              <span>Status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {error && <p className="queue-error" role="alert">{error}</p>}
        {!loading && !error && issues.length === 0 && (
          <p className="queue-empty">{assignedToMe ? 'No issues assigned to you match this status.' : 'No issues match this status.'}</p>
        )}

        <div className="queue-list">
          {issues.map((issue) => <IssueCard key={issue._id} issue={issue} />)}
          {hasMore && <div ref={sentinelRef} className="queue-sentinel" />}
          {loading && <p className="queue-loading">Loading issues…</p>}
        </div>
      </main>
    </div>
  );
}
