import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useAuthForm } from '../auth/useAuthForm';
import { validateLogin } from '../auth/validation';
import { APP_NAME } from '../brand';
import { postLoginPath } from '../routes/redirect';
import { useToast } from '../toast/ToastContext';
import AuthLayout from '../components/AuthLayout';
import Button from '../components/Button';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';
import PasswordField from '../components/PasswordField';

export default function LoginPage() {
  const { status, user, login } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [values, setValues] = useState({ email: '', password: '' });
  const { fieldErrors, submitting, submit } = useAuthForm(validateLogin, async (credentials) => {
    const signedIn = await login(credentials);
    toast.success(`Welcome back, ${signedIn.name}!`);
  });

  if (status === 'loading') return <LoadingScreen />;
  // Covers both "already signed in" and "just signed in".
  if (user) return <Navigate to={postLoginPath(location, user)} replace />;

  const update = (event) => setValues({ ...values, [event.target.name]: event.target.value });

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Your tickets are waiting."
      footer={
        <>
          New to {APP_NAME}?{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
            Create an account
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
          autoComplete="current-password"
          placeholder="Enter your password"
          value={values.password}
          onChange={update}
          error={fieldErrors.password}
        />
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  );
}
