/**
 * Checks for the simulated UPI payment, matching the API's rules so mistakes
 * show before a request is sent. The server checks again.
 */

// name@handle: letters, digits, dots, hyphens or underscores, then the bank's
// handle in letters only, e.g. asha.patel@okaxis.
const UPI_ID_PATTERN = /^[a-z0-9._-]{2,}@[a-z]{2,64}$/;
const UPI_ID_MAX_LENGTH = 255;
// A UPI UTR is 12 digits; apps also show alphanumeric transaction IDs.
const UTR_PATTERN = /^[A-Z0-9]{8,35}$/;

export const normaliseUpiId = (value) => value.trim().toLowerCase();
export const normaliseUtr = (value) => value.trim().toUpperCase();

/** @returns {string} an error message, or '' when valid */
export function validateUpiId(value) {
  const upiId = normaliseUpiId(value);
  if (upiId.length > UPI_ID_MAX_LENGTH || !UPI_ID_PATTERN.test(upiId)) return 'Enter a valid UPI ID, like name@bank';
  return '';
}

/** @returns {string} an error message, or '' when valid */
export function validateUtr(value) {
  if (!UTR_PATTERN.test(normaliseUtr(value))) return 'Enter the UTR or transaction ID: 8 to 35 letters or digits';
  return '';
}

/** Time left as m:ss, rounded up to the second, e.g. "9:05". Never negative. */
export function formatCountdown(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
