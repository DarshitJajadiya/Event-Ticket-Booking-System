import { useId, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useAuthForm } from '../auth/useAuthForm';
import { PASSWORD_MIN_LENGTH, validatePasswordChange, validateProfile } from '../auth/validation';
import { useToast } from '../toast/ToastContext';
import Button from '../components/Button';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';
import PasswordField from '../components/PasswordField';

const MEMBER_SINCE = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
const EMPTY_PASSWORDS = { currentPassword: '', newPassword: '' };

/** The signed-in user's account: change the name (not the email) and the password. */
export default function ProfilePage() {
  const { user } = useAuth();
  // Normally behind ProtectedRoute; this covers the moment while a session restores.
  if (!user) return <LoadingScreen />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex items-center gap-4">
        <span
          className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand-700"
          aria-hidden="true"
        >
          {user.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Your profile</h1>
          <p className="truncate text-slate-600">
            {user.email}
            {user.createdAt && ` · Member since ${MEMBER_SINCE.format(new Date(user.createdAt))}`}
          </p>
        </div>
      </div>

      <div className="mt-8 space-y-6">
        <DetailsCard />
        <PasswordCard />
      </div>
    </div>
  );
}

function Card({ title, description, children }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 id={headingId} className="text-lg font-semibold text-slate-900">
        {title}
      </h2>
      <p className="mt-1 text-sm text-slate-600">{description}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function DetailsCard() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const { fieldErrors, submitting, submit } = useAuthForm(validateProfile, async (values) => {
    const updated = await updateProfile({ name: values.name.trim() });
    setName(updated.name);
    toast.success('Your name has been updated');
  });

  const unchanged = name.trim() === user.name;

  return (
    <Card title="Personal details" description="This is the name shown on your account and bookings.">
      <form
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit({ name });
        }}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Name"
            name="name"
            autoComplete="name"
            placeholder="Enter your full name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={fieldErrors.name}
          />
          <FormField
            label="Email"
            name="email"
            type="email"
            value={user.email}
            disabled
            hint="You sign in with this email, so it can't be changed."
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={submitting || unchanged} className="w-full sm:w-auto">
            {submitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { changePassword } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState(EMPTY_PASSWORDS);
  const { fieldErrors, submitting, submit } = useAuthForm(validatePasswordChange, async (passwords) => {
    await changePassword(passwords);
    setValues(EMPTY_PASSWORDS);
    toast.success('Password changed. You have been signed out on your other devices.');
  });

  const update = (event) => setValues({ ...values, [event.target.name]: event.target.value });

  return (
    <Card
      title="Change password"
      description="Enter your current password, then choose a new one. Other devices will be signed out."
    >
      <form
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit(values);
        }}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <PasswordField
            label="Current password"
            name="currentPassword"
            autoComplete="current-password"
            placeholder="Enter your current password"
            value={values.currentPassword}
            onChange={update}
            error={fieldErrors.currentPassword}
          />
          <PasswordField
            label="New password"
            name="newPassword"
            autoComplete="new-password"
            placeholder="Create a new password"
            value={values.newPassword}
            onChange={update}
            error={fieldErrors.newPassword}
            hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
            {submitting ? 'Updating…' : 'Update password'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
