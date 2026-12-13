import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { ApiError } from '../api/client';
import { AuthProvider } from '../auth/AuthContext';
import { ToastProvider } from '../toast/ToastContext';

export const USER = { id: 1, name: 'Asha Patel', email: 'asha@example.com', role: 'user' };
export const ADMIN = { id: 2, name: 'Admin', email: 'admin@example.com', role: 'admin' };

/**
 * Text as Testing Library compares it: dates from Intl use thin and narrow
 * no-break spaces, which it collapses to plain spaces in the page.
 */
export function asRendered(text) {
  return text.replace(/\s+/g, ' ');
}

/** A stand-in for the API client: every method is a mock. By default nobody is signed in. */
export function createFakeClient(overrides = {}) {
  return {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    refreshSession: vi.fn().mockRejectedValue(new ApiError(401, 'Refresh token missing')),
    getAccessToken: vi.fn(() => null),
    setAccessToken: vi.fn(),
    setSessionExpiredHandler: vi.fn(),
    ...overrides,
  };
}

/** A client whose session restores as `user` on load. */
export function signedInClient(user = USER, overrides = {}) {
  return createFakeClient({
    refreshSession: vi.fn().mockResolvedValue({ accessToken: 'token', user }),
    ...overrides,
  });
}

/** Placeholder page that shows where the router ended up, and any redirect state. */
export function LocationProbe({ label }) {
  const location = useLocation();
  return (
    <div>
      <h1>{label}</h1>
      <p data-testid="from">{location.state?.from?.pathname ?? ''}</p>
    </div>
  );
}

/**
 * Renders `routes` (a fragment of <Route> elements) inside the toast and auth providers
 * and a memory router starting at `route`. Unmatched paths render a probe naming the path.
 */
export function renderWithRoutes(routes, { client = createFakeClient(), route = '/' } = {}) {
  const result = render(
    <ToastProvider>
      <AuthProvider client={client}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            {routes}
            <Route path="*" element={<CatchAll />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
  return { ...result, client };
}

function CatchAll() {
  const { pathname } = useLocation();
  return <LocationProbe label={`Page ${pathname}`} />;
}
