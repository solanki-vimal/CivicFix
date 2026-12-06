import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import FormField from '../components/FormField';
import { resetPassword } from '../api/authApi';
import { resetPasswordSchema } from '../validation/authSchemas';
import '../components/forms.css';

export default function ResetPasswordPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [completed, setCompleted] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetPasswordSchema) });

  const onSubmit = async ({ password }) => {
    setServerError('');
    try {
      await resetPassword(token, password);
      setCompleted(true);
    } catch (error) {
      setServerError(error.response?.data?.message || 'We could not reset your password. Request a new link and try again.');
    }
  };

  return (
    <AuthLayout
      title="Get back to the work that matters."
      subtitle="Choose a new password to return to CivicFix and keep following your community’s reports."
    >
      <h2>Set a new password</h2>
      {completed ? (
        <div className="auth-result" role="status">
          <p>Your password has been updated. You can now log in with your new password.</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/login', { replace: true })}>
            Go to log in
          </button>
        </div>
      ) : (
        <>
          <p className="subtitle">Use at least 8 characters for your new password.</p>
          {serverError && <div className="form-banner-error" role="alert">{serverError}</div>}
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <FormField
              id="password"
              label="New password"
              type="password"
              autoComplete="new-password"
              revealable
              error={errors.password}
              {...register('password')}
            />
            <FormField
              id="confirmPassword"
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              revealable
              error={errors.confirmPassword}
              {...register('confirmPassword')}
            />
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Updating…' : 'Update password'}
            </button>
          </form>
          <p className="form-footer-link"><Link to="/login">Back to log in</Link></p>
        </>
      )}
    </AuthLayout>
  );
}
