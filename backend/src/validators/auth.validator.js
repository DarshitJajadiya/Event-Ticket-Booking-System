/**
 * Input validation for auth requests. Validators return cleaned values or
 * throw a ValidationError listing every invalid field, so the client can
 * show all problems at once.
 */
const { ValidationError } = require('../utils/errors');

const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 255;
const PASSWORD_MIN_LENGTH = 8;
// bcrypt only uses the first 72 bytes of a password; longer ones would be silently truncated.
const PASSWORD_MAX_LENGTH = 72;
// Pragmatic check: something@something.tld, no spaces.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** @returns an error message for a display name, or undefined when it is valid */
function nameError(name) {
  if (!name) return 'Name is required';
  if (name.length > NAME_MAX_LENGTH) return `Name must be at most ${NAME_MAX_LENGTH} characters`;
  return undefined;
}

/**
 * @param label how the field is named in messages, e.g. "Password" or "New password"
 * @returns an error message for a password being set, or undefined when it is valid
 */
function newPasswordError(password, label = 'Password') {
  if (typeof password !== 'string' || password.length === 0) return `${label} is required`;
  if (password.length < PASSWORD_MIN_LENGTH) return `${label} must be at least ${PASSWORD_MIN_LENGTH} characters`;
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_LENGTH) return `${label} must be at most ${PASSWORD_MAX_LENGTH} characters`;
  return undefined;
}

/** Trims a string field; anything that is not a string becomes ''. */
function trimmed(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Throws a ValidationError when any field has a message. */
function throwIfInvalid(errors) {
  const invalid = Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
  if (Object.keys(invalid).length > 0) throw new ValidationError(invalid);
}

/**
 * Validates a registration payload.
 * @returns {{ name: string, email: string, password: string }} trimmed name, normalised email
 * @throws {ValidationError}
 */
function validateRegistration(body = {}) {
  const name = trimmed(body.name);
  const email = trimmed(body.email).toLowerCase();
  const { password } = body;

  let emailError;
  if (!email) emailError = 'Email is required';
  else if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) emailError = 'Email must be a valid email address';

  throwIfInvalid({ name: nameError(name), email: emailError, password: newPasswordError(password) });

  return { name, email, password };
}

/**
 * Validates a login payload. Only checks presence and type: format rules are
 * not applied, so a login attempt never reveals the registration rules.
 * @returns {{ email: string, password: string }} normalised email
 * @throws {ValidationError}
 */
function validateLogin(body = {}) {
  const email = trimmed(body.email).toLowerCase();
  const { password } = body;

  throwIfInvalid({
    email: email ? undefined : 'Email is required',
    password: typeof password === 'string' && password.length > 0 ? undefined : 'Password is required',
  });

  return { email, password };
}

/**
 * Validates a profile update. Only the name can change: the email is the
 * sign-in identity, so any other field in the body is ignored.
 * @returns {{ name: string }} trimmed name
 * @throws {ValidationError}
 */
function validateProfileUpdate(body = {}) {
  const name = trimmed(body.name);
  throwIfInvalid({ name: nameError(name) });
  return { name };
}

/**
 * Validates a password change. The new password follows the registration
 * rules and must differ from the current one.
 * @returns {{ currentPassword: string, newPassword: string }}
 * @throws {ValidationError}
 */
function validatePasswordChange(body = {}) {
  const { currentPassword, newPassword } = body;
  const hasCurrent = typeof currentPassword === 'string' && currentPassword.length > 0;

  let newError = newPasswordError(newPassword, 'New password');
  if (!newError && hasCurrent && newPassword === currentPassword) {
    newError = 'New password must be different from your current password';
  }

  throwIfInvalid({
    currentPassword: hasCurrent ? undefined : 'Current password is required',
    newPassword: newError,
  });

  return { currentPassword, newPassword };
}

module.exports = { validateRegistration, validateLogin, validateProfileUpdate, validatePasswordChange };
