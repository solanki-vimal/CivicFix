import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './AdminNavigation.css';

export default function AdminNavigation() {
  const { user } = useAuth();
  const superAdmin = user?.role === 'super_admin';

  return (
    <nav className="admin-navigation" aria-label="Administration">
      <NavLink to="/admin" end>Dashboard</NavLink>
      {superAdmin && <NavLink to="/admin/departments">Departments</NavLink>}
      {superAdmin && <NavLink to="/admin/categories">Categories</NavLink>}
      {superAdmin && <NavLink to="/admin/users">Users</NavLink>}
    </nav>
  );
}
