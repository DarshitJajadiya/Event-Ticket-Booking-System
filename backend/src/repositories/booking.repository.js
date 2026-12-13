/**
 * Data access for the bookings table. Functions that take `client` must run
 * inside a transaction (see db/transaction.js).
 */
const db = require('../db');
const { escapeLike } = require('../utils/sql');

const BOOKING_WITH_EVENT = `
  SELECT b.id, b.tickets, b.total_price, b.status, b.booked_at, b.cancelled_at,
         e.id AS event_id, e.event_code, e.name, e.venue, e.category, e.starts_at, e.ends_at
  FROM bookings b
  JOIN events e ON e.id = b.event_id`;

/** Maps a joined booking + event row to the API shape. */
function toBooking(row) {
  if (!row) return null;
  return {
    id: row.id,
    tickets: row.tickets,
    totalPrice: Number(row.total_price),
    status: row.status,
    bookedAt: row.booked_at.toISOString(),
    cancelledAt: row.cancelled_at ? row.cancelled_at.toISOString() : null,
    // Same rule the cancel endpoint enforces, so the UI can show or hide "Cancel".
    canCancel: row.status === 'confirmed' && row.starts_at > new Date(),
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
 * Inserts a confirmed booking. The total is computed in SQL from the event's
 * current ticket price, in exact NUMERIC arithmetic, so it reflects the
 * price at the moment of booking. Returns the new booking id.
 */
async function create({ userId, eventId, tickets }, client) {
  const { rows } = await client.query(
    `INSERT INTO bookings (user_id, event_id, tickets, total_price)
     SELECT $1, id, $3::int, ticket_price * $3::int FROM events WHERE id = $2
     RETURNING id`,
    [userId, eventId, tickets],
  );
  return rows[0].id;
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
    id: row.id,
    tickets: row.tickets,
    totalPrice: Number(row.total_price),
    status: row.status,
    bookedAt: row.booked_at.toISOString(),
    cancelledAt: row.cancelled_at ? row.cancelled_at.toISOString() : null,
    user: { id: row.user_id, name: row.user_name, email: row.user_email },
  };
}

/**
 * Everyone's bookings for one event, newest first, each with the user who
 * made it. Only the user's id, name and email are read, never the password hash.
 */
async function findByEvent(eventId) {
  const { rows } = await db.query(
    `SELECT b.id, b.tickets, b.total_price, b.status, b.booked_at, b.cancelled_at,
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
 * `search` matches the booker's name or email, or the event's name or code,
 * ignoring case.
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
    conditions.push(`(u.name ILIKE ${p} OR u.email ILIKE ${p} OR e.name ILIKE ${p} OR e.event_code ILIKE ${p})`);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await db.query(
    `SELECT b.id, b.tickets, b.total_price, b.status, b.booked_at, b.cancelled_at,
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

/**
 * Locks the booking row until the transaction ends, so two cancellations of
 * the same booking run one after another.
 * @returns {{ id, userId, eventId, tickets, status, eventStartsAt: Date }} or null
 */
async function lockById(id, client) {
  const { rows } = await client.query(
    `SELECT b.id, b.user_id, b.event_id, b.tickets, b.status, e.starts_at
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
    eventStartsAt: row.starts_at,
  };
}

async function markCancelled(id, client) {
  await client.query("UPDATE bookings SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1", [id]);
}

module.exports = { create, findById, findByUser, findByEvent, findAll, salesTotals, lockById, markCancelled };
