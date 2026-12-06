import { useEffect, useState } from 'react';
import AdminPageShell from '../components/AdminPageShell';
import * as departmentApi from '../api/departmentApi';
import './AdminManagement.css';

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState('');
  const [draft, setDraft] = useState({ name: '', description: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => departmentApi.getManagedDepartments().then((res) => setDepartments(res.data));

  useEffect(() => {
    load()
      .catch(() => setError('Could not load departments.'))
      .finally(() => setLoading(false));
  }, []);

  const create = async (event) => {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      await departmentApi.createDepartment({ name, description });
      setName(''); setDescription('');
      await load();
      setNotice('Department created.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create department.');
    } finally { setSaving(false); }
  };

  const save = async (department) => {
    setSaving(true); setError(''); setNotice('');
    try {
      await departmentApi.updateDepartment(department._id, draft);
      setEditingId('');
      await load();
      setNotice('Department updated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update department.');
    } finally { setSaving(false); }
  };

  const toggleActive = async (department) => {
    setSaving(true); setError(''); setNotice('');
    try {
      await departmentApi.updateDepartment(department._id, { isActive: !department.isActive });
      await load();
      setNotice(department.isActive ? 'Department deactivated.' : 'Department reactivated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change department status.');
    } finally { setSaving(false); }
  };

  return (
    <AdminPageShell title="Departments" description="Manage departments and restore ones that were deactivated. Department heads are set through user role changes.">
      {(error || notice) && <p className={error ? 'admin-management-error' : 'admin-management-loading'} role={error ? 'alert' : 'status'}>{error || notice}</p>}
      <section className="admin-management-card">
        <h2>Add a department</h2>
        <form onSubmit={create}>
          <div className="admin-management-form-grid">
            <label className="field">Department name<input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required /></label>
            <label className="field">Description<input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} /></label>
          </div>
          <div className="admin-management-actions"><button className="btn btn-primary" disabled={saving}>Create department</button></div>
        </form>
      </section>

      {loading ? <p className="admin-management-loading">Loading departments…</p> : (
        <div className="admin-management-table-wrap">
          <table className="admin-management-table">
            <thead><tr><th>Name</th><th>Description</th><th>Head admin</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {departments.map((department) => {
                const editing = editingId === department._id;
                return <tr key={department._id} className={department.isActive ? '' : 'admin-inactive-row'}>
                  <td>{editing ? <input aria-label="Department name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /> : department.name}</td>
                  <td>{editing ? <input aria-label="Department description" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /> : (department.description || '—')}</td>
                  <td>{department.headAdmin?.name || 'Unassigned'}{department.headAdmin && !department.headAdmin.isActive && <span className="admin-inline-note">Account inactive</span>}</td>
                  <td>{department.isActive ? 'Active' : 'Inactive'}</td>
                  <td><div className="admin-management-actions">
                    {editing ? <><button className="btn btn-primary" disabled={saving} onClick={() => save(department)}>Save</button><button className="btn btn-secondary" onClick={() => setEditingId('')}>Cancel</button></> : <button className="btn btn-secondary" onClick={() => { setEditingId(department._id); setDraft({ name: department.name, description: department.description || '' }); }}>Edit</button>}
                    <button className="btn btn-secondary" disabled={saving} onClick={() => toggleActive(department)}>{department.isActive ? 'Deactivate' : 'Reactivate'}</button>
                  </div></td>
                </tr>;
              })}
              {departments.length === 0 && <tr><td colSpan="5">No departments yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </AdminPageShell>
  );
}
