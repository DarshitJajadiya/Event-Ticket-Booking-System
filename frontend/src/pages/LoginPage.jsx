import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useAuthForm } from '../auth/useAuthForm';
import { validateLogin } from '../auth/validation';
import { postLoginPath } from '../routes/redirect';
import Alert from '../components/Alert';
import AuthLayout from '../components/AuthLayout';
import Button from '../components/Button';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';

export default function LoginPage() {
  const { status, user, login } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState({ email: '', password: '' });
  const { fieldErrors, formError, submitting, submit } = useAuthForm(validateLogin, login);

  if (status === 'loading') return <LoadingScreen />;
  // Covers both "already signed in" and "just signed in".
  if (user) return <Navigate to={postLoginPath(location)} replace />;

  const update = (event) => setValues({ ...values, [event.target.name]: event.target.value });

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Your tickets are waiting."
      footer={
        <>
          New to Seatwise?{' '}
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
        <Alert>{formError}</Alert>
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={update}
          error={fieldErrors.email}
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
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
