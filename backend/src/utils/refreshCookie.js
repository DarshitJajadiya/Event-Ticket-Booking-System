/**
 * The httpOnly cookie that carries the refresh token. Shared by every
 * controller that starts or ends a session.
 */
const config = require('../config/env');

const { name: REFRESH_COOKIE, path, sameSite, secure } = config.auth.refreshCookie;
const refreshCookieOptions = { httpOnly: true, path, sameSite, secure };

function setRefreshCookie(res, refreshToken) {
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...refreshCookieOptions,
    maxAge: config.auth.refreshTokenTtlMs,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
}

module.exports = { REFRESH_COOKIE, setRefreshCookie, clearRefreshCookie };
