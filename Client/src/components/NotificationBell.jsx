import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { formatRelativeTime } from '../utils/formatRelativeTime';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notificationApi';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const menuRef = useRef(null);
  const { socket } = useSocket();
  const navigate = useNavigate();

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getNotifications();
      setNotifications(result.data);
      setUnreadCount(result.meta.unreadCount);
    } catch {
      setError('Notifications could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnOutsidePointer = (event) => {
      if (!menuRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleNotification = (notification) => {
      setNotifications((current) => [
        notification,
        ...current.filter((item) => item._id !== notification._id),
      ].slice(0, 10));
      if (!notification.isRead) setUnreadCount((count) => count + 1);
    };
    const handleNotificationRead = ({ notificationId, unreadCount: currentUnreadCount }) => {
      setNotifications((current) => current.map((item) =>
        item._id === notificationId ? { ...item, isRead: true } : item
      ));
      if (typeof currentUnreadCount === 'number') {
        setUnreadCount(currentUnreadCount);
      }
    };
    const handleAllRead = ({ unreadCount: currentUnreadCount } = {}) => {
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(typeof currentUnreadCount === 'number' ? currentUnreadCount : 0);
    };
    const handleReconnect = () => refresh();
    socket.on('connect', handleReconnect);
    socket.on('notification:new', handleNotification);
    socket.on('notification:read', handleNotificationRead);
    socket.on('notification:read-all', handleAllRead);
    return () => {
      socket.off('connect', handleReconnect);
      socket.off('notification:new', handleNotification);
      socket.off('notification:read', handleNotificationRead);
      socket.off('notification:read-all', handleAllRead);
    };
  }, [socket, refresh]);

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      setError('Could not mark notifications as read. Try again.');
    }
  };

  const openNotification = async (notification) => {
    if (!notification.isRead) {
      try {
        const result = await markNotificationRead(notification._id);
        setNotifications((current) => current.map((item) =>
          item._id === notification._id ? { ...item, isRead: true } : item
        ));
        setUnreadCount(result.meta.unreadCount);
      } catch {
        setError('Could not update this notification. Try again.');
        return;
      }
    }
    setOpen(false);
    if (notification.issue) navigate(`/issues/${notification.issue}`);
  };

  return (
    <div className="notification-menu" ref={menuRef}>
      <button
        type="button"
        className="notification-trigger"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="notification-bell-icon">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>

      {open && (
        <section className="notification-popover" role="dialog" aria-label="Notifications">
          <div className="notification-popover-header">
            <h2>Notifications</h2>
            {unreadCount > 0 && (
              <button type="button" className="notification-mark-all" onClick={handleMarkAllRead}>
                Mark all read
              </button>
            )}
          </div>
          {error && <p className="notification-error" role="status">{error}</p>}
          {loading ? (
            <p className="notification-empty">Loading notifications…</p>
          ) : notifications.length === 0 ? (
            <p className="notification-empty">You’re all caught up.</p>
          ) : (
            <ul className="notification-list">
              {notifications.map((notification) => (
                <li key={notification._id}>
                  <button
                    type="button"
                    className={`notification-item${notification.isRead ? '' : ' is-unread'}`}
                    onClick={() => openNotification(notification)}
                  >
                    <span className="notification-message">{notification.message}</span>
                    <time dateTime={notification.createdAt}>{formatRelativeTime(notification.createdAt)}</time>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="notification-refresh" onClick={refresh}>
            Refresh
          </button>
        </section>
      )}
    </div>
  );
}
