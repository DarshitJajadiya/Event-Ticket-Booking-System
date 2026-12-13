/**
 * Client-side checks that mirror backend/src/validators/auth.validator.js, so users
 * see problems before a round trip. The server still validates everything.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
const NAME_MAX_LENGTH = 100;

function nameError(name) {
  if (!name.trim()) return 'Name is required';
  if (name.trim().length > NAME_MAX_LENGTH) return `Name must be at most ${NAME_MAX_LENGTH} characters`;
  return undefined;
}

function newPasswordError(password, label = 'Password') {
  if (!password) return `${label} is required`;
  if (password.length < PASSWORD_MIN_LENGTH) return `${label} must be at least ${PASSWORD_MIN_LENGTH} characters`;
  return undefined;
}

/** Keeps only the fields that have a message. */
function collect(errors) {
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

/** @returns {Record<string, string>} field -> message; empty when valid */
export function validateLogin({ email, password }) {
  return collect({
    email: email.trim() ? undefined : 'Email is required',
    password: password ? undefined : 'Password is required',
  });
}

/** @returns {Record<string, string>} field -> message; empty when valid */
export function validateRegistration({ name, email, password }) {
  let emailError;
  if (!email.trim()) emailError = 'Email is required';
  else if (!EMAIL_PATTERN.test(email.trim())) emailError = 'Email must be a valid email address';

  return collect({ name: nameError(name), email: emailError, password: newPasswordError(password) });
}

/** @returns {Record<string, string>} field -> message; empty when valid */
export function validateProfile({ name }) {
  return collect({ name: nameError(name) });
}

/** @returns {Record<string, string>} field -> message; empty when valid */
export function validatePasswordChange({ currentPassword, newPassword }) {
  let newError = newPasswordError(newPassword, 'New password');
  if (!newError && currentPassword && newPassword === currentPassword) {
    newError = 'New password must be different from your current password';
  }
  return collect({
    currentPassword: currentPassword ? undefined : 'Current password is required',
    newPassword: newError,
  });
}
