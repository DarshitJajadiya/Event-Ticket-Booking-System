import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import RegisterPage from './RegisterPage';
import { createFakeClient, renderWithRoutes, USER } from '../test/utils';

async function renderRegister(client = createFakeClient()) {
  renderWithRoutes(<Route path="/register" element={<RegisterPage />} />, { client, route: '/register' });
  await screen.findByRole('heading', { name: /create your account/i });
  return client;
}

const field = {
  name: () => screen.getByLabelText(/^name$/i),
  email: () => screen.getByLabelText(/^email$/i),
  password: () => screen.getByLabelText(/^password$/i),
};

async function fillForm({ name = USER.name, email = USER.email, password = 'secret123' } = {}) {
  if (name) await userEvent.type(field.name(), name);
  if (email) await userEvent.type(field.email(), email);
  if (password) await userEvent.type(field.password(), password);
  await userEvent.click(screen.getByRole('button', { name: /create account/i }));
}

describe('RegisterPage', () => {
  it('asks for the password once, with helpful placeholders', async () => {
    await renderRegister();

    expect(field.name()).toHaveAttribute('placeholder', 'e.g. Asha Patel');
    expect(field.email()).toHaveAttribute('placeholder', 'you@example.com');
    expect(field.password()).toHaveAttribute('placeholder', 'Create a password');
    expect(screen.queryByLabelText(/confirm password/i)).not.toBeInTheDocument();
  });

  it('shows and hides the password with the eye button', async () => {
    await renderRegister();
    await userEvent.type(field.password(), 'secret123');

    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(field.password()).toHaveAttribute('type', 'text');
    expect(field.password()).toHaveValue('secret123');

    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(field.password()).toHaveAttribute('type', 'password');
  });

  it('links back to sign in for existing users', async () => {
    await renderRegister();

    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login');
  });

  it('checks every field before calling the API', async () => {
    const client = await renderRegister();

    await fillForm({ name: '', email: 'not-an-email', password: 'short' });

    expect(field.name()).toHaveAccessibleDescription('Name is required');
    expect(field.email()).toHaveAccessibleDescription('Email must be a valid email address');
    expect(field.password()).toHaveAccessibleDescription('Password must be at least 8 characters');
    expect(client.post).not.toHaveBeenCalled();
  });

  it('creates the account, signs in, welcomes the user and opens the events page', async () => {
    const client = createFakeClient();
    client.post
      .mockResolvedValueOnce({ user: USER })
      .mockResolvedValueOnce({ accessToken: 'tok', user: USER });
    await renderRegister(client);

    await fillForm();

    expect(await screen.findByRole('heading', { name: 'Page /events' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(`Welcome to Evently, ${USER.name}! Your account is ready.`);
    expect(client.post).toHaveBeenCalledWith('/auth/register', {
      name: USER.name,
      email: USER.email,
      password: 'secret123',
    });
  });

  it('shows the server message in an error toast when the email is already registered', async () => {
    const client = createFakeClient();
    client.post.mockRejectedValue(new ApiError(409, 'Email is already registered'));
    await renderRegister(client);

    await fillForm();

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered');
  });

  it('shows field errors returned by the server next to their fields', async () => {
    const client = createFakeClient();
    client.post.mockRejectedValue(
      new ApiError(400, 'Invalid input', { password: 'Password must be at most 72 characters' }),
    );
    await renderRegister(client);

    await fillForm();

    expect(await screen.findByText('Password must be at most 72 characters')).toBeInTheDocument();
    expect(field.password()).toHaveAccessibleDescription('Password must be at most 72 characters');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
