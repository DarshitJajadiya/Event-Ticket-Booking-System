/**
 * HTTP layer for auth: reads the request, calls the services, shapes the response.
 * Errors propagate to the central error handler (Express 5 forwards async errors).
 *
 * The access token goes in the JSON body; the refresh token only ever travels
 * in an httpOnly cookie, so page scripts (and XSS) cannot read it.
 */
const authService = require('../services/auth.service');
const sessionService = require('../services/session.service');
const { REFRESH_COOKIE, setRefreshCookie, clearRefreshCookie } = require('../utils/refreshCookie');

async function register(req, res) {
  const user = await authService.register(req.body);
  res.status(201).json({ user });
}

async function login(req, res) {
  const { accessToken, refreshToken, user } = await authService.login(req.body);
  setRefreshCookie(res, refreshToken);
  res.status(200).json({ accessToken, user });
}

async function refresh(req, res) {
  try {
    const { accessToken, refreshToken, user } = await sessionService.refreshSession(
      req.cookies[REFRESH_COOKIE],
    );
    setRefreshCookie(res, refreshToken);
    res.status(200).json({ accessToken, user });
  } catch (error) {
    // A rejected refresh token is useless to the browser, so drop it.
    clearRefreshCookie(res);
    throw error;
  }
}

async function logout(req, res) {
  await sessionService.endSession(req.cookies[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.status(204).end();
}

module.exports = { register, login, refresh, logout };
