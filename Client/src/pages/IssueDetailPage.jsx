import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import ImageGallery from '../components/ImageGallery';
import StatusBadge from '../components/StatusBadge';
import StatusTimeline from '../components/StatusTimeline';
import UpvoteButton from '../components/UpvoteButton';
import CommentSection from '../components/CommentSection';
import IssueStatusPanel from '../components/IssueStatusPanel';
import * as issueApi from '../api/issueApi';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { formatRelativeTime } from '../utils/formatRelativeTime';
import { idOf } from '../utils/ids';
import { PRIORITY_LABELS } from '../utils/issueManagement';
import './IssueDetailPage.css';

export default function IssueDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { joinIssueRoom, leaveIssueRoom, socket } = useSocket();
  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchIssue = useCallback(() => {
    return issueApi
      .getIssueById(id)
      .then((res) => setIssue(res.data))
      .catch(() => setError('This issue could not be found.'));
  }, [id]);

  useEffect(() => {
    setLoading(true);
    fetchIssue().finally(() => setLoading(false));
  }, [fetchIssue]);

  // Join this issue's room for the duration of viewing it, so a status
  // change made by staff elsewhere reflects here live, no refresh needed.
  useEffect(() => {
    const join = () => joinIssueRoom(id);
    socket?.on('connect', join);
    joinIssueRoom(id);
    return () => {
      socket?.off('connect', join);
      leaveIssueRoom(id);
    };
  }, [id, joinIssueRoom, leaveIssueRoom, socket]);

  useEffect(() => {
    if (!socket) return;
    const handleStatusUpdate = (payload) => {
      if (payload.issueId === id) {
        fetchIssue(); // re-fetch rather than hand-reconstruct the new timeline entry
      }
    };
    socket.on('statusUpdate', handleStatusUpdate);
    return () => socket.off('statusUpdate', handleStatusUpdate);
  }, [socket, id, fetchIssue]);

  const handleUpvoteUpdate = (newCount, wasAdded) => {
    setIssue((prev) => ({
      ...prev,
      upvoteCount: newCount,
      upvotes: wasAdded
        ? [...(prev.upvotes || []), user.id]
        : (prev.upvotes || []).filter((voter) => idOf(voter) !== user.id),
    }));
  };

  if (loading) {
    return (
      <div className="detail-shell">
        <Navbar />
        <p className="detail-loading">Loading…</p>
      </div>
    );
  }

  if (error || !issue) {
    return (
      <div className="detail-shell">
        <Navbar />
        <div className="detail-content">
          <p className="detail-error">{error}</p>
          <Link to="/">Back to the feed</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="detail-shell">
      <Navbar />
      <div className="detail-content">
        <Link to="/" className="detail-back">
          ← Back to feed
        </Link>

        <div className="detail-layout">
          <main className="detail-main">
            <div className="detail-top">
              <span className="detail-category" style={{ color: issue.category?.color }}>
                {issue.category?.name}
              </span>
              <StatusBadge status={issue.status} />
            </div>

            <h1>{issue.title}</h1>
            <p className="detail-meta">
              {issue.address || 'Location pinned on map'} · Reported by {issue.reportedBy?.name} ·{' '}
              {formatRelativeTime(issue.createdAt)}
            </p>

            <ImageGallery images={issue.images} />

            <p className="detail-description">{issue.description}</p>

            <UpvoteButton issue={issue} onUpdate={handleUpvoteUpdate} />
          </main>

          <aside className="detail-aside" aria-label="Issue updates and actions">
            <dl className="detail-facts">
              <div>
                <dt>Department</dt>
                <dd>{issue.department?.name}</dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>{PRIORITY_LABELS[issue.priority] || issue.priority}</dd>
              </div>
              <div>
                <dt>Assigned to</dt>
                <dd>{issue.assignedTo?.name || 'Not assigned yet'}</dd>
              </div>
            </dl>

            {/* Renders nothing unless the logged-in user may act on this issue. */}
            <IssueStatusPanel issue={issue} onUpdated={fetchIssue} />

            <section className="detail-section">
              <h2>Status timeline</h2>
              <StatusTimeline history={issue.statusHistory} />
            </section>

            <CommentSection issueId={issue._id} />
          </aside>
        </div>
      </div>
    </div>
  );
}
