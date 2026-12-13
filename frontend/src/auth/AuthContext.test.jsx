import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/client';
import { AuthProvider, useAuth } from './AuthContext';
import { createFakeClient, signedInClient, USER } from '../test/utils';

/** Shows the auth state and exposes its actions as buttons. */
function Probe() {
  const { status, user, login, register, logout, updateProfile, changePassword } = useAuth();
  const ignore = () => {};
  return (
    <div>
      <p>status: {status}</p>
      <p>user: {user?.name ?? 'none'}</p>
      <button onClick={() => login({ email: USER.email, password: 'secret123' }).catch(ignore)}>login</button>
      <button
        onClick={() =>
          register({ name: USER.name, email: USER.email, password: 'secret123' }).catch(ignore)
        }
      >
        register
      </button>
      <button onClick={() => logout()}>logout</button>
      <button onClick={() => updateProfile({ name: 'Asha Mehta' }).catch(ignore)}>update profile</button>
      <button
        onClick={() => changePassword({ currentPassword: 'secret123', newPassword: 'new-secret-456' }).catch(ignore)}
      >
        change password
      </button>
    </div>
  );
}

function renderProbe(client) {
  render(
    <AuthProvider client={client}>
      <Probe />
    </AuthProvider>,
  );
}

describe('AuthProvider', () => {
  it('restores the session from the refresh cookie on load', async () => {
    const client = signedInClient();
    renderProbe(client);

    expect(screen.getByText('status: loading')).toBeInTheDocument();
    expect(await screen.findByText('status: authenticated')).toBeInTheDocument();
    expect(screen.getByText(`user: ${USER.name}`)).toBeInTheDocument();
  });

  it('is anonymous when there is no session to restore', async () => {
    renderProbe(createFakeClient());

    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
    expect(screen.getByText('user: none')).toBeInTheDocument();
  });

  it('logs in with the credentials and keeps the access token', async () => {
    const client = createFakeClient();
    client.post.mockResolvedValue({ accessToken: 'tok-1', user: USER });
    renderProbe(client);
    await screen.findByText('status: anonymous');

    await userEvent.click(screen.getByRole('button', { name: 'login' }));

    expect(await screen.findByText(`user: ${USER.name}`)).toBeInTheDocument();
    expect(client.post).toHaveBeenCalledWith('/auth/login', { email: USER.email, password: 'secret123' });
    expect(client.setAccessToken).toHaveBeenCalledWith('tok-1');
  });

  it('stays anonymous when login is rejected', async () => {
    const client = createFakeClient();
    client.post.mockRejectedValue(new ApiError(401, 'Invalid email or password'));
    renderProbe(client);
    await screen.findByText('status: anonymous');

    await userEvent.click(screen.getByRole('button', { name: 'login' }));

    expect(screen.getByText('status: anonymous')).toBeInTheDocument();
    expect(client.setAccessToken).not.toHaveBeenCalled();
  });

  it('registers the account and then signs the new user in', async () => {
    const client = createFakeClient();
    client.post
      .mockResolvedValueOnce({ user: USER })
      .mockResolvedValueOnce({ accessToken: 'tok-2', user: USER });
    renderProbe(client);
    await screen.findByText('status: anonymous');

    await userEvent.click(screen.getByRole('button', { name: 'register' }));

    expect(await screen.findByText('status: authenticated')).toBeInTheDocument();
    expect(client.post).toHaveBeenNthCalledWith(1, '/auth/register', {
      name: USER.name,
      email: USER.email,
      password: 'secret123',
    });
    expect(client.post).toHaveBeenNthCalledWith(2, '/auth/login', { email: USER.email, password: 'secret123' });
  });

  it('logs out on the server and forgets the user and token', async () => {
    const client = signedInClient();
    client.post.mockResolvedValue(null);
    renderProbe(client);
    await screen.findByText('status: authenticated');

    await userEvent.click(screen.getByRole('button', { name: 'logout' }));

    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
    expect(client.post).toHaveBeenCalledWith('/auth/logout');
    expect(client.setAccessToken).toHaveBeenCalledWith(null);
  });

  it('still signs out locally when the logout request fails', async () => {
    const client = signedInClient();
    client.post.mockRejectedValue(new ApiError(0, 'Unable to reach the server'));
    renderProbe(client);
    await screen.findByText('status: authenticated');

    await userEvent.click(screen.getByRole('button', { name: 'logout' }));

    expect(await screen.findByText('status: anonymous')).toBeInTheDocument();
  });

  it('updates the signed-in user after a profile change', async () => {
    const client = signedInClient();
    client.patch.mockResolvedValue({ user: { ...USER, name: 'Asha Mehta' } });
    renderProbe(client);
    await screen.findByText('status: authenticated');

    await userEvent.click(screen.getByRole('button', { name: 'update profile' }));

    expect(await screen.findByText('user: Asha Mehta')).toBeInTheDocument();
    expect(client.patch).toHaveBeenCalledWith('/users/me', { name: 'Asha Mehta' });
  });

  it('keeps the user signed in with the new access token after a password change', async () => {
    const client = signedInClient();
    client.put.mockResolvedValue({ accessToken: 'tok-3', user: USER });
    renderProbe(client);
    await screen.findByText('status: authenticated');

    await userEvent.click(screen.getByRole('button', { name: 'change password' }));

    expect(client.put).toHaveBeenCalledWith('/users/me/password', {
      currentPassword: 'secret123',
      newPassword: 'new-secret-456',
    });
    await vi.waitFor(() => expect(client.setAccessToken).toHaveBeenCalledWith('tok-3'));
    expect(screen.getByText('status: authenticated')).toBeInTheDocument();
  });

  it('changes nothing when a password change is rejected', async () => {
    const client = signedInClient();
    client.put.mockRejectedValue(new ApiError(400, 'Validation failed', { currentPassword: 'Current password is incorrect' }));
    renderProbe(client);
    await screen.findByText('status: authenticated');

    await userEvent.click(screen.getByRole('button', { name: 'change password' }));

    expect(client.setAccessToken).not.toHaveBeenCalled();
    expect(screen.getByText(`user: ${USER.name}`)).toBeInTheDocument();
  });

  it('becomes anonymous when the client reports the session has expired', async () => {
    const client = signedInClient();
    renderProbe(client);
    await screen.findByText('status: authenticated');

    const onSessionExpired = client.setSessionExpiredHandler.mock.calls.at(-1)[0];
    act(() => onSessionExpired());

    expect(screen.getByText('status: anonymous')).toBeInTheDocument();
  });

  it('throws a helpful error when useAuth is used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Probe />)).toThrow(/useAuth must be used inside <AuthProvider>/);
  });
});
