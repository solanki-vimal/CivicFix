// Vote membership is retrieved from the private per-user vote endpoint.

import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import * as issueApi from '../api/issueApi';
import './UpvoteButton.css';

export default function UpvoteButton({ issue, onUpdate }) {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [pending, setPending] = useState(false);
  const [checkingVote, setCheckingVote] = useState(false);
  const [voteStateError, setVoteStateError] = useState(false);
  const [alreadyUpvoted, setAlreadyUpvoted] = useState(false);
  const canVote = isAuthenticated && user?.role === 'citizen';
  const label = voteStateError
    ? 'Vote status unavailable'
    : alreadyUpvoted
    ? "You're affected too"
    : isAuthenticated && !canVote
      ? 'Citizens only'
      : 'I am also affected';

  useEffect(() => {
    let cancelled = false;
    setAlreadyUpvoted(false);
    setVoteStateError(false);

    if (!canVote) {
      setCheckingVote(false);
      return undefined;
    }

    setCheckingVote(true);
    issueApi
      .getIssueUpvoteState(issue._id)
      .then((res) => !cancelled && setAlreadyUpvoted(res.data.hasUpvoted))
      .catch(() => !cancelled && setVoteStateError(true))
      .finally(() => !cancelled && setCheckingVote(false));

    return () => {
      cancelled = true;
    };
  }, [issue._id, canVote]);

  const handleClick = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (!canVote || voteStateError) return;
    setPending(true);
    try {
      const res = await issueApi.toggleUpvote(issue._id);
      setAlreadyUpvoted(res.data.hasUpvoted);
      onUpdate(res.data.upvoteCount, res.data.hasUpvoted);
    } finally {
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      className={`upvote-button${alreadyUpvoted ? ' active' : ''}`}
      onClick={handleClick}
      disabled={pending || checkingVote || voteStateError || (isAuthenticated && !canVote)}
      aria-pressed={alreadyUpvoted}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 4l8 10h-5v6H9v-6H4z" />
      </svg>
      <span>{issue.upvoteCount ?? 0}</span>
      <span className="upvote-label">{label}</span>
    </button>
  );
}
