/**
 * GET /api/events/:id/bookings (admin only): who booked an event.
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions, registerUser, loginUser } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { bookAndPay, insertBooking, PAYER_UPI_ID } = require('../helpers/bookings');

const app = createApp();
let sessions;
let eventId;

function eventBookings(id = eventId, auth = sessions.adminAuth) {
  const req = request(app).get(`/api/events/${id}/bookings`);
  return auth ? req.set('Authorization', auth) : req;
}

/** Registers and signs in another regular user; returns { id, name, email, auth }. */
async function anotherUser(name, email) {
  const details = await registerUser(app, { name, email });
  const { res, accessToken } = await loginUser(app, details);
  return { id: res.body.user.id, name, email, auth: `Bearer ${accessToken}` };
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  eventId = await insertEvent({ eventCode: 'ROCK-1', name: 'Rock Night', ticketPrice: 250, seatsAvailable: 50 });
});

afterAll(closeDatabase);

describe('GET /api/events/:id/bookings', () => {
  it('returns the event and its bookings, newest first, with who booked them', async () => {
    const ravi = await anotherUser('Ravi Kumar', 'ravi@example.com');
    const ashaBooking = await bookAndPay(app, eventId, 2, sessions.userAuth);
    const raviBooking = await bookAndPay(app, eventId, 3, ravi.auth);

    const res = await eventBookings();

    expect(res.status).toBe(200);
    expect(res.body.event).toEqual(expect.objectContaining({ id: eventId, eventCode: 'ROCK-1', name: 'Rock Night' }));
    expect(res.body.bookings).toEqual([
      {
        id: expect.any(Number),
        tickets: 3,
        totalPrice: 750,
        status: 'confirmed',
        bookedAt: expect.any(String),
        cancelledAt: null,
        payerUpiId: PAYER_UPI_ID,
        utr: raviBooking.utr,
        paidAt: expect.any(String),
        ticketCode: raviBooking.ticketCode,
        user: { id: ravi.id, name: 'Ravi Kumar', email: 'ravi@example.com' },
      },
      {
        id: expect.any(Number),
        tickets: 2,
        totalPrice: 500,
        status: 'confirmed',
        bookedAt: expect.any(String),
        cancelledAt: null,
        payerUpiId: PAYER_UPI_ID,
        utr: ashaBooking.utr,
        paidAt: expect.any(String),
        ticketCode: ashaBooking.ticketCode,
        user: { id: sessions.userId, name: 'Asha Patel', email: 'user@example.com' },
      },
    ]);
  });

  it('only includes bookings for that event', async () => {
    const otherEvent = await insertEvent({ name: 'Jazz Brunch' });
    await insertBooking({ userId: sessions.userId, eventId: otherEvent });
    await insertBooking({ userId: sessions.userId, eventId, tickets: 1 });

    const res = await eventBookings();

    expect(res.body.bookings.map((booking) => booking.tickets)).toEqual([1]);
  });

  it('includes cancelled bookings with when they were cancelled', async () => {
    await insertBooking({ userId: sessions.userId, eventId, status: 'cancelled' });

    const res = await eventBookings();

    expect(res.body.bookings).toHaveLength(1);
    expect(res.body.bookings[0]).toMatchObject({ status: 'cancelled', cancelledAt: expect.any(String) });
  });

  it('still answers for an event that has already started', async () => {
    const pastEvent = await insertEvent({ name: 'Last Week', startsAt: daysFromNow(-7) });
    await insertBooking({ userId: sessions.userId, eventId: pastEvent, tickets: 4 });

    const res = await eventBookings(pastEvent);

    expect(res.status).toBe(200);
    expect(res.body.event.name).toBe('Last Week');
    expect(res.body.bookings.map((booking) => booking.tickets)).toEqual([4]);
  });

  it('returns an empty list for an event nobody has booked', async () => {
    const res = await eventBookings();

    expect(res.status).toBe(200);
    expect(res.body.bookings).toEqual([]);
  });

  it.each([['an id that does not exist', 999999], ['a non-numeric id', 'abc']])(
    'returns 404 for %s',
    async (_case, id) => {
      const res = await eventBookings(id);

      expect(res.status).toBe(404);
      expect(res.body.error.message).toBe('Event not found');
    },
  );

  it('returns 403 for a regular user', async () => {
    expect((await eventBookings(eventId, sessions.userAuth)).status).toBe(403);
  });

  it('returns 401 when not signed in', async () => {
    expect((await eventBookings(eventId, null)).status).toBe(401);
  });
});
