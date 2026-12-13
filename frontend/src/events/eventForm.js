/**
 * The admin event form: validation that mirrors backend/src/validators/event.validator.js
 * (same messages), and conversion between API events and form values (all strings).
 */
import { EVENT_CATEGORIES } from './format';

const EVENT_CODE_PATTERN = /^[A-Z0-9_-]{2,32}$/;
const TEXT_MAX_LENGTH = 150;
const MAX_TICKET_PRICE = 99999999.99;
const MAX_SEATS = 1000000;

export const EMPTY_EVENT_FORM = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  endsAt: '',
  ticketPrice: '',
  seatsAvailable: '',
};

const pad = (n) => String(n).padStart(2, '0');

/** ISO instant -> "YYYY-MM-DDTHH:mm" in the browser's time zone, for <input type="datetime-local">. */
export function toDateTimeLocal(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** An API event as form values. */
export function toEventForm(event) {
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toDateTimeLocal(event.startsAt),
    endsAt: toDateTimeLocal(event.endsAt),
    ticketPrice: String(event.ticketPrice),
    seatsAvailable: String(event.seatsAvailable),
  };
}

function hasAtMostTwoDecimals(value) {
  const cents = value * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-6;
}

function checkText(value, label) {
  const text = value.trim();
  if (!text) return `${label} is required`;
  if (text.length > TEXT_MAX_LENGTH) return `${label} must be at most ${TEXT_MAX_LENGTH} characters`;
  return '';
}

const CHECKS = {
  eventCode(value) {
    const code = value.trim().toUpperCase();
    if (!code) return 'Event code is required';
    if (!EVENT_CODE_PATTERN.test(code)) return 'Event code must be 2-32 characters: letters, digits, "-" or "_"';
    return '';
  },
  name: (value) => checkText(value, 'Name'),
  venue: (value) => checkText(value, 'Venue'),
  category(value) {
    if (!value) return 'Category is required';
    return EVENT_CATEGORIES.includes(value) ? '' : `Category must be one of: ${EVENT_CATEGORIES.join(', ')}`;
  },
  startsAt(value, now) {
    if (!value) return 'Start date and time is required';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Start must be a valid date and time';
    return date <= now ? 'Start must be in the future' : '';
  },
  endsAt(value, now, form) {
    if (!value) return 'End date and time is required';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'End must be a valid date and time';
    const start = new Date(form.startsAt);
    return !Number.isNaN(start.getTime()) && date <= start ? 'End must be after the start' : '';
  },
  ticketPrice(value) {
    if (value.trim() === '') return 'Ticket price is required';
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0 || price > MAX_TICKET_PRICE) {
      return `Ticket price must be a number from 0 to ${MAX_TICKET_PRICE}`;
    }
    return hasAtMostTwoDecimals(price) ? '' : 'Ticket price can have at most 2 decimal places';
  },
  seatsAvailable(value) {
    if (value.trim() === '') return 'Seats available is required';
    const seats = Number(value);
    if (!Number.isInteger(seats) || seats < 0 || seats > MAX_SEATS) {
      return `Seats available must be a whole number from 0 to ${MAX_SEATS}`;
    }
    return '';
  },
};

/** @returns {Record<string, string>} field -> message; empty when valid */
export function validateEventForm(form, now = new Date()) {
  const errors = {};
  Object.entries(CHECKS).forEach(([field, check]) => {
    const message = check(form[field] ?? '', now, form);
    if (message) errors[field] = message;
  });
  return errors;
}

/** Valid form values -> the request body the API expects. */
export function toEventPayload(form) {
  return {
    eventCode: form.eventCode.trim().toUpperCase(),
    name: form.name.trim(),
    venue: form.venue.trim(),
    category: form.category,
    startsAt: new Date(form.startsAt).toISOString(),
    endsAt: new Date(form.endsAt).toISOString(),
    ticketPrice: Number(form.ticketPrice),
    seatsAvailable: Number(form.seatsAvailable),
  };
}

const DATE_FIELDS = ['startsAt', 'endsAt'];

/** The fields of `payload` that differ from `original` (start and end times compared as instants). */
export function changedFields(original, payload) {
  return Object.fromEntries(
    Object.entries(payload).filter(([field, value]) =>
      DATE_FIELDS.includes(field)
        ? new Date(value).getTime() !== new Date(original[field]).getTime()
        : value !== original[field],
    ),
  );
}
