import { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import * as userApi from '../api/userApi';
import './ProfilePage.css';

const roleName = (role = '') => role.split('_').map((part) => part[0]?.toUpperCase() + part.slice(1)).join(' ');

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [profile, setProfile] = useState(user);
  const [name, setName] = useState(user?.name || '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    userApi.getMyProfile()
      .then((response) => {
        if (cancelled) return;
        setProfile(response.data);
        setName(response.data.name);
      })
      .catch(() => !cancelled && setError('Could not load your profile. Please try again.'))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const response = await updateProfile({ name: name.trim() });
      setProfile(response.data);
      setName(response.data.name);
      setNotice('Your profile has been updated.');
    } catch (saveError) {
      setError(saveError.response?.data?.message || 'Could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const initials = (profile?.name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const joined = profile?.createdAt
    ? new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(profile.createdAt))
    : '—';

  return (
    <div className="profile-shell">
      <Navbar />
      <main className="profile-content" aria-labelledby="profile-title">
        <header className="profile-heading">
          <p className="profile-eyebrow">Your account</p>
          <h1 id="profile-title">Profile</h1>
          <p>Keep your account details current. Your email and access role are managed securely.</p>
        </header>

        {error && <p className="profile-alert profile-alert-error" role="alert">{error}</p>}
        {notice && <p className="profile-alert profile-alert-success" role="status">{notice}</p>}

        {loading ? (
          <p className="profile-loading" role="status">Loading your profile…</p>
        ) : profile ? (
          <div className="profile-grid">
            <section className="profile-card profile-identity" aria-label="Account identity">
              {profile.avatar ? (
                <img className="profile-avatar" src={profile.avatar} alt="" />
              ) : (
                <div className="profile-avatar profile-avatar-fallback" aria-hidden="true">{initials}</div>
              )}
              <div>
                <h2>{profile.name}</h2>
                <p>{profile.email}</p>
                <span className="profile-role">{roleName(profile.role)}</span>
              </div>
            </section>

            <form className="profile-card profile-form" onSubmit={save}>
              <h2>Personal details</h2>
              <label htmlFor="profile-name">Display name</label>
              <input
                id="profile-name"
                name="name"
                autoComplete="name"
                minLength={2}
                maxLength={80}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <p className="profile-field-hint">This name appears on your reports and comments.</p>
              <button className="btn btn-primary" type="submit" disabled={saving || name.trim() === profile.name}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </form>

            <section className="profile-card profile-account-details">
              <h2>Account details</h2>
              <dl>
                <div><dt>Email</dt><dd>{profile.email}</dd></div>
                <div><dt>Role</dt><dd>{roleName(profile.role)}</dd></div>
                <div><dt>Department</dt><dd>{profile.department?.name || 'No department assigned'}</dd></div>
                <div><dt>Member since</dt><dd>{joined}</dd></div>
              </dl>
            </section>
          </div>
        ) : (
          <p className="profile-loading">Profile details are unavailable.</p>
        )}
      </main>
    </div>
  );
}
