/**
 * Input validation for events. Each validator returns cleaned values or
 * throws a ValidationError listing every invalid field at once.
 */
const { EVENT_CATEGORIES } = require('../constants/events');
const { parseIsoDate } = require('../utils/dates');
const { ValidationError } = require('../utils/errors');
const { parseId } = require('./common');

const EVENT_CODE_PATTERN = /^[A-Z0-9_-]{2,32}$/;
const TEXT_MAX_LENGTH = 150;
const MAX_TICKET_PRICE = 99999999.99; // fits NUMERIC(10, 2)
const MAX_SEATS = 1000000;
const PRICE_QUERY_PATTERN = /^\d+(\.\d{1,2})?$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const CATEGORY_MESSAGE = `Category must be one of: ${EVENT_CATEGORIES.join(', ')}`;
const ENDS_BEFORE_START_MESSAGE = 'End must be after the start';

/** True if the number has at most two decimal places (tolerates float noise). */
function hasAtMostTwoDecimals(value) {
  const cents = value * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-6;
}

function validateText(value, label) {
  if (typeof value !== 'string' || !value.trim()) return { error: `${label} is required` };
  const text = value.trim();
  if (text.length > TEXT_MAX_LENGTH) return { error: `${label} must be at most ${TEXT_MAX_LENGTH} characters` };
  return { value: text };
}

/**
 * One checker per field. Each returns { value } with the cleaned value, or
 * { error } with a message.
 */
const FIELD_CHECKS = {
  eventCode(value) {
    const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
    if (!code) return { error: 'Event code is required' };
    if (!EVENT_CODE_PATTERN.test(code)) {
      return { error: 'Event code must be 2-32 characters: letters, digits, "-" or "_"' };
    }
    return { value: code };
  },
  name: (value) => validateText(value, 'Name'),
  venue: (value) => validateText(value, 'Venue'),
  category(value) {
    if (value === undefined) return { error: 'Category is required' };
    return EVENT_CATEGORIES.includes(value) ? { value } : { error: CATEGORY_MESSAGE };
  },
  startsAt(value) {
    if (value === undefined) return { error: 'Start date and time is required' };
    const parsed = parseIsoDate(value);
    if (!parsed || parsed.dateOnly) {
      return { error: 'Start must be an ISO 8601 date-time with a timezone, e.g. 2027-03-01T18:30:00Z' };
    }
    if (parsed.date.getTime() <= Date.now()) return { error: 'Start must be in the future' };
    return { value: parsed.date };
  },
  endsAt(value) {
    if (value === undefined) return { error: 'End date and time is required' };
    const parsed = parseIsoDate(value);
    if (!parsed || parsed.dateOnly) {
      return { error: 'End must be an ISO 8601 date-time with a timezone, e.g. 2027-03-01T21:30:00Z' };
    }
    return { value: parsed.date };
  },
  ticketPrice(value) {
    if (value === undefined) return { error: 'Ticket price is required' };
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_TICKET_PRICE) {
      return { error: `Ticket price must be a number from 0 to ${MAX_TICKET_PRICE}` };
    }
    if (!hasAtMostTwoDecimals(value)) return { error: 'Ticket price can have at most 2 decimal places' };
    return { value };
  },
  seatsAvailable(value) {
    if (value === undefined) return { error: 'Seats available is required' };
    if (!Number.isInteger(value) || value < 0 || value > MAX_SEATS) {
      return { error: `Seats available must be a whole number from 0 to ${MAX_SEATS}` };
    }
    return { value };
  },
};

const EVENT_FIELDS = Object.keys(FIELD_CHECKS);

/**
 * Checks the given fields. With `partial`, absent fields are skipped
 * (updates); otherwise every field is required (creation).
 */
function checkFields(body, { partial }) {
  const errors = {};
  const values = {};

  EVENT_FIELDS.forEach((field) => {
    if (partial && body[field] === undefined) return;
    const result = FIELD_CHECKS[field](body[field]);
    if (result.error) errors[field] = result.error;
    else values[field] = result.value;
  });

  // When only one of the two is sent (an update), the database check compares
  // it with the stored value instead (see event.service.js).
  if (values.startsAt && values.endsAt && values.endsAt <= values.startsAt) {
    errors.endsAt = ENDS_BEFORE_START_MESSAGE;
  }

  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return values;
}

/** Validates a new event; every field is required. */
function validateCreateEvent(body = {}) {
  return checkFields(body, { partial: false });
}

/** Validates an update; only the fields sent are checked, and at least one is needed. */
function validateUpdateEvent(body = {}) {
  const values = checkFields(body, { partial: true });
  if (Object.keys(values).length === 0) {
    throw new ValidationError(undefined, `Provide at least one field to update: ${EVENT_FIELDS.join(', ')}`);
  }
  return values;
}

const SEARCH_TEXT_MAX_LENGTH = 100;

/**
 * Validates search query parameters. `q` searches the name and the venue at once.
 * @returns {{ q?, name?, venue?, category?, from?: Date, before?: Date, minPrice?, maxPrice? }}
 *   `before` is an exclusive upper bound: a date-only `to` covers that whole day.
 */
function validateSearchQuery(query = {}) {
  const errors = {};
  const filters = {};
  const text = (value) => (typeof value === 'string' ? value.trim() : '');

  const q = text(query.q);
  if (q.length > SEARCH_TEXT_MAX_LENGTH) errors.q = `Search must be at most ${SEARCH_TEXT_MAX_LENGTH} characters`;
  else if (q) filters.q = q;
  if (text(query.name)) filters.name = text(query.name);
  if (text(query.venue)) filters.venue = text(query.venue);

  if (query.category !== undefined) {
    if (EVENT_CATEGORIES.includes(query.category)) filters.category = query.category;
    else errors.category = CATEGORY_MESSAGE;
  }

  if (query.from !== undefined) {
    const parsed = parseIsoDate(query.from);
    if (parsed) filters.from = parsed.date;
    else errors.from = 'From must be a date (YYYY-MM-DD) or ISO 8601 date-time';
  }
  if (query.to !== undefined) {
    const parsed = parseIsoDate(query.to);
    if (!parsed) errors.to = 'To must be a date (YYYY-MM-DD) or ISO 8601 date-time';
    else filters.before = new Date(parsed.date.getTime() + (parsed.dateOnly ? DAY_MS : 1));
  }
  if (filters.from && filters.before && filters.from >= filters.before) {
    errors.to = 'To must not be before from';
  }

  ['minPrice', 'maxPrice'].forEach((field) => {
    if (query[field] === undefined) return;
    if (typeof query[field] === 'string' && PRICE_QUERY_PATTERN.test(query[field])) {
      filters[field] = Number(query[field]);
    } else {
      errors[field] = 'Must be a non-negative number with at most 2 decimals';
    }
  });
  if (filters.minPrice !== undefined && filters.maxPrice !== undefined && filters.minPrice > filters.maxPrice) {
    errors.maxPrice = 'Max price must not be below min price';
  }

  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return filters;
}

const EVENT_PERIODS = ['upcoming', 'past'];

/**
 * Reads ?when= for the admin events list: 'upcoming' (the default) or 'past'.
 * @throws {ValidationError}
 */
function validateEventPeriod(query = {}) {
  if (query.when === undefined) return 'upcoming';
  if (EVENT_PERIODS.includes(query.when)) return query.when;
  throw new ValidationError({ when: 'When must be upcoming or past' });
}

/** Parses an event :id route parameter. @throws {NotFoundError} */
function parseEventId(value) {
  return parseId(value, 'Event not found');
}

module.exports = {
  ENDS_BEFORE_START_MESSAGE,
  validateCreateEvent,
  validateUpdateEvent,
  validateSearchQuery,
  validateEventPeriod,
  parseEventId,
};
