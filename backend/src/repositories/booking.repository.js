/**
 * Data access for the bookings table. Functions that take `client` must run
 * inside a transaction (see db/transaction.js).
 */
const db = require('../db');
const { escapeLike } = require('../utils/sql');

const BOOKING_COLUMNS = `b.id, b.tickets, b.total_price, b.status, b.booked_at, b.cancelled_at,
  b.expires_at, b.paid_at, b.payer_upi_id, b.utr, b.ticket_code`;

const BOOKING_WITH_EVENT = `
  SELECT ${BOOKING_COLUMNS},
         e.id AS event_id, e.event_code, e.name, e.venue, e.category, e.starts_at, e.ends_at
  FROM bookings b
  JOIN events e ON e.id = b.event_id`;

const toIso = (date) => (date ? date.toISOString() : null);

/** The booking's own fields, shared by the user's and the admin's views. */
function bookingFields(row) {
  return {
    id: row.id,
    tickets: row.tickets,
    totalPrice: Number(row.total_price),
    status: row.status,
    bookedAt: row.booked_at.toISOString(),
    cancelledAt: toIso(row.cancelled_at),
  };
}

/** Maps a joined booking + event row to the API shape. */
function toBooking(row) {
  if (!row) return null;
  const now = new Date();
  return {
    ...bookingFields(row),
    expiresAt: toIso(row.expires_at),
    paidAt: toIso(row.paid_at),
    payerUpiId: row.payer_upi_id,
    utr: row.utr,
    ticketCode: row.ticket_code,
    // The same rules the cancel and pay endpoints enforce, so the UI can show
    // or hide "Cancel" and "Pay".
    canCancel: ['pending_payment', 'confirmed'].includes(row.status) && row.starts_at > now,
    canPay: row.status === 'pending_payment' && row.expires_at > now,
    event: {
      id: row.event_id,
      eventCode: row.event_code,
      name: row.name,
      venue: row.venue,
      category: row.category,
      startsAt: row.starts_at.toISOString(),
      endsAt: row.ends_at.toISOString(),
    },
  };
}

/**
 * Inserts a booking awaiting payment, holding its seats for `holdMinutes` or
 * until the event starts, whichever is sooner. The total is computed in SQL
 * from the event's current ticket price, in exact NUMERIC arithmetic, so it
 * reflects the price at the moment of booking. Returns the new booking id.
 */
async function createHold({ userId, eventId, tickets, payerUpiId, holdMinutes }, client) {
  const { rows } = await client.query(
    `INSERT INTO bookings (user_id, event_id, tickets, total_price, status, payer_upi_id, expires_at)
     SELECT $1, id, $3::int, ticket_price * $3::int, 'pending_payment', $4,
            LEAST(NOW() + make_interval(mins => $5::int), starts_at)
     FROM events WHERE id = $2
     RETURNING id`,
    [userId, eventId, tickets, payerUpiId, holdMinutes],
  );
  return rows[0].id;
}

/**
 * Inserts a confirmed booking with its ticket code, for a free event, which
 * needs no payment. Returns the new booking id.
 */
async function createConfirmed({ userId, eventId, tickets, ticketCode }, client) {
  const { rows } = await client.query(
    `INSERT INTO bookings (user_id, event_id, tickets, total_price, status, ticket_code)
     VALUES ($1, $2, $3, 0, 'confirmed', $4)
     RETURNING id`,
    [userId, eventId, tickets, ticketCode],
  );
  return rows[0].id;
}

/** Whether the user holds seats for the event that are still awaiting payment. */
async function hasHold(userId, eventId, client) {
  const { rowCount } = await client.query(
    "SELECT 1 FROM bookings WHERE user_id = $1 AND event_id = $2 AND status = 'pending_payment'",
    [userId, eventId],
  );
  return rowCount > 0;
}

/** @param executor the pool, or a client inside a transaction */
async function findById(id, executor = db) {
  const { rows } = await executor.query(`${BOOKING_WITH_EVENT} WHERE b.id = $1`, [id]);
  return toBooking(rows[0]);
}

/** A user's bookings, newest first. */
async function findByUser(userId) {
  const { rows } = await db.query(`${BOOKING_WITH_EVENT} WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id DESC`, [
    userId,
  ]);
  return rows.map(toBooking);
}

/** Maps a booking row joined to its user (user_id, user_name, user_email) to the admin API shape. */
function toAttendeeBooking(row) {
  return {
    ...bookingFields(row),
    payerUpiId: row.payer_upi_id,
    utr: row.utr,
    paidAt: toIso(row.paid_at),
    ticketCode: row.ticket_code,
    user: { id: row.user_id, name: row.user_name, email: row.user_email },
  };
}

/**
 * Everyone's bookings for one event, newest first, each with the user who
 * made it. Only the user's id, name and email are read, never the password hash.
 */
async function findByEvent(eventId) {
  const { rows } = await db.query(
    `SELECT ${BOOKING_COLUMNS},
            u.id AS user_id, u.name AS user_name, u.email AS user_email
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     WHERE b.event_id = $1
     ORDER BY b.booked_at DESC, b.id DESC`,
    [eventId],
  );
  return rows.map(toAttendeeBooking);
}

/**
 * Every booking across all events, newest first, with its booker and event.
 * `search` matches the booker's name or email, the event's name or code, or
 * the ticket code, ignoring case.
 * @param {{ status?: 'confirmed' | 'cancelled', search?: string }} filters
 */
async function findAll({ status, search } = {}) {
  const conditions = [];
  const params = [];
  if (status) {
    params.push(status);
    conditions.push(`b.status = $${params.length}`);
  }
  if (search) {
    params.push(`%${escapeLike(search)}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(u.name ILIKE ${p} OR u.email ILIKE ${p} OR e.name ILIKE ${p} OR e.event_code ILIKE ${p} OR b.ticket_code ILIKE ${p})`,
    );
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await db.query(
    `SELECT ${BOOKING_COLUMNS},
            u.id AS user_id, u.name AS user_name, u.email AS user_email,
            e.id AS event_id, e.event_code, e.name AS event_name, e.starts_at
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN events e ON e.id = b.event_id
     ${where}
     ORDER BY b.booked_at DESC, b.id DESC`,
    params,
  );
  return rows.map((row) => ({
    ...toAttendeeBooking(row),
    event: { id: row.event_id, eventCode: row.event_code, name: row.event_name, startsAt: row.starts_at.toISOString() },
  }));
}

/** Tickets sold, bookings and revenue over every confirmed booking. Revenue is summed exactly in NUMERIC. */
async function salesTotals() {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(tickets), 0)::int AS tickets_sold,
            COUNT(*)::int AS confirmed_bookings,
            COALESCE(SUM(total_price), 0) AS revenue
     FROM bookings
     WHERE status = 'confirmed'`,
  );
  const row = rows[0];
  return { ticketsSold: row.tickets_sold, confirmedBookings: row.confirmed_bookings, revenue: Number(row.revenue) };
}

/** The id of the event a booking is for, or null if the booking does not exist. */
async function findEventId(id, executor = db) {
  const { rows } = await executor.query('SELECT event_id FROM bookings WHERE id = $1', [id]);
  return rows[0] ? rows[0].event_id : null;
}

/**
 * Locks the booking row until the transaction ends, so two cancellations or
 * payments of the same booking run one after another.
 * @returns {{ id, userId, eventId, tickets, status, expiresAt: Date|null, eventStartsAt: Date }} or null
 */
async function lockById(id, client) {
  const { rows } = await client.query(
    `SELECT b.id, b.user_id, b.event_id, b.tickets, b.status, b.expires_at, e.starts_at
     FROM bookings b JOIN events e ON e.id = b.event_id
     WHERE b.id = $1
     FOR UPDATE OF b`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    status: row.status,
    expiresAt: row.expires_at,
    eventStartsAt: row.starts_at,
  };
}

async function markCancelled(id, client) {
  await client.query("UPDATE bookings SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1", [id]);
}

/**
 * Confirms a booking with the UTR of its payment and issues its ticket code.
 * @throws a unique violation on bookings_utr_unique when the UTR is already used
 */
async function markPaid(id, { utr, ticketCode }, client) {
  await client.query(
    "UPDATE bookings SET status = 'confirmed', utr = $2, paid_at = NOW(), ticket_code = $3 WHERE id = $1",
    [id, utr, ticketCode],
  );
}

/** Ids of events that have holds whose time has run out, lowest first. */
async function findEventIdsWithOverdueHolds() {
  const { rows } = await db.query(
    `SELECT DISTINCT event_id FROM bookings
     WHERE status = 'pending_payment' AND expires_at <= NOW()
     ORDER BY event_id`,
  );
  return rows.map((row) => row.event_id);
}

/**
 * Marks the event's holds whose time has run out as expired. Call with the
 * event row locked, then return the seats to the event.
 * @returns {{ count: number, tickets: number }} holds expired and the seats they held
 */
async function expireOverdueHolds(eventId, client) {
  const { rows } = await client.query(
    `WITH expired AS (
       UPDATE bookings SET status = 'expired'
       WHERE event_id = $1 AND status = 'pending_payment' AND expires_at <= NOW()
       RETURNING tickets
     )
     SELECT COUNT(*)::int AS count, COALESCE(SUM(tickets), 0)::int AS tickets FROM expired`,
    [eventId],
  );
  return rows[0];
}

module.exports = {
  createHold,
  createConfirmed,
  hasHold,
  findById,
  findByUser,
  findByEvent,
  findAll,
  salesTotals,
  findEventId,
  lockById,
  markCancelled,
  markPaid,
  findEventIdsWithOverdueHolds,
  expireOverdueHolds,
};
