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

const BOOKING_STATUSES = ['confirmed', 'cancelled'];
const SEARCH_MAX_LENGTH = 100;

/**
 * Reads the admin bookings list filters: ?status=confirmed|cancelled and
 * ?search= (trimmed; blank means no search).
 * @returns {{ status?: string, search?: string }}
 * @throws {ValidationError}
 */
function validateBookingFilters(query = {}) {
  const filters = {};
  const errors = {};

  if (query.status !== undefined) {
    if (BOOKING_STATUSES.includes(query.status)) filters.status = query.status;
    else errors.status = 'Status must be confirmed or cancelled';
  }
  if (query.search !== undefined) {
    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search.length > SEARCH_MAX_LENGTH) errors.search = `Search must be at most ${SEARCH_MAX_LENGTH} characters`;
    else if (search) filters.search = search;
  }

  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return filters;
}

module.exports = { validateTicketCount, validateSeatsToAdd, parseBookingId, validateBookingFilters };
