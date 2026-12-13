/**
 * GET /api/bookings/me (any signed-in user)
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { bookTickets, insertBooking } = require('../helpers/bookings');

const app = createApp();
let sessions;

function myBookings(auth = sessions.userAuth) {
  const req = request(app).get('/api/bookings/me');
  return auth ? req.set('Authorization', auth) : req;
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
});

afterAll(closeDatabase);

describe('GET /api/bookings/me', () => {
  it('returns only the signed-in user\'s bookings, newest first, with event details', async () => {
    const first = await insertEvent({ eventCode: 'FIRST', name: 'First Show', venue: 'Hall A', category: 'theatre' });
    const second = await insertEvent({ eventCode: 'SECOND', name: 'Second Show' });
    await bookTickets(app, first, { tickets: 1 }, sessions.userAuth).expect(201);
    await bookTickets(app, second, { tickets: 2 }, sessions.userAuth).expect(201);
    await insertBooking({ userId: sessions.adminId, eventId: first, tickets: 4 });

    const res = await myBookings();

    expect(res.status).toBe(200);
    expect(res.body.bookings.map((booking) => [booking.event.name, booking.tickets])).toEqual([
      ['Second Show', 2],
      ['First Show', 1],
    ]);
    expect(res.body.bookings[1].event).toEqual({
      id: first,
      eventCode: 'FIRST',
      name: 'First Show',
      venue: 'Hall A',
      category: 'theatre',
      startsAt: expect.any(String),
      endsAt: expect.any(String),
    });
  });

  it('includes cancelled bookings and bookings for past events, marking them as not cancellable', async () => {
    const upcoming = await insertEvent({ name: 'Upcoming' });
    const past = await insertEvent({ name: 'Past', startsAt: daysFromNow(-2) });
    await insertBooking({ userId: sessions.userId, eventId: upcoming, status: 'cancelled' });
    await insertBooking({ userId: sessions.userId, eventId: past });
    await insertBooking({ userId: sessions.userId, eventId: upcoming });

    const res = await myBookings();

    const summary = res.body.bookings.map((b) => ({ name: b.event.name, status: b.status, canCancel: b.canCancel }));
    expect(summary).toEqual(
      expect.arrayContaining([
        { name: 'Upcoming', status: 'cancelled', canCancel: false },
        { name: 'Past', status: 'confirmed', canCancel: false },
        { name: 'Upcoming', status: 'confirmed', canCancel: true },
      ]),
    );
    expect(summary).toHaveLength(3);
  });

  it('returns money as a number', async () => {
    const eventId = await insertEvent({ ticketPrice: 250.5 });
    await bookTickets(app, eventId, { tickets: 2 }, sessions.userAuth).expect(201);

    const res = await myBookings();

    expect(res.body.bookings[0].totalPrice).toBe(501);
  });

  it('returns an empty list for a user with no bookings', async () => {
    const res = await myBookings();

    expect(res.status).toBe(200);
    expect(res.body.bookings).toEqual([]);
  });

  it('returns 401 when not signed in', async () => {
    expect((await myBookings(null)).status).toBe(401);
  });
});
