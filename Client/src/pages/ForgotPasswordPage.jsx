import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import FormField from '../components/FormField';
import { forgotPassword } from '../api/authApi';
import { forgotPasswordSchema } from '../validation/authSchemas';
import '../components/forms.css';

export default function ForgotPasswordPage() {
  const [serverError, setServerError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = async ({ email }) => {
    setServerError('');
    try {
      await forgotPassword(email);
      setSubmitted(true);
    } catch (error) {
      setServerError(error.response?.data?.message || 'We could not process that request. Please try again.');
    }
  };

  return (
    <AuthLayout
      title="A clear path back to your account."
      subtitle="We’ll send a secure password reset link to the email address on your CivicFix account."
    >
      <h2>Forgot your password?</h2>
      {submitted ? (
        <div className="auth-result" role="status">
          <p>If an account exists for that email, a password reset link is on its way. Check your inbox.</p>
          <p className="form-footer-link"><Link to="/login">Back to log in</Link></p>
        </div>
      ) : (
        <>
          <p className="subtitle">Enter your account email and we’ll send you a reset link.</p>
          {serverError && <div className="form-banner-error" role="alert">{serverError}</div>}
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <FormField
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              error={errors.email}
              {...register('email')}
            />
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
          <p className="form-footer-link">Remembered it? <Link to="/login">Log in</Link></p>
        </>
      )}
    </AuthLayout>
  );
}
