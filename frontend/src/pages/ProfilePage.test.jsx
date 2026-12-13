import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import ProfilePage from './ProfilePage';
import { renderWithRoutes, signedInClient, USER } from '../test/utils';

async function renderProfile(client = signedInClient()) {
  renderWithRoutes(<Route path="/profile" element={<ProfilePage />} />, { client, route: '/profile' });
  await screen.findByRole('heading', { name: 'Your profile' });
  return client;
}

const details = () => screen.getByRole('region', { name: 'Personal details' });
const passwords = () => screen.getByRole('region', { name: 'Change password' });
const current = () => within(passwords()).getByLabelText(/^current password$/i);
const next = () => within(passwords()).getByLabelText(/^new password$/i);

describe('ProfilePage', () => {
  describe('personal details', () => {
    it('shows the name to edit and the email as read-only', async () => {
      await renderProfile();

      expect(within(details()).getByLabelText('Name')).toHaveValue(USER.name);
      expect(within(details()).getByLabelText('Name')).toHaveAttribute('placeholder', 'Enter your full name');
      const email = within(details()).getByLabelText('Email');
      expect(email).toHaveValue(USER.email);
      expect(email).toBeDisabled();
      expect(email).toHaveAccessibleDescription(/can't be changed/);
    });

    it('only enables saving once the name has changed', async () => {
      await renderProfile();
      const save = within(details()).getByRole('button', { name: 'Save changes' });
      expect(save).toBeDisabled();

      await userEvent.type(within(details()).getByLabelText('Name'), ' Mehta');

      expect(save).toBeEnabled();
    });

    it('saves the new name and confirms it with a toast', async () => {
      const client = signedInClient();
      client.patch.mockResolvedValue({ user: { ...USER, name: 'Asha Mehta' } });
      await renderProfile(client);
      const name = within(details()).getByLabelText('Name');

      await userEvent.clear(name);
      await userEvent.type(name, '  Asha Mehta ');
      await userEvent.click(within(details()).getByRole('button', { name: 'Save changes' }));

      expect(client.patch).toHaveBeenCalledWith('/users/me', { name: 'Asha Mehta' });
      expect(await screen.findByRole('status')).toHaveTextContent('Your name has been updated');
      expect(name).toHaveValue('Asha Mehta');
    });

    it('requires a name without calling the API', async () => {
      const client = await renderProfile();
      const name = within(details()).getByLabelText('Name');

      await userEvent.clear(name);
      await userEvent.click(within(details()).getByRole('button', { name: 'Save changes' }));

      expect(name).toHaveAccessibleDescription('Name is required');
      expect(client.patch).not.toHaveBeenCalled();
    });

    it('shows a server failure in an error toast', async () => {
      const client = signedInClient();
      client.patch.mockRejectedValue(new ApiError(0, 'Unable to reach the server.'));
      await renderProfile(client);

      await userEvent.type(within(details()).getByLabelText('Name'), 'x');
      await userEvent.click(within(details()).getByRole('button', { name: 'Save changes' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    });
  });

  describe('change password', () => {
    it('has current and new password fields with placeholders and eye buttons', async () => {
      await renderProfile();

      expect(current()).toHaveAttribute('type', 'password');
      expect(current()).toHaveAttribute('placeholder', 'Enter your current password');
      expect(next()).toHaveAttribute('placeholder', 'Create a new password');

      const [showCurrent, showNew] = within(passwords()).getAllByRole('button', { name: 'Show password' });
      await userEvent.click(showNew);
      expect(next()).toHaveAttribute('type', 'text');
      expect(current()).toHaveAttribute('type', 'password');
      await userEvent.click(showCurrent);
      expect(current()).toHaveAttribute('type', 'text');
    });

    it('checks both fields before calling the API', async () => {
      const client = await renderProfile();

      await userEvent.type(next(), 'short');
      await userEvent.click(within(passwords()).getByRole('button', { name: 'Update password' }));

      expect(current()).toHaveAccessibleDescription('Current password is required');
      expect(next()).toHaveAccessibleDescription('New password must be at least 8 characters');
      expect(client.put).not.toHaveBeenCalled();
    });

    it('refuses a new password that is the same as the current one', async () => {
      const client = await renderProfile();

      await userEvent.type(current(), 'secret123');
      await userEvent.type(next(), 'secret123');
      await userEvent.click(within(passwords()).getByRole('button', { name: 'Update password' }));

      expect(next()).toHaveAccessibleDescription('New password must be different from your current password');
      expect(client.put).not.toHaveBeenCalled();
    });

    it('changes the password, clears the form and confirms it with a toast', async () => {
      const client = signedInClient();
      client.put.mockResolvedValue({ accessToken: 'tok-new', user: USER });
      await renderProfile(client);

      await userEvent.type(current(), 'secret123');
      await userEvent.type(next(), 'new-secret-456');
      await userEvent.click(within(passwords()).getByRole('button', { name: 'Update password' }));

      expect(client.put).toHaveBeenCalledWith('/users/me/password', {
        currentPassword: 'secret123',
        newPassword: 'new-secret-456',
      });
      expect(await screen.findByRole('status')).toHaveTextContent(/password changed/i);
      expect(client.setAccessToken).toHaveBeenCalledWith('tok-new');
      expect(current()).toHaveValue('');
      expect(next()).toHaveValue('');
    });

    it('shows a wrong current password next to that field', async () => {
      const client = signedInClient();
      client.put.mockRejectedValue(
        new ApiError(400, 'Validation failed', { currentPassword: 'Current password is incorrect' }),
      );
      await renderProfile(client);

      await userEvent.type(current(), 'wrong-pass');
      await userEvent.type(next(), 'new-secret-456');
      await userEvent.click(within(passwords()).getByRole('button', { name: 'Update password' }));

      expect(await screen.findByText('Current password is incorrect')).toBeInTheDocument();
      expect(current()).toHaveAccessibleDescription('Current password is incorrect');
      expect(next()).toHaveValue('new-secret-456');
    });
  });
});
