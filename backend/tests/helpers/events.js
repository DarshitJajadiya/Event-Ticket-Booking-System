/**
 * Helpers for building event payloads and inserting event rows directly
 * (e.g. past events, which the API refuses to create).
 */
const { db } = require('./db');

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DURATION_MS = 3 * 60 * 60 * 1000;

/** ISO timestamp `days` from now (negative for the past). */
function daysFromNow(days) {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

let codeCounter = 0;

/** Three hours after `startsAt`, or undefined if it is not a usable date. */
function threeHoursAfter(startsAt) {
  const start = new Date(startsAt);
  return Number.isNaN(start.getTime()) ? undefined : new Date(start.getTime() + DEFAULT_DURATION_MS).toISOString();
}

/**
 * A valid POST /api/events body, with a unique event code. Unless `endsAt` is
 * given, the event ends three hours after it starts.
 */
function eventPayload(overrides = {}) {
  codeCounter += 1;
  const startsAt = 'startsAt' in overrides ? overrides.startsAt : daysFromNow(10);
  return {
    eventCode: `EVT-${codeCounter}`,
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'concert',
    startsAt,
    endsAt: threeHoursAfter(startsAt),
    ticketPrice: 499.5,
    seatsAvailable: 100,
    ...overrides,
  };
}

/** Inserts an event row straight into the database and returns its id. */
async function insertEvent(overrides = {}) {
  const event = eventPayload(overrides);
  const { rows } = await db.query(
    `INSERT INTO events (event_code, name, venue, category, starts_at, ends_at, ticket_price, seats_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      event.eventCode,
      event.name,
      event.venue,
      event.category,
      event.startsAt,
      event.endsAt,
      event.ticketPrice,
      event.seatsAvailable,
    ],
  );
  return rows[0].id;
}

module.exports = { DAY_MS, daysFromNow, eventPayload, insertEvent };
