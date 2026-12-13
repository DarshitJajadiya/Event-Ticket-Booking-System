/**
 * GET /api/admin/events (admin only): events with their sales figures.
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { insertBooking } = require('../helpers/bookings');

const app = createApp();
let sessions;

function adminEvents(query = {}, auth = sessions.adminAuth) {
  const req = request(app).get('/api/admin/events').query(query);
  return auth ? req.set('Authorization', auth) : req;
}

const summary = (events) => events.map((event) => event.name);

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
});

afterAll(closeDatabase);

describe('GET /api/admin/events', () => {
  describe('upcoming events (the default)', () => {
    it('adds tickets sold, confirmed bookings and revenue, counting confirmed bookings only', async () => {
      const rock = await insertEvent({ eventCode: 'ROCK-1', name: 'Rock Night', ticketPrice: 499.99, seatsAvailable: 7 });
      const { userId, adminId } = sessions;
      await insertBooking({ userId, eventId: rock, tickets: 2, totalPrice: 999.98 });
      await insertBooking({ userId: adminId, eventId: rock, tickets: 1, totalPrice: 499.99 });
      await insertBooking({ userId, eventId: rock, tickets: 4, totalPrice: 1999.96, status: 'cancelled' });

      const res = await adminEvents();

      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([
        expect.objectContaining({
          id: rock,
          eventCode: 'ROCK-1',
          name: 'Rock Night',
          seatsAvailable: 7,
          ticketsSold: 3,
          confirmedBookings: 2,
          revenue: 1499.97,
        }),
      ]);
    });

    it('reports zeros for an event nobody has booked', async () => {
      await insertEvent({ name: 'Quiet Night' });

      const res = await adminEvents({ when: 'upcoming' });

      expect(res.body.events[0]).toMatchObject({ ticketsSold: 0, confirmedBookings: 0, revenue: 0 });
    });

    it('lists only events that have not started, soonest first', async () => {
      await insertEvent({ name: 'Later', startsAt: daysFromNow(20) });
      await insertEvent({ name: 'Sooner', startsAt: daysFromNow(5) });
      await insertEvent({ name: 'Last week', startsAt: daysFromNow(-7) });

      const res = await adminEvents();

      expect(summary(res.body.events)).toEqual(['Sooner', 'Later']);
    });
  });

  describe('past events', () => {
    it('lists only events that have started, most recent first, with their figures', async () => {
      const lastWeek = await insertEvent({ name: 'Last week', startsAt: daysFromNow(-7) });
      await insertEvent({ name: 'Yesterday', startsAt: daysFromNow(-1) });
      await insertEvent({ name: 'Next week', startsAt: daysFromNow(7) });
      await insertBooking({ userId: sessions.userId, eventId: lastWeek, tickets: 5, totalPrice: 2500 });

      const res = await adminEvents({ when: 'past' });

      expect(res.status).toBe(200);
      expect(summary(res.body.events)).toEqual(['Yesterday', 'Last week']);
      expect(res.body.events[1]).toMatchObject({ ticketsSold: 5, confirmedBookings: 1, revenue: 2500 });
    });
  });

  it('returns 400 for an unknown time filter', async () => {
    const res = await adminEvents({ when: 'someday' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual({ when: 'When must be upcoming or past' });
  });

  it('returns 403 for a regular user', async () => {
    expect((await adminEvents({}, sessions.userAuth)).status).toBe(403);
  });

  it('returns 401 when not signed in', async () => {
    expect((await adminEvents({}, null)).status).toBe(401);
  });
});
