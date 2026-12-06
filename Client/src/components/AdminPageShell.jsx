import Navbar from './Navbar';
import AdminNavigation from './AdminNavigation';

export default function AdminPageShell({ title, description, children }) {
  return (
    <div className="admin-page-shell">
      <Navbar />
      <AdminNavigation />
      <main className="admin-management">
        <div className="admin-management-heading">
          <div>
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
