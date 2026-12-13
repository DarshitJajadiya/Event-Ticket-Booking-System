import { homePath, postLoginPath } from './redirect';
import { ADMIN, USER } from '../test/utils';

describe('homePath', () => {
  it('is the events list for a regular user', () => {
    expect(homePath(USER)).toBe('/events');
  });

  it('is the admin console for an admin', () => {
    expect(homePath(ADMIN)).toBe('/admin');
  });
});

describe('postLoginPath', () => {
  it('returns to the page the user was sent away from, with its query', () => {
    const location = { state: { from: { pathname: '/bookings', search: '?page=2' } } };

    expect(postLoginPath(location, USER)).toBe('/bookings?page=2');
  });

  it("falls back to the user's home page", () => {
    expect(postLoginPath({ state: null }, USER)).toBe('/events');
    expect(postLoginPath({ state: null }, ADMIN)).toBe('/admin');
  });
});
