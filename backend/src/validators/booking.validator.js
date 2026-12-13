/**
 * Input validation for bookings and seat changes. Checks that depend on the
 * current seats or start time happen in the booking service, inside the
 * transaction that locks the event.
 */
const { ValidationError } = require('../utils/errors');
const { parseId } = require('./common');

const MAX_SEATS_PER_REQUEST = 1000000;

/** Validates { tickets }: a whole number of at least 1. @returns {number} */
function validateTicketCount(body = {}) {
  const { tickets } = body;
  if (!Number.isInteger(tickets) || tickets < 1) {
    throw new ValidationError({ tickets: 'Tickets must be a whole number of at least 1' });
  }
  return tickets;
}

// A UPI ID (VPA) is name@handle: the name has letters, digits, dots, hyphens
// or underscores, and the bank's handle is letters only, e.g. asha.patel@okaxis.
const UPI_ID_PATTERN = /^[a-z0-9._-]{2,}@[a-z]{2,64}$/;
const UPI_ID_MAX_LENGTH = 255;

/** Validates { upiId }: trimmed and lower-cased. @returns {string} */
function validateUpiId(body = {}) {
  const upiId = typeof body.upiId === 'string' ? body.upiId.trim().toLowerCase() : '';
  if (upiId.length > UPI_ID_MAX_LENGTH || !UPI_ID_PATTERN.test(upiId)) {
    throw new ValidationError({ upiId: 'Enter a valid UPI ID, like name@bank' });
  }
  return upiId;
}

// A UPI UTR is 12 digits; apps also show alphanumeric transaction IDs, so
// both are accepted.
const UTR_PATTERN = /^[A-Z0-9]{8,35}$/;

/** Validates { utr }: the payment's UTR or transaction ID, trimmed and upper-cased. @returns {string} */
function validateUtr(body = {}) {
  const utr = typeof body.utr === 'string' ? body.utr.trim().toUpperCase() : '';
  if (!UTR_PATTERN.test(utr)) {
    throw new ValidationError({ utr: 'Enter the UTR or transaction ID: 8 to 35 letters or digits' });
  }
  return utr;
}

/** Validates { seats } for adding seats to an event. @returns {number} */
function validateSeatsToAdd(body = {}) {
  const { seats } = body;
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS_PER_REQUEST) {
    throw new ValidationError({ seats: `Seats must be a whole number from 1 to ${MAX_SEATS_PER_REQUEST}` });
  }
  return seats;
}

/** Parses a booking :id route parameter. @throws {NotFoundError} */
function parseBookingId(value) {
  return parseId(value, 'Booking not found');
}

const BOOKING_STATUSES = ['pending_payment', 'confirmed', 'cancelled', 'expired'];
const SEARCH_MAX_LENGTH = 100;

/**
 * Reads the admin bookings list filters: ?status= (one of BOOKING_STATUSES) and
 * ?search= (trimmed; blank means no search).
 * @returns {{ status?: string, search?: string }}
 * @throws {ValidationError}
 */
function validateBookingFilters(query = {}) {
  const filters = {};
  const errors = {};

  if (query.status !== undefined) {
    if (BOOKING_STATUSES.includes(query.status)) filters.status = query.status;
    else errors.status = `Status must be one of: ${BOOKING_STATUSES.join(', ')}`;
  }
  if (query.search !== undefined) {
    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search.length > SEARCH_MAX_LENGTH) errors.search = `Search must be at most ${SEARCH_MAX_LENGTH} characters`;
    else if (search) filters.search = search;
  }

  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return filters;
}

module.exports = {
  validateTicketCount,
  validateUpiId,
  validateUtr,
  validateSeatsToAdd,
  parseBookingId,
  validateBookingFilters,
};
