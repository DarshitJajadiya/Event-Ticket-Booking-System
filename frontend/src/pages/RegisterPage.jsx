import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useAuthForm } from '../auth/useAuthForm';
import { PASSWORD_MIN_LENGTH, validateRegistration } from '../auth/validation';
import { APP_NAME } from '../brand';
import { homePath } from '../routes/redirect';
import { useToast } from '../toast/ToastContext';
import AuthLayout from '../components/AuthLayout';
import Button from '../components/Button';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';
import PasswordField from '../components/PasswordField';

export default function RegisterPage() {
  const { status, user, register } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const { fieldErrors, submitting, submit } = useAuthForm(validateRegistration, async ({ name, email, password }) => {
    const created = await register({ name: name.trim(), email: email.trim(), password });
    toast.success(`Welcome to ${APP_NAME}, ${created.name}! Your account is ready.`);
  });

  if (status === 'loading') return <LoadingScreen />;
  if (user) return <Navigate to={homePath(user)} replace />;

  const update = (event) => setValues({ ...values, [event.target.name]: event.target.value });

  return (
    <AuthLayout
      title="Create your account"
      subtitle="It takes less than a minute. Booking is instant after that."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </>
      }
    >
      <form
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit(values);
        }}
      >
        <FormField
          label="Name"
          name="name"
          autoComplete="name"
          placeholder="e.g. Asha Patel"
          value={values.name}
          onChange={update}
          error={fieldErrors.name}
        />
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={values.email}
          onChange={update}
          error={fieldErrors.email}
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder="Create a password"
          value={values.password}
          onChange={update}
          error={fieldErrors.password}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
