/**
 * PATCH /api/users/me           change your own display name (the email is fixed)
 * PUT   /api/users/me/password  change your own password
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { createApp } = require('../../src/app');
const config = require('../../src/config/env');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { registerUser, loginUser, getRefreshToken, refreshCookieHeader } = require('../helpers/auth');

const app = createApp();
const PASSWORD = 'secret123';
const NEW_PASSWORD = 'new-secret-456';

let session;

beforeEach(async () => {
  await resetDatabase();
  const user = await registerUser(app);
  session = await loginUser(app, user);
});

afterAll(closeDatabase);

function updateMe(body, auth = `Bearer ${session.accessToken}`) {
  const req = request(app).patch('/api/users/me');
  return (auth ? req.set('Authorization', auth) : req).send(body);
}

function changePassword(body, auth = `Bearer ${session.accessToken}`) {
  const req = request(app).put('/api/users/me/password');
  return (auth ? req.set('Authorization', auth) : req).send(body);
}

function refresh(token) {
  return request(app).post('/api/auth/refresh').set('Cookie', refreshCookieHeader(token));
}

describe('PATCH /api/users/me', () => {
  it('updates the name and returns the profile without the password hash', async () => {
    const res = await updateMe({ name: '  Asha P. Patel  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id: session.res.body.user.id,
        name: 'Asha P. Patel',
        email: 'asha@example.com',
        role: 'user',
        createdAt: expect.any(String),
      },
    });
  });

  it('keeps the new name for later sessions', async () => {
    await updateMe({ name: 'Asha Mehta' }).expect(200);

    const { res } = await loginUser(app, { email: 'asha@example.com', password: PASSWORD });

    expect(res.body.user.name).toBe('Asha Mehta');
  });

  it('never changes the email or role, even if they are sent', async () => {
    const res = await updateMe({ name: 'Asha', email: 'other@example.com', role: 'admin' });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'asha@example.com', role: 'user' });
  });

  it.each([
    [{}, 'Name is required'],
    [{ name: '   ' }, 'Name is required'],
    [{ name: 42 }, 'Name is required'],
    [{ name: 'a'.repeat(101) }, 'Name must be at most 100 characters'],
  ])('rejects %j with 400', async (body, message) => {
    const res = await updateMe(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual({ name: message });
  });

  it('requires a signed-in user', async () => {
    const res = await updateMe({ name: 'Asha' }, null);

    expect(res.status).toBe(401);
  });
});

describe('PUT /api/users/me/password', () => {
  it('changes the password: the new one signs in, the old one no longer does', async () => {
    const res = await changePassword({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    expect(res.status).toBe(200);
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.com', password: PASSWORD })
      .expect(401);
    await loginUser(app, { email: 'asha@example.com', password: NEW_PASSWORD });
  });

  it('keeps the caller signed in with a new access token and refresh cookie', async () => {
    const res = await changePassword({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    expect(res.body).toEqual({
      accessToken: expect.any(String),
      user: expect.objectContaining({ email: 'asha@example.com' }),
    });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    const payload = jwt.verify(res.body.accessToken, config.auth.jwtSecret);
    expect(payload.sub).toBe(String(session.res.body.user.id));

    const newRefreshToken = getRefreshToken(res);
    expect(newRefreshToken).toBeDefined();
    expect((await refresh(newRefreshToken)).status).toBe(200);
  });

  it('signs out every other session, including the one that made the change', async () => {
    const otherDevice = await loginUser(app, { email: 'asha@example.com', password: PASSWORD });

    await changePassword({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }).expect(200);

    expect((await refresh(otherDevice.refreshToken)).status).toBe(401);
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  it('rejects a wrong current password with 400 on that field and changes nothing', async () => {
    const res = await changePassword({ currentPassword: 'not-my-password', newPassword: NEW_PASSWORD });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual({ currentPassword: 'Current password is incorrect' });
    await loginUser(app, { email: 'asha@example.com', password: PASSWORD });
    expect((await refresh(session.refreshToken)).status).toBe(200);
  });

  it.each([
    [{}, { currentPassword: 'Current password is required', newPassword: 'New password is required' }],
    [{ currentPassword: PASSWORD, newPassword: 'short' }, { newPassword: 'New password must be at least 8 characters' }],
    [
      { currentPassword: PASSWORD, newPassword: 'a'.repeat(73) },
      { newPassword: 'New password must be at most 72 characters' },
    ],
    [
      { currentPassword: PASSWORD, newPassword: PASSWORD },
      { newPassword: 'New password must be different from your current password' },
    ],
  ])('rejects %j with 400 and field details', async (body, details) => {
    const res = await changePassword(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(details);
  });

  it('requires a signed-in user', async () => {
    const res = await changePassword({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, null);

    expect(res.status).toBe(401);
  });
});
