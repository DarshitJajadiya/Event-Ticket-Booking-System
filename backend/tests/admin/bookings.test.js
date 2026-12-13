/**
 * GET /api/admin/bookings (admin only): every booking across all events.
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions, registerUser, loginUser } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { insertBooking, getBookingRow } = require('../helpers/bookings');
const { TICKET_CODE_PATTERN } = require('../../src/utils/ticketCode');

const app = createApp();
let sessions;
let rock;
let jazz;
let ravi;

function allBookings(query = {}, auth = sessions.adminAuth) {
  const req = request(app).get('/api/admin/bookings').query(query);
  return auth ? req.set('Authorization', auth) : req;
}

/** Who booked what, in the order returned. */
const summary = (res) => res.body.bookings.map((b) => `${b.user.name} - ${b.event.name}`);

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  const details = await registerUser(app, { name: 'Ravi Kumar', email: 'ravi@example.com' });
  ravi = (await loginUser(app, details)).res.body.user.id;

  rock = await insertEvent({ eventCode: 'ROCK-1', name: 'Rock Night', startsAt: daysFromNow(10) });
  jazz = await insertEvent({ eventCode: 'JAZZ-1', name: 'Jazz Brunch', startsAt: daysFromNow(-2) });
  await insertBooking({ userId: sessions.userId, eventId: rock, tickets: 2, totalPrice: 999 });
  await insertBooking({ userId: ravi, eventId: jazz, tickets: 1, totalPrice: 250.5, status: 'cancelled' });
  await insertBooking({ userId: ravi, eventId: rock, tickets: 3, totalPrice: 1498.5 });
});

/** Adds a booking awaiting payment and an expired one, for the status filters that need them. */
async function addUnpaidBookings() {
  await insertBooking({ userId: sessions.userId, eventId: jazz, tickets: 1, status: 'expired' });
  await insertBooking({ userId: ravi, eventId: rock, tickets: 1, status: 'pending_payment' });
}

afterAll(closeDatabase);

describe('GET /api/admin/bookings', () => {
  it('returns every booking, newest first, with who booked it and for which event', async () => {
    const res = await allBookings();

    expect(res.status).toBe(200);
    expect(summary(res)).toEqual(['Ravi Kumar - Rock Night', 'Ravi Kumar - Jazz Brunch', 'Asha Patel - Rock Night']);
    expect(res.body.bookings[0]).toEqual({
      id: expect.any(Number),
      tickets: 3,
      totalPrice: 1498.5,
      status: 'confirmed',
      bookedAt: expect.any(String),
      cancelledAt: null,
      payerUpiId: null,
      utr: null,
      paidAt: null,
      ticketCode: expect.stringMatching(TICKET_CODE_PATTERN),
      user: { id: ravi, name: 'Ravi Kumar', email: 'ravi@example.com' },
      event: { id: rock, eventCode: 'ROCK-1', name: 'Rock Night', startsAt: expect.any(String) },
    });
  });

  it.each([
    ['confirmed', ['Ravi Kumar - Rock Night', 'Asha Patel - Rock Night']],
    ['cancelled', ['Ravi Kumar - Jazz Brunch']],
  ])('filters by status %s', async (status, expected) => {
    expect(summary(await allBookings({ status }))).toEqual(expected);
  });

  it.each([
    ['the booker name', 'asha', ['Asha Patel - Rock Night']],
    ['the booker email', 'RAVI@EXAMPLE', ['Ravi Kumar - Rock Night', 'Ravi Kumar - Jazz Brunch']],
    ['the event name', 'jazz', ['Ravi Kumar - Jazz Brunch']],
    ['the event code', 'rock-1', ['Ravi Kumar - Rock Night', 'Asha Patel - Rock Night']],
  ])('searches by %s, ignoring case', async (_case, search, expected) => {
    expect(summary(await allBookings({ search }))).toEqual(expected);
  });

  it('searches by ticket code, ignoring case, so a ticket can be checked at the door', async () => {
    const { bookings } = (await allBookings()).body;
    const asha = bookings.find((b) => b.user.name === 'Asha Patel');
    expect((await getBookingRow(asha.id)).ticket_code).toBe(asha.ticketCode);

    const res = await allBookings({ search: asha.ticketCode.toLowerCase() });

    expect(summary(res)).toEqual(['Asha Patel - Rock Night']);
  });

  it.each([
    ['pending_payment', ['Ravi Kumar - Rock Night']],
    ['expired', ['Asha Patel - Jazz Brunch']],
  ])('filters by status %s, for bookings not yet paid', async (status, expected) => {
    await addUnpaidBookings();

    expect(summary(await allBookings({ status }))).toEqual(expected);
  });

  it('combines the search with the status filter', async () => {
    expect(summary(await allBookings({ search: 'ravi', status: 'confirmed' }))).toEqual(['Ravi Kumar - Rock Night']);
  });

  it('treats % and _ in the search as plain characters', async () => {
    const res = await allBookings({ search: '%' });

    expect(res.status).toBe(200);
    expect(res.body.bookings).toEqual([]);
  });

  it('ignores a blank search', async () => {
    expect(summary(await allBookings({ search: '   ' }))).toHaveLength(3);
  });

  it('returns 400 for an unknown status', async () => {
    const res = await allBookings({ status: 'refunded' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual({
      status: 'Status must be one of: pending_payment, confirmed, cancelled, expired',
    });
  });

  it('returns 403 for a regular user', async () => {
    expect((await allBookings({}, sessions.userAuth)).status).toBe(403);
  });

  it('returns 401 when not signed in', async () => {
    expect((await allBookings({}, null)).status).toBe(401);
  });
});
