import { useEffect, useState } from 'react';
import AdminPageShell from '../components/AdminPageShell';
import * as categoryApi from '../api/categoryApi';
import * as departmentApi from '../api/departmentApi';
import './AdminManagement.css';

const blank = { name: '', icon: '', color: '#6B7280', department: '' };

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [draft, setDraft] = useState(blank);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => categoryApi.getManagedCategories().then((res) => setCategories(res.data));

  useEffect(() => {
    Promise.all([load(), departmentApi.getManagedDepartments().then((res) => setDepartments(res.data.filter((d) => d.isActive)))])
      .catch(() => setError('Could not load categories and departments.'))
      .finally(() => setLoading(false));
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      if (editingId) await categoryApi.updateCategory(editingId, draft);
      else await categoryApi.createCategory(draft);
      setDraft(blank); setEditingId(''); await load();
      setNotice(editingId ? 'Category updated.' : 'Category created.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save category.');
    } finally { setSaving(false); }
  };

  const beginEdit = (category) => {
    setEditingId(category._id);
    setDraft({ name: category.name, icon: category.icon || '', color: category.color || '#6B7280', department: category.department?._id || category.department });
  };

  const toggleActive = async (category) => {
    setSaving(true); setError(''); setNotice('');
    try {
      await categoryApi.updateCategory(category._id, { isActive: !category.isActive });
      await load();
      setNotice(category.isActive ? 'Category deactivated.' : 'Category reactivated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change category status.');
    } finally { setSaving(false); }
  };

  return (
    <AdminPageShell title="Categories" description="Categories route incoming reports to a department. Inactive categories stay hidden from public reporting forms.">
      {(error || notice) && <p className={error ? 'admin-management-error' : 'admin-management-loading'} role={error ? 'alert' : 'status'}>{error || notice}</p>}
      <section className="admin-management-card">
        <h2>{editingId ? 'Edit category' : 'Add a category'}</h2>
        <form onSubmit={submit}>
          <div className="admin-management-form-grid">
            <label className="field">Name<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} minLength={2} maxLength={60} required /></label>
            <label className="field">Icon label<input value={draft.icon} onChange={(e) => setDraft({ ...draft, icon: e.target.value })} maxLength={50} /></label>
            <label className="field">Department<select value={draft.department} onChange={(e) => setDraft({ ...draft, department: e.target.value })} required><option value="">Choose a department</option>{departments.map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}</select></label>
            <label className="field">Color<input type="color" className="admin-color-input" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} /></label>
          </div>
          <div className="admin-management-actions"><button className="btn btn-primary" disabled={saving || departments.length === 0}>{editingId ? 'Save category' : 'Create category'}</button>{editingId && <button type="button" className="btn btn-secondary" onClick={() => { setEditingId(''); setDraft(blank); }}>Cancel</button>}</div>
        </form>
      </section>

      {loading ? <p className="admin-management-loading">Loading categories…</p> : <div className="admin-management-table-wrap">
        <table className="admin-management-table"><thead><tr><th>Name</th><th>Department</th><th>Color</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{categories.map((category) => <tr key={category._id} className={category.isActive ? '' : 'admin-inactive-row'}>
            <td>{category.name}</td><td>{category.department?.name || 'Unknown department'}</td><td><span aria-label={category.color} style={{ display: 'inline-block', width: 18, height: 18, borderRadius: 4, background: category.color, verticalAlign: 'middle' }} /> {category.color}</td><td>{category.isActive ? 'Active' : 'Inactive'}</td>
            <td><div className="admin-management-actions"><button className="btn btn-secondary" onClick={() => beginEdit(category)}>Edit</button><button className="btn btn-secondary" disabled={saving || (!category.isActive && !category.department?.isActive)} onClick={() => toggleActive(category)}>{category.isActive ? 'Deactivate' : 'Reactivate'}</button></div></td>
          </tr>)}{categories.length === 0 && <tr><td colSpan="5">No categories yet.</td></tr>}</tbody>
        </table>
      </div>}
    </AdminPageShell>
  );
}
