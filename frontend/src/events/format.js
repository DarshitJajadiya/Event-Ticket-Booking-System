/**
 * Display helpers for events. Prices are shown in Indian rupees; the API stores
 * plain numbers, so changing the currency only touches PRICE_FORMAT.
 */
const PRICE_FORMAT = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const DATE_FORMAT = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const DAY_FORMAT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const COUNT_FORMAT = new Intl.NumberFormat('en-IN');

export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'comedy', 'workshop', 'other'];

/** A sum of money, e.g. "₹1,498.50", including "₹0.00". */
export function formatMoney(amount) {
  return PRICE_FORMAT.format(amount);
}

/** A whole number with Indian digit grouping, e.g. "1,23,456". */
export function formatCount(count) {
  return COUNT_FORMAT.format(count);
}

/** A ticket price, where 0 means the event is free. */
export function formatPrice(amount) {
  return amount === 0 ? 'Free' : formatMoney(amount);
}

export function formatEventDate(iso) {
  return DATE_FORMAT.format(new Date(iso));
}

/**
 * When an event runs, e.g. "Sat, 1 Mar 2031, 6:30 – 9:30 pm" on one day, or with
 * both dates when it runs past midnight. Repeated parts are left out by the browser.
 */
export function formatEventSchedule(startsAt, endsAt) {
  if (!endsAt) return formatEventDate(startsAt);
  return DATE_FORMAT.formatRange(new Date(startsAt), new Date(endsAt));
}

/** A calendar day, e.g. "10 Dec 2026", for when a booking was made or cancelled. */
export function formatDay(iso) {
  return DAY_FORMAT.format(new Date(iso));
}

export function formatCategory(category) {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function formatSeatsLeft(seats) {
  if (seats === 0) return 'Sold out';
  return `${seats} ${seats === 1 ? 'seat' : 'seats'} left`;
}

export function formatTickets(count) {
  return `${count} ${count === 1 ? 'ticket' : 'tickets'}`;
}

export function hasStarted(event, now = new Date()) {
  return new Date(event.startsAt) <= now;
}

/** Price x tickets, rounded to paise so floating point never shows (e.g. 0.1 * 3). */
export function totalPrice(ticketPrice, tickets) {
  return Math.round(ticketPrice * tickets * 100) / 100;
}
