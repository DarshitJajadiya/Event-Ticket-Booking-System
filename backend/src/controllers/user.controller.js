/**
 * HTTP layer for the signed-in user's own account.
 */
const userService = require('../services/user.service');
const { setRefreshCookie } = require('../utils/refreshCookie');

async function updateMe(req, res) {
  const user = await userService.updateProfile(req.user.id, req.body);
  res.json({ user });
}

/** Responds like login: a new access token in the body, a new refresh token in the cookie. */
async function changePassword(req, res) {
  const { accessToken, refreshToken, user } = await userService.changePassword(req.user.id, req.body);
  setRefreshCookie(res, refreshToken);
  res.json({ accessToken, user });
}

module.exports = { updateMe, changePassword };
