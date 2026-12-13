import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import ProtectedRoute from './ProtectedRoute';
import { ADMIN, createFakeClient, renderWithRoutes, signedInClient, USER } from '../test/utils';

const routes = (
  <>
    <Route element={<ProtectedRoute />}>
      <Route path="/profile" element={<h1>Profile</h1>} />
    </Route>
    <Route element={<ProtectedRoute role="user" />}>
      <Route path="/bookings" element={<h1>My bookings</h1>} />
    </Route>
    <Route element={<ProtectedRoute role="admin" />}>
      <Route path="/admin" element={<h1>Admin dashboard</h1>} />
    </Route>
  </>
);

describe('ProtectedRoute', () => {
  it('shows a loading state while the session is being restored', () => {
    const client = createFakeClient({ refreshSession: vi.fn(() => new Promise(() => {})) });
    renderWithRoutes(routes, { client, route: '/bookings' });

    expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
    expect(screen.queryByRole('heading', { name: 'My bookings' })).not.toBeInTheDocument();
  });

  it('sends anonymous visitors to sign in, remembering where they were going', async () => {
    renderWithRoutes(routes, { route: '/bookings' });

    expect(await screen.findByRole('heading', { name: 'Page /login' })).toBeInTheDocument();
    expect(screen.getByTestId('from')).toHaveTextContent('/bookings');
  });

  it('shows the page to a signed-in user', async () => {
    renderWithRoutes(routes, { client: signedInClient(USER), route: '/bookings' });

    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
  });

  it('keeps regular users out of admin pages', async () => {
    renderWithRoutes(routes, { client: signedInClient(USER), route: '/admin' });

    expect(await screen.findByRole('heading', { name: 'Page /events' })).toBeInTheDocument();
  });

  it('sends an admin from attendee pages to the admin console', async () => {
    renderWithRoutes(routes, { client: signedInClient(ADMIN), route: '/bookings' });

    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
  });

  it('lets anyone signed in into pages open to every role', async () => {
    renderWithRoutes(routes, { client: signedInClient(ADMIN), route: '/profile' });

    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });

  it('lets an admin into admin pages', async () => {
    renderWithRoutes(routes, { client: signedInClient(ADMIN), route: '/admin' });

    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
  });
});
