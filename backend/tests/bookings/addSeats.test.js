/**
 * POST /api/events/:id/add-seats (admin only)
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { insertEvent } = require('../helpers/events');
const { bookTickets, bookAndPay, getSeats } = require('../helpers/bookings');

const app = createApp();
let sessions;
let eventId;

function addSeats(body, { id = eventId, auth = sessions.adminAuth } = {}) {
  const req = request(app).post(`/api/events/${id}/add-seats`).send(body);
  return auth ? req.set('Authorization', auth) : req;
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  eventId = await insertEvent({ seatsAvailable: 10 });
});

afterAll(closeDatabase);

describe('POST /api/events/:id/add-seats', () => {
  it('adds the seats and returns 200 with the updated event', async () => {
    const res = await addSeats({ seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ id: eventId, seatsAvailable: 60 });
    expect(await getSeats(eventId)).toBe(60);
  });

  it('re-opens a sold-out event for booking', async () => {
    await bookAndPay(app, eventId, 10, sessions.userAuth);

    await addSeats({ seats: 5 }).expect(200);

    expect((await bookTickets(app, eventId, { tickets: 5 }, sessions.userAuth)).status).toBe(201);
  });

  it('counts every addition when admins add seats at the same time', async () => {
    await Promise.all([addSeats({ seats: 5 }), addSeats({ seats: 5 }), addSeats({ seats: 5 })]);

    expect(await getSeats(eventId)).toBe(25);
  });

  it.each([
    ['seats is missing', {}],
    ['seats is zero', { seats: 0 }],
    ['seats is negative', { seats: -5 }],
    ['seats is not a whole number', { seats: 2.5 }],
    ['seats is a string', { seats: '50' }],
    ['seats is too large', { seats: 1000001 }],
  ])('returns 400 when %s, and changes nothing', async (_case, body) => {
    const res = await addSeats(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details.seats).toBe('Seats must be a whole number from 1 to 1000000');
    expect(await getSeats(eventId)).toBe(10);
  });

  it.each([['an id that does not exist', 999999], ['a non-numeric id', 'abc']])(
    'returns 404 for %s',
    async (_case, id) => {
      const res = await addSeats({ seats: 5 }, { id });

      expect(res.status).toBe(404);
      expect(res.body.error.message).toBe('Event not found');
    },
  );

  it('returns 403 for a regular user and changes nothing', async () => {
    expect((await addSeats({ seats: 5 }, { auth: sessions.userAuth })).status).toBe(403);
    expect(await getSeats(eventId)).toBe(10);
  });

  it('returns 401 when not signed in', async () => {
    expect((await addSeats({ seats: 5 }, { auth: null })).status).toBe(401);
  });
});
