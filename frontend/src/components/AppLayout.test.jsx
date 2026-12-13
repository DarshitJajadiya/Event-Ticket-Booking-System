import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import AppLayout from './AppLayout';
import { APP_NAME } from '../brand';
import { ADMIN, renderWithRoutes, signedInClient, USER } from '../test/utils';

function renderLayout(user = USER, route = '/events') {
  const client = signedInClient(user);
  client.post.mockResolvedValue(null);
  renderWithRoutes(
    <Route element={<AppLayout />}>
      <Route path="/events" element={<h1>Events content</h1>} />
      <Route path="/admin" element={<h1>Admin content</h1>} />
      <Route path="/profile" element={<h1>Profile content</h1>} />
    </Route>,
    { client, route },
  );
  return client;
}

const accountButton = () => screen.getByRole('button', { name: `Account menu for ${USER.name}` });

async function openAccountMenu() {
  await screen.findByRole('heading', { name: 'Events content' });
  await userEvent.click(accountButton());
  return screen.getByRole('menu', { name: 'Account' });
}

describe('AppLayout', () => {
  it('shows the page with navigation for a signed-in user', async () => {
    renderLayout();

    expect(await screen.findByRole('heading', { name: 'Events content' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav).toContainElement(screen.getByRole('link', { name: 'Events' }));
    expect(screen.getByRole('link', { name: 'My bookings' })).toHaveAttribute('href', '/bookings');
    expect(screen.getByText(USER.name)).toBeInTheDocument();
  });

  it('does not show the admin console to a regular user', async () => {
    renderLayout(USER);
    await screen.findByRole('heading', { name: 'Events content' });

    expect(screen.queryByRole('link', { name: 'Manage events' })).not.toBeInTheDocument();
  });

  it('shows an admin the admin console instead of the booking pages', async () => {
    renderLayout(ADMIN, '/admin');
    await screen.findByRole('heading', { name: 'Admin content' });

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Manage events' })).toHaveAttribute('href', '/admin');
    expect(within(nav).getByRole('link', { name: 'All bookings' })).toHaveAttribute('href', '/admin/bookings');
    expect(within(nav).queryByRole('link', { name: 'Events' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument();
  });

  it("links the logo to the signed-in user's home page", async () => {
    renderLayout(ADMIN, '/admin');
    await screen.findByRole('heading', { name: 'Admin content' });

    expect(screen.getByRole('link', { name: APP_NAME })).toHaveAttribute('href', '/admin');
  });

  it('marks the current page in the navigation', async () => {
    renderLayout();

    expect(await screen.findByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page');
  });

  it('opens and closes the menu on small screens', async () => {
    renderLayout();
    const toggle = await screen.findByRole('button', { name: 'Menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  describe('the account menu', () => {
    it('is closed at first, so Sign out is not shown in the header', async () => {
      renderLayout();
      await screen.findByRole('heading', { name: 'Events content' });

      expect(accountButton()).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    });

    it('opens from the user name, showing who is signed in, Profile and Sign out', async () => {
      renderLayout();

      const menu = await openAccountMenu();

      expect(accountButton()).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText(USER.email)).toBeInTheDocument();
      const items = within(menu).getAllByRole('menuitem');
      expect(items.map((item) => item.textContent)).toEqual(['Profile', 'Sign out']);
      expect(items[0]).toHaveFocus();
    });

    it('moves between items with the arrow keys and closes with Escape', async () => {
      renderLayout();
      const menu = await openAccountMenu();
      const [profile, signOut] = within(menu).getAllByRole('menuitem');

      await userEvent.keyboard('{ArrowDown}');
      expect(signOut).toHaveFocus();
      await userEvent.keyboard('{ArrowDown}');
      expect(profile).toHaveFocus();

      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(accountButton()).toHaveFocus();
    });

    it('closes when clicking outside it', async () => {
      renderLayout();
      await openAccountMenu();

      await userEvent.click(screen.getByRole('heading', { name: 'Events content' }));

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('opens the profile page from Profile', async () => {
      renderLayout();
      const menu = await openAccountMenu();

      await userEvent.click(within(menu).getByRole('menuitem', { name: 'Profile' }));

      expect(await screen.findByRole('heading', { name: 'Profile content' })).toBeInTheDocument();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('signs out, confirms it with a toast and returns to the sign-in page', async () => {
      const client = renderLayout();
      const menu = await openAccountMenu();

      await userEvent.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));

      expect(client.post).toHaveBeenCalledWith('/auth/logout');
      expect(await screen.findByRole('heading', { name: 'Page /login' })).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('You have been signed out');
    });
  });
});
