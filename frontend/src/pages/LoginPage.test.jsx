import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import LoginPage from './LoginPage';
import { ADMIN, createFakeClient, renderWithRoutes, signedInClient, USER } from '../test/utils';

function renderLogin({ client = createFakeClient(), route = '/login' } = {}) {
  return renderWithRoutes(<Route path="/login" element={<LoginPage />} />, { client, route });
}

async function fillAndSubmit(email, password) {
  if (email) await userEvent.type(screen.getByLabelText(/^email$/i), email);
  if (password) await userEvent.type(screen.getByLabelText(/^password$/i), password);
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
}

describe('LoginPage', () => {
  it('shows the sign-in form with a link to create an account', async () => {
    renderLogin();

    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^email$/i)).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('type', 'password');
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute('href', '/register');
  });

  it('has placeholders and lets the user reveal the password', async () => {
    renderLogin();
    const password = await screen.findByLabelText(/^password$/i);

    expect(screen.getByLabelText(/^email$/i)).toHaveAttribute('placeholder', 'you@example.com');
    expect(password).toHaveAttribute('placeholder', 'Enter your password');

    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);

    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('points out missing fields without calling the API', async () => {
    const { client } = renderLogin();
    await screen.findByRole('heading', { name: /sign in/i });

    await fillAndSubmit('', '');

    expect(screen.getByLabelText(/^email$/i)).toHaveAccessibleDescription('Email is required');
    expect(screen.getByLabelText(/^password$/i)).toHaveAccessibleDescription('Password is required');
    expect(screen.getByLabelText(/^email$/i)).toHaveAttribute('aria-invalid', 'true');
    expect(client.post).not.toHaveBeenCalled();
  });

  it('signs in, welcomes the user back and opens the events page', async () => {
    const client = createFakeClient();
    client.post.mockResolvedValue({ accessToken: 'tok', user: USER });
    renderLogin({ client });
    await screen.findByRole('heading', { name: /sign in/i });

    await fillAndSubmit(USER.email, 'secret123');

    expect(await screen.findByRole('heading', { name: 'Page /events' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(`Welcome back, ${USER.name}!`);
    expect(client.post).toHaveBeenCalledWith('/auth/login', { email: USER.email, password: 'secret123' });
  });

  it('returns to the page the user was sent away from', async () => {
    const client = createFakeClient();
    client.post.mockResolvedValue({ accessToken: 'tok', user: USER });
    renderWithRoutes(<Route path="/login" element={<LoginPage />} />, {
      client,
      route: { pathname: '/login', state: { from: { pathname: '/bookings' } } },
    });
    await screen.findByRole('heading', { name: /sign in/i });

    await fillAndSubmit(USER.email, 'secret123');

    expect(await screen.findByRole('heading', { name: 'Page /bookings' })).toBeInTheDocument();
  });

  it('shows the server message in an error toast when the credentials are wrong', async () => {
    const client = createFakeClient();
    client.post.mockRejectedValue(new ApiError(401, 'Invalid email or password'));
    renderLogin({ client });
    await screen.findByRole('heading', { name: /sign in/i });

    await fillAndSubmit(USER.email, 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('disables the button while signing in', async () => {
    const client = createFakeClient();
    client.post.mockReturnValue(new Promise(() => {}));
    renderLogin({ client });
    await screen.findByRole('heading', { name: /sign in/i });

    await fillAndSubmit(USER.email, 'secret123');

    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
  });

  it('opens the admin console when an admin signs in', async () => {
    const client = createFakeClient();
    client.post.mockResolvedValue({ accessToken: 'tok', user: ADMIN });
    renderLogin({ client });
    await screen.findByRole('heading', { name: /sign in/i });

    await fillAndSubmit(ADMIN.email, 'admin-pass-123');

    expect(await screen.findByRole('heading', { name: 'Page /admin' })).toBeInTheDocument();
  });

  it('sends an admin who is already signed in straight to the admin console', async () => {
    renderLogin({ client: signedInClient(ADMIN) });

    expect(await screen.findByRole('heading', { name: 'Page /admin' })).toBeInTheDocument();
  });

  it('sends someone who is already signed in straight to the events page', async () => {
    renderLogin({ client: signedInClient() });

    expect(await screen.findByRole('heading', { name: 'Page /events' })).toBeInTheDocument();
  });
});
