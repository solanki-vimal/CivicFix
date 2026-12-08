import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import RequireRole from './components/RequireRole';
import PublicOnlyRoute from './components/PublicOnlyRoute';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import IssueFeedPage from './pages/IssueFeedPage';
import IssueDetailPage from './pages/IssueDetailPage';
import ReportIssuePage from './pages/ReportIssuePage';
import MyReportsPage from './pages/MyReportsPage';
import QueuePage from './pages/QueuePage';
import DepartmentsPage from './pages/DepartmentsPage';
import CategoriesPage from './pages/CategoriesPage';
import UsersPage from './pages/UsersPage';
import NetworkStatusBanner from './components/NetworkStatusBanner';
import ProfilePage from './pages/ProfilePage';

// Loaded on demand: the charting library is large, and only admins ever need it.
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));

export default function App() {
  return (
    <>
      <NetworkStatusBanner />
      <Routes>
        {/* Public issue feed — the actual home page, viewable
            without logging in.  */}
        <Route path="/" element={<IssueFeedPage />} />
        <Route path="/issues/:id" element={<IssueDetailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />

        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Route>

        {/* Logged-out visitors are sent to /login and returned here afterwards
            (LoginPage honours location.state.from). */}
        <Route element={<ProtectedRoute />}>
          <Route path="/profile" element={<ProfilePage />} />

          <Route element={<RequireRole roles={['citizen']} />}>
            <Route path="/report" element={<ReportIssuePage />} />
            <Route path="/my-reports" element={<MyReportsPage />} />
          </Route>

          <Route element={<RequireRole roles={['staff', 'dept_admin']} />}>
            <Route path="/queue" element={<QueuePage />} />
          </Route>

          <Route element={<RequireRole roles={['dept_admin', 'super_admin']} />}>
            <Route
              path="/admin"
              element={
                <Suspense fallback={<p className="route-loading">Loading…</p>}>
                  <AdminDashboardPage />
                </Suspense>
              }
            />
          </Route>

          <Route element={<RequireRole roles={['super_admin']} />}>
            <Route path="/admin/departments" element={<DepartmentsPage />} />
            <Route path="/admin/categories" element={<CategoriesPage />} />
            <Route path="/admin/users" element={<UsersPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
