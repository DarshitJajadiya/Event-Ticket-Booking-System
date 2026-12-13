/**
 * GET /api/admin/summary (admin only): the headline figures for the admin console.
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { insertBooking } = require('../helpers/bookings');

const app = createApp();
let sessions;

function summary(auth = sessions.adminAuth) {
  const req = request(app).get('/api/admin/summary');
  return auth ? req.set('Authorization', auth) : req;
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
});

afterAll(closeDatabase);

describe('GET /api/admin/summary', () => {
  it('counts events by period, and sales across every event from confirmed bookings only', async () => {
    const upcoming = await insertEvent({ name: 'Upcoming' });
    await insertEvent({ name: 'Also upcoming', startsAt: daysFromNow(30) });
    const past = await insertEvent({ name: 'Past', startsAt: daysFromNow(-3) });
    const { userId } = sessions;
    await insertBooking({ userId, eventId: upcoming, tickets: 2, totalPrice: 999.98 });
    await insertBooking({ userId, eventId: past, tickets: 3, totalPrice: 1500.01 });
    await insertBooking({ userId, eventId: upcoming, tickets: 4, totalPrice: 2000, status: 'cancelled' });

    const res = await summary();

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({
      upcomingEvents: 2,
      pastEvents: 1,
      ticketsSold: 5,
      confirmedBookings: 2,
      revenue: 2499.99,
    });
  });

  it('reports zeros before anything exists', async () => {
    const res = await summary();

    expect(res.body.summary).toEqual({
      upcomingEvents: 0,
      pastEvents: 0,
      ticketsSold: 0,
      confirmedBookings: 0,
      revenue: 0,
    });
  });

  it('returns 403 for a regular user', async () => {
    expect((await summary(sessions.userAuth)).status).toBe(403);
  });

  it('returns 401 when not signed in', async () => {
    expect((await summary(null)).status).toBe(401);
  });
});
