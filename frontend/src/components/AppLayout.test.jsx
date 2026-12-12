import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import AppLayout from './AppLayout';
import { ADMIN, renderWithRoutes, signedInClient, USER } from '../test/utils';

function renderLayout(user = USER) {
  const client = signedInClient(user);
  client.post.mockResolvedValue(null);
  renderWithRoutes(
    <Route element={<AppLayout />}>
      <Route path="/events" element={<h1>Events content</h1>} />
    </Route>,
    { client, route: '/events' },
  );
  return client;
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

  it('only shows the Admin link to admins', async () => {
    renderLayout(USER);
    await screen.findByRole('heading', { name: 'Events content' });
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('shows the Admin link to an admin', async () => {
    renderLayout(ADMIN);

    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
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

  it('signs out and returns to the sign-in page', async () => {
    const client = renderLayout();
    await screen.findByRole('heading', { name: 'Events content' });

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(client.post).toHaveBeenCalledWith('/auth/logout');
    expect(await screen.findByRole('heading', { name: 'Page /login' })).toBeInTheDocument();
  });
});
