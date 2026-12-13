/**
 * Helpers for booking tests: API calls plus direct database access for
 * situations the API refuses to create (e.g. bookings for past events, or
 * holds that have already expired).
 */
const request = require('supertest');
const { db } = require('./db');
const { generateTicketCode } = require('../../src/utils/ticketCode');

/** A UPI ID that passes validation, sent unless the body gives its own `upiId`. */
const PAYER_UPI_ID = 'asha.patel@okaxis';

let utrCounter = 0;

/** A UTR that passes validation and is unique within the test run. */
function nextUtr() {
  utrCounter += 1;
  return String(400000000000 + utrCounter);
}

/** Starts a booking: holds the seats until the user pays or the hold expires. */
function bookTickets(app, eventId, body, auth) {
  const req = request(app).post(`/api/events/${eventId}/book`).send({ upiId: PAYER_UPI_ID, ...body });
  return auth ? req.set('Authorization', auth) : req;
}

function payBooking(app, bookingId, body, auth) {
  const req = request(app).post(`/api/bookings/${bookingId}/pay`).send(body);
  return auth ? req.set('Authorization', auth) : req;
}

/** Books and pays in one go, for tests that need a confirmed booking. Returns the booking. */
async function bookAndPay(app, eventId, tickets, auth) {
  const booked = await bookTickets(app, eventId, { tickets }, auth).expect(201);
  const paid = await payBooking(app, booked.body.booking.id, { utr: nextUtr() }, auth).expect(200);
  return paid.body.booking;
}

function cancelBooking(app, bookingId, auth) {
  const req = request(app).post(`/api/bookings/${bookingId}/cancel`);
  return auth ? req.set('Authorization', auth) : req;
}

/**
 * Inserts a booking row directly and returns its id. A pending booking gets a
 * payer UPI ID and `expiresAt` (default: ten minutes from now); a confirmed or
 * cancelled one gets a ticket code, as if it had been confirmed. The seats it
 * holds are not taken from the event: pass the event's seats accordingly.
 */
async function insertBooking({
  userId,
  eventId,
  tickets = 2,
  totalPrice = 1000,
  status = 'confirmed',
  expiresAt = new Date(Date.now() + 10 * 60 * 1000),
}) {
  const pending = status === 'pending_payment';
  const ticketCode = ['confirmed', 'cancelled'].includes(status) ? generateTicketCode() : null;
  const { rows } = await db.query(
    `INSERT INTO bookings (user_id, event_id, tickets, total_price, status, cancelled_at, payer_upi_id, expires_at, ticket_code)
     VALUES ($1, $2, $3, $4, $5::text, CASE WHEN $5::text = 'cancelled' THEN NOW() END, $6, $7, $8) RETURNING id`,
    [userId, eventId, tickets, totalPrice, status, pending ? PAYER_UPI_ID : null, pending ? expiresAt : null, ticketCode],
  );
  return rows[0].id;
}

async function getBookingRow(id) {
  const { rows } = await db.query('SELECT * FROM bookings WHERE id = $1', [id]);
  return rows[0];
}

async function getSeats(eventId) {
  const { rows } = await db.query('SELECT seats_available FROM events WHERE id = $1', [eventId]);
  return rows[0].seats_available;
}

async function countBookings() {
  const { rows } = await db.query('SELECT COUNT(*)::int AS count FROM bookings');
  return rows[0].count;
}

module.exports = {
  PAYER_UPI_ID,
  nextUtr,
  bookTickets,
  payBooking,
  bookAndPay,
  cancelBooking,
  insertBooking,
  getBookingRow,
  getSeats,
  countBookings,
};
