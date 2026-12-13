/**
 * Helpers for tests that need registered users and session cookies.
 */
const request = require('supertest');
const { seedAdmin } = require('../../src/db/seed');

const REFRESH_COOKIE = 'refreshToken';

/** Registers a user through the API and returns the credentials used. */
async function registerUser(app, overrides = {}) {
  const user = { name: 'Asha Patel', email: 'asha@example.com', password: 'secret123', ...overrides };
  await request(app).post('/api/auth/register').send(user).expect(201);
  return user;
}

/** Returns the raw Set-Cookie string for the refresh cookie, or undefined. */
function getRefreshSetCookie(res) {
  const cookies = res.headers['set-cookie'] || [];
  return cookies.find((cookie) => cookie.startsWith(`${REFRESH_COOKIE}=`));
}

/** Returns the refresh token value from a response's Set-Cookie header, or undefined. */
function getRefreshToken(res) {
  const cookie = getRefreshSetCookie(res);
  return cookie ? decodeURIComponent(cookie.split(';')[0].split('=')[1]) : undefined;
}

/** Formats a refresh token as a Cookie request header value. */
function refreshCookieHeader(token) {
  return `${REFRESH_COOKIE}=${encodeURIComponent(token)}`;
}

/** Logs in and returns { res, accessToken, refreshToken }. */
async function loginUser(app, { email, password }) {
  const res = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
  return { res, accessToken: res.body.accessToken, refreshToken: getRefreshToken(res) };
}

/**
 * Creates the admin account (via the seed) and a regular user, logs both in
 * and returns ready-to-use Authorization header values plus their user ids.
 */
async function createSessions(app) {
  const adminDetails = { name: 'Site Admin', email: 'admin@example.com', password: 'admin-pass-123' };
  await seedAdmin(adminDetails);
  const userDetails = await registerUser(app, { email: 'user@example.com' });

  const admin = await loginUser(app, adminDetails);
  const user = await loginUser(app, userDetails);
  return {
    adminAuth: `Bearer ${admin.accessToken}`,
    userAuth: `Bearer ${user.accessToken}`,
    adminId: admin.res.body.user.id,
    userId: user.res.body.user.id,
  };
}

/** Registers and signs in `count` more regular users; returns their Authorization header values. */
async function createUserAuths(app, count) {
  const auths = [];
  for (let i = 1; i <= count; i += 1) {
    const details = await registerUser(app, { name: `Buyer ${i}`, email: `buyer${i}@example.com` });
    auths.push(`Bearer ${(await loginUser(app, details)).accessToken}`);
  }
  return auths;
}

module.exports = {
  REFRESH_COOKIE,
  createUserAuths,
  registerUser,
  loginUser,
  createSessions,
  getRefreshSetCookie,
  getRefreshToken,
  refreshCookieHeader,
};
