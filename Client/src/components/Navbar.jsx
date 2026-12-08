// Shared header across the public feed, issue detail, and dashboard pages.

import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import InstallAppButton from './InstallAppButton';
import './Navbar.css';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Only citizens can create issues (the backend rejects other roles), so the
  // link is hidden for staff/admins. Logged-out visitors still see it:
  // /report is protected, so they're sent to log in and returned afterwards.
  const canReport = !isAuthenticated || user.role === 'citizen';
  const isPublicFeedSection = location.pathname === '/' || /^\/issues\/[^/]+$/.test(location.pathname);
  const activeNavClass = ({ isActive }) => isActive ? 'active' : undefined;
  const reportClass = ({ isActive }) => `navbar-cta${isActive ? ' active' : ''}`;

  return (
    <header className="navbar">
      <Link to="/" className="navbar-brand">
        CivicFix
      </Link>

      <nav className="navbar-links">
        <InstallAppButton />
        <NavLink
          to="/"
          end
          className={({ isActive }) => `navbar-feed-link${isActive || isPublicFeedSection ? ' active' : ''}`}
        >
          Public feed
        </NavLink>
        {canReport && (
          <NavLink to="/report" end className={isAuthenticated ? reportClass : activeNavClass}>
            Report an issue
          </NavLink>
        )}
        {isAuthenticated ? (
          <>
            <NavLink to="/profile" end className={activeNavClass}>Profile</NavLink>
            {user.role === 'citizen' && <NavLink to="/my-reports" end className={activeNavClass}>My reports</NavLink>}
            {(user.role === 'staff' || user.role === 'dept_admin') && <NavLink to="/queue" end className={activeNavClass}>Issue queue</NavLink>}
            {(user.role === 'dept_admin' || user.role === 'super_admin') && <NavLink to="/admin" end className={activeNavClass}>Dashboard</NavLink>}
            <div className="navbar-account" aria-label={`Signed in as ${user.name}`}>
              <span className="navbar-account-label">Signed in as</span>
              <span className="navbar-username">{user.name}</span>
            </div>
            <NotificationBell />
            <button type="button" className="navbar-logout" onClick={handleLogout}>
              Log out
            </button>
          </>
        ) : (
          <>
            <NavLink to="/login" end className={activeNavClass}>Log in</NavLink>
            <NavLink to="/signup" end className={reportClass}>
              Sign up
            </NavLink>
          </>
        )}
      </nav>
    </header>
  );
}
