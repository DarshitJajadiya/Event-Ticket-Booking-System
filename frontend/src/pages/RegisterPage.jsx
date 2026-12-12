import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { useAuthForm } from '../auth/useAuthForm';
import { PASSWORD_MIN_LENGTH, validateRegistration } from '../auth/validation';
import Alert from '../components/Alert';
import AuthLayout from '../components/AuthLayout';
import Button from '../components/Button';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';

export default function RegisterPage() {
  const { status, user, register } = useAuth();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const { fieldErrors, formError, submitting, submit } = useAuthForm(
    validateRegistration,
    ({ name, email, password }) => register({ name: name.trim(), email: email.trim(), password }),
  );

  if (status === 'loading') return <LoadingScreen />;
  if (user) return <Navigate to="/events" replace />;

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
        <Alert>{formError}</Alert>
        <FormField
          label="Name"
          name="name"
          autoComplete="name"
          value={values.name}
          onChange={update}
          error={fieldErrors.name}
        />
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={update}
          error={fieldErrors.email}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={update}
            error={fieldErrors.password}
            hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
          />
          <FormField
            label="Confirm password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={update}
            error={fieldErrors.confirmPassword}
          />
        </div>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
