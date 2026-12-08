import { useEffect, useState } from 'react';
import AdminPageShell from '../components/AdminPageShell';
import { useAuth } from '../context/AuthContext';
import * as departmentApi from '../api/departmentApi';
import * as userApi from '../api/userApi';
import { idOf } from '../utils/ids';
import './AdminManagement.css';

const ROLES = [
  { value: 'citizen', label: 'Citizen' },
  { value: 'staff', label: 'Staff' },
  { value: 'dept_admin', label: 'Department admin' },
  { value: 'super_admin', label: 'Super admin' },
];
const PAGE_SIZE = 50;

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState({});
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setLoading(true); setError('');
    userApi.getUsers({ role: roleFilter || undefined, isActive: activeFilter || undefined, search: search || undefined, page, limit: PAGE_SIZE })
      .then((res) => { setUsers(res.data); setTotal(res.meta.pagination.total); })
      .catch((err) => setError(err.response?.data?.message || 'Could not load users.'))
      .finally(() => setLoading(false));
  }, [roleFilter, activeFilter, search, page]);

  useEffect(() => {
    departmentApi.getManagedDepartments()
      .then((res) => setDepartments(res.data.filter((department) => department.isActive)))
      .catch(() => setError((old) => old || 'Could not load departments.'));
  }, []);

  const changeFilter = (setter) => (event) => { setter(event.target.value); setPage(1); };

  const roleDraft = (member) => drafts[member._id] || {
    role: member.role,
    department: idOf(member.department),
  };

  const saveRole = async (member) => {
    const draft = roleDraft(member);
    setSavingId(member._id); setError(''); setNotice('');
    try {
      await userApi.updateUserRole(member._id, {
        role: draft.role,
        ...(draft.role === 'staff' || draft.role === 'dept_admin' ? { department: draft.department } : {}),
      });
      setDrafts((old) => { const next = { ...old }; delete next[member._id]; return next; });
      const response = await userApi.getUsers({ role: roleFilter || undefined, isActive: activeFilter || undefined, search: search || undefined, page, limit: PAGE_SIZE });
      setUsers(response.data);
      setNotice('User role updated. Department head assignments follow role changes.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update user role.');
    } finally { setSavingId(''); }
  };

  const toggleStatus = async (member) => {
    setSavingId(member._id); setError(''); setNotice('');
    try {
      await userApi.updateUserStatus(member._id, !member.isActive);
      const response = await userApi.getUsers({ role: roleFilter || undefined, isActive: activeFilter || undefined, search: search || undefined, page, limit: PAGE_SIZE });
      setUsers(response.data); setTotal(response.meta.pagination.total);
      setNotice(member.isActive ? 'User deactivated.' : 'User reactivated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change user status.');
    } finally { setSavingId(''); }
  };

  return (
    <AdminPageShell title="Users" description="Manage account roles, departments, and access. Promote or demote department admins to manage department head assignments.">
      {(error || notice) && <p className={error ? 'admin-management-error' : 'admin-management-loading'} role={error ? 'alert' : 'status'}>{error || notice}</p>}

      <div className="admin-management-heading">
        <label className="admin-management-filter">Search<input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Name or email" /></label>
        <label className="admin-management-filter">Role<select value={roleFilter} onChange={changeFilter(setRoleFilter)}><option value="">All roles</option>{ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select></label>
        <label className="admin-management-filter">Account<select value={activeFilter} onChange={changeFilter(setActiveFilter)}><option value="">All accounts</option><option value="true">Active</option><option value="false">Inactive</option></select></label>
      </div>

      {loading ? <p className="admin-management-loading">Loading users…</p> : <div className="admin-management-table-wrap">
        <table className="admin-management-table"><thead><tr><th>User</th><th>Role</th><th>Department</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{users.map((member) => {
            const draft = roleDraft(member);
            const isSelf = String(currentUser?._id) === String(member._id);
            const roleChanged = draft.role !== member.role || ((draft.role === 'staff' || draft.role === 'dept_admin') && draft.department !== idOf(member.department));
            return <tr key={member._id} className={member.isActive ? '' : 'admin-inactive-row'}>
              <td>{member.name}<span className="admin-inline-note">{member.email}</span></td>
              <td><select aria-label={`Role for ${member.name}`} value={draft.role} disabled={isSelf} onChange={(event) => setDrafts((old) => ({ ...old, [member._id]: { ...draft, role: event.target.value } }))}>{ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select></td>
              <td>{draft.role === 'staff' || draft.role === 'dept_admin' ? <select aria-label={`Department for ${member.name}`} value={draft.department} disabled={isSelf} onChange={(event) => setDrafts((old) => ({ ...old, [member._id]: { ...draft, department: event.target.value } }))}><option value="">Choose department</option>{departments.map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}</select> : '—'}</td>
              <td>{member.isActive ? 'Active' : 'Inactive'}</td>
              <td><div className="admin-management-actions">
                <button className="btn btn-primary" disabled={!roleChanged || isSelf || savingId === member._id} onClick={() => saveRole(member)}>Save role</button>
                <button className="btn btn-secondary" disabled={isSelf || savingId === member._id} onClick={() => toggleStatus(member)}>{member.isActive ? 'Deactivate' : 'Reactivate'}</button>
              </div></td>
            </tr>;
          })}{users.length === 0 && <tr><td colSpan="5">No users match these filters.</td></tr>}</tbody>
        </table>
      </div>}

      <div className="admin-management-actions" style={{ marginTop: 16 }}>
        <button className="btn btn-secondary" disabled={page <= 1 || loading} onClick={() => setPage((old) => old - 1)}>Previous</button>
        <span className="admin-inline-note">Page {page} · {total} users</span>
        <button className="btn btn-secondary" disabled={loading || page * PAGE_SIZE >= total} onClick={() => setPage((old) => old + 1)}>Next</button>
      </div>
    </AdminPageShell>
  );
}
