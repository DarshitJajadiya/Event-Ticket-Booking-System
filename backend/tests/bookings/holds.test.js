/**
 * Seat holds that run out: a booking awaiting payment keeps its seats for ten
 * minutes. After that it expires and the seats go back on sale.
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions, createUserAuths } = require('../helpers/auth');
const { insertEvent } = require('../helpers/events');
const { bookTickets, insertBooking, getBookingRow, getSeats } = require('../helpers/bookings');
const { expireStaleHolds } = require('../../src/services/booking.service');

const app = createApp();
let sessions;
let eventId;

const MINUTE_MS = 60 * 1000;

/** Inserts a hold that ran out `minutesAgo` minutes ago. Its seats must already be taken from the event. */
function insertOverdueHold(tickets, minutesAgo = 1, userId = sessions.userId) {
  return insertBooking({
    userId,
    eventId,
    tickets,
    status: 'pending_payment',
    expiresAt: new Date(Date.now() - minutesAgo * MINUTE_MS),
  });
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  // 10 seats, 3 of them held by the overdue hold each test inserts.
  eventId = await insertEvent({ seatsAvailable: 7 });
});

afterAll(closeDatabase);

describe('expireStaleHolds', () => {
  it('expires holds whose time ran out and returns their seats', async () => {
    const overdueId = await insertOverdueHold(3);

    const expired = await expireStaleHolds();

    expect(expired).toBe(1);
    expect((await getBookingRow(overdueId)).status).toBe('expired');
    expect(await getSeats(eventId)).toBe(10);
  });

  it('leaves holds that still have time, and confirmed bookings, alone', async () => {
    const liveId = await insertBooking({ userId: sessions.userId, eventId, tickets: 3, status: 'pending_payment' });
    const confirmedId = await insertBooking({ userId: sessions.userId, eventId, tickets: 1 });

    expect(await expireStaleHolds()).toBe(0);
    expect((await getBookingRow(liveId)).status).toBe('pending_payment');
    expect((await getBookingRow(confirmedId)).status).toBe('confirmed');
    expect(await getSeats(eventId)).toBe(7);
  });

  it('returns the seats of holds across several events', async () => {
    await insertOverdueHold(3);
    const otherEvent = await insertEvent({ seatsAvailable: 0 });
    await insertBooking({
      userId: sessions.userId,
      eventId: otherEvent,
      tickets: 4,
      status: 'pending_payment',
      expiresAt: new Date(Date.now() - MINUTE_MS),
    });

    expect(await expireStaleHolds()).toBe(2);
    expect(await getSeats(eventId)).toBe(10);
    expect(await getSeats(otherEvent)).toBe(4);
  });

  it('returns the seats only once when two sweeps run at the same time', async () => {
    await insertOverdueHold(3);

    const counts = await Promise.all([expireStaleHolds(), expireStaleHolds()]);

    expect(counts.reduce((a, b) => a + b, 0)).toBe(1);
    expect(await getSeats(eventId)).toBe(10);
  });
});

describe('overdue holds are released before they get in anyone\'s way', () => {
  it('lets the same user book the event again', async () => {
    await insertOverdueHold(3);

    const res = await bookTickets(app, eventId, { tickets: 1 }, sessions.userAuth);

    expect(res.status).toBe(201);
    expect(await getSeats(eventId)).toBe(9);
  });

  it('puts the seats back on sale for other users', async () => {
    const soldOut = await insertEvent({ seatsAvailable: 0 });
    await insertBooking({
      userId: sessions.userId,
      eventId: soldOut,
      tickets: 2,
      status: 'pending_payment',
      expiresAt: new Date(Date.now() - MINUTE_MS),
    });
    const [ravi] = await createUserAuths(app, 1);

    const res = await bookTickets(app, soldOut, { tickets: 2 }, ravi);

    expect(res.status).toBe(201);
  });

  it('shows the hold as expired in My Bookings', async () => {
    await insertOverdueHold(3);

    const res = await request(app).get('/api/bookings/me').set('Authorization', sessions.userAuth);

    expect(res.body.bookings[0]).toMatchObject({ status: 'expired', canPay: false, canCancel: false });
  });
});
