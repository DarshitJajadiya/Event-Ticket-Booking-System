/**
 * The signed-in user's own account: updating their profile and password.
 */
const { withTransaction } = require('../db/transaction');
const userRepository = require('../repositories/user.repository');
const refreshTokenRepository = require('../repositories/refreshToken.repository');
const { validateProfileUpdate, validatePasswordChange } = require('../validators/auth.validator');
const sessionService = require('./session.service');
const { hashPassword, verifyPassword } = require('../utils/password');
const { NotFoundError, ValidationError } = require('../utils/errors');

const USER_NOT_FOUND_MESSAGE = 'User not found';

/**
 * Changes the user's display name. The email cannot be changed.
 * @returns the updated user
 * @throws {ValidationError} when the name is invalid
 * @throws {NotFoundError} when the account no longer exists
 */
async function updateProfile(userId, input) {
  const { name } = validateProfileUpdate(input);
  const user = await userRepository.updateName(userId, name);
  if (!user) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);
  return user;
}

/**
 * Changes the password after checking the current one. Every existing session
 * is ended (so a stolen session cannot outlive the change) and a fresh one is
 * started for the caller, who therefore stays signed in.
 *
 * A wrong current password is a 400 on that field, not a 401: the caller is
 * authenticated, they only mistyped a form field.
 * @returns {{ accessToken: string, refreshToken: string, user: object }}
 * @throws {ValidationError} invalid input or wrong current password
 * @throws {NotFoundError} when the account no longer exists
 */
async function changePassword(userId, input) {
  const { currentPassword, newPassword } = validatePasswordChange(input);

  const found = await userRepository.findByIdWithPasswordHash(userId);
  if (!found) throw new NotFoundError(USER_NOT_FOUND_MESSAGE);

  if (!(await verifyPassword(currentPassword, found.passwordHash))) {
    throw new ValidationError({ currentPassword: 'Current password is incorrect' });
  }

  const passwordHash = await hashPassword(newPassword);
  await withTransaction(async (client) => {
    await userRepository.updatePasswordHash(userId, passwordHash, client);
    await refreshTokenRepository.revokeAllForUser(userId, client);
  });

  const { passwordHash: _oldHash, ...user } = found;
  return { ...(await sessionService.createSession(user)), user };
}

module.exports = { updateProfile, changePassword };
