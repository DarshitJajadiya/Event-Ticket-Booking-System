/**
 * POST /api/events/:id/book (any signed-in user)
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { db, resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { bookTickets, getSeats, countBookings } = require('../helpers/bookings');

const app = createApp();
let sessions;
let eventId;

function book(body, { id = eventId, auth = sessions.userAuth } = {}) {
  return bookTickets(app, id, body, auth);
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  eventId = await insertEvent({ name: 'Rock Night', ticketPrice: 499.99, seatsAvailable: 10 });
});

afterAll(closeDatabase);

describe('POST /api/events/:id/book', () => {
  describe('with a valid ticket count', () => {
    it('creates a confirmed booking and returns 201 with its details', async () => {
      const res = await book({ tickets: 3 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toEqual({
        id: expect.any(Number),
        tickets: 3,
        totalPrice: 1499.97,
        status: 'confirmed',
        bookedAt: expect.any(String),
        cancelledAt: null,
        canCancel: true,
        event: expect.objectContaining({ id: eventId, name: 'Rock Night', startsAt: expect.any(String) }),
      });
    });

    it('reduces the seats available by the number of tickets', async () => {
      await book({ tickets: 3 }).expect(201);

      expect(await getSeats(eventId)).toBe(7);
    });

    it('stores the user, event, tickets, exact total price, booking time and status', async () => {
      const res = await book({ tickets: 3 });

      const { rows } = await db.query('SELECT * FROM bookings WHERE id = $1', [res.body.booking.id]);
      expect(rows[0]).toMatchObject({
        user_id: sessions.userId,
        event_id: eventId,
        tickets: 3,
        total_price: '1499.97',
        status: 'confirmed',
      });
      expect(rows[0].booked_at).toBeInstanceOf(Date);
    });

    it('keeps the price paid when the event price changes later', async () => {
      const res = await book({ tickets: 2 });

      await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', sessions.adminAuth)
        .send({ ticketPrice: 999 })
        .expect(200);

      const { rows } = await db.query('SELECT total_price FROM bookings WHERE id = $1', [res.body.booking.id]);
      expect(rows[0].total_price).toBe('999.98');
    });

    it('allows booking every remaining seat', async () => {
      const res = await book({ tickets: 10 });

      expect(res.status).toBe(201);
      expect(await getSeats(eventId)).toBe(0);
    });

    it('returns 403 for an admin, who manages events rather than attending them, and changes nothing', async () => {
      const res = await book({ tickets: 1 }, { auth: sessions.adminAuth });

      expect(res.status).toBe(403);
      expect(res.body.error.message).toBe('Admins manage events and cannot book tickets');
      expect(await getSeats(eventId)).toBe(10);
      expect(await countBookings()).toBe(0);
    });
  });

  describe('with an invalid ticket count', () => {
    it.each([
      ['tickets is missing', {}],
      ['tickets is zero', { tickets: 0 }],
      ['tickets is negative', { tickets: -2 }],
      ['tickets is not a whole number', { tickets: 1.5 }],
      ['tickets is a string', { tickets: '2' }],
      ['tickets is null', { tickets: null }],
    ])('returns 400 when %s, and changes nothing', async (_case, body) => {
      const res = await book(body);

      expect(res.status).toBe(400);
      expect(res.body.error.details.tickets).toBe('Tickets must be a whole number of at least 1');
      expect(await getSeats(eventId)).toBe(10);
      expect(await countBookings()).toBe(0);
    });

    it('returns 400 when asking for more tickets than seats available, and changes nothing', async () => {
      const res = await book({ tickets: 11 });

      expect(res.status).toBe(400);
      expect(res.body.error.details.tickets).toBe('Only 10 seats available');
      expect(await getSeats(eventId)).toBe(10);
      expect(await countBookings()).toBe(0);
    });

    it('returns 400 saying the event is sold out when no seats are left', async () => {
      await book({ tickets: 10 }).expect(201);

      const res = await book({ tickets: 1 });

      expect(res.status).toBe(400);
      expect(res.body.error.details.tickets).toBe('This event is sold out');
      expect(await countBookings()).toBe(1);
    });
  });

  describe('for an event that cannot be booked', () => {
    it('returns 409 for an event that has already started, and changes nothing', async () => {
      const pastEventId = await insertEvent({ startsAt: daysFromNow(-1), seatsAvailable: 10 });

      const res = await book({ tickets: 1 }, { id: pastEventId });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('This event has already started and can no longer be booked');
      expect(await getSeats(pastEventId)).toBe(10);
      expect(await countBookings()).toBe(0);
    });

    it.each([['an id that does not exist', 999999], ['a non-numeric id', 'abc']])(
      'returns 404 for %s',
      async (_case, id) => {
        const res = await book({ tickets: 1 }, { id });

        expect(res.status).toBe(404);
        expect(res.body.error.message).toBe('Event not found');
      },
    );
  });

  describe('when many people book at the same time', () => {
    it('never sells more seats than exist', async () => {
      const fiveSeatEvent = await insertEvent({ seatsAvailable: 5 });

      const responses = await Promise.all(
        Array.from({ length: 10 }, () => book({ tickets: 1 }, { id: fiveSeatEvent })),
      );

      const statuses = responses.map((res) => res.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(5);
      expect(statuses.filter((status) => status === 400)).toHaveLength(5);
      expect(await getSeats(fiveSeatEvent)).toBe(0);
      expect(await countBookings()).toBe(5);
    });

    it('lets only one of two bookings through when both cannot fit', async () => {
      const threeSeatEvent = await insertEvent({ seatsAvailable: 3 });

      const responses = await Promise.all([
        book({ tickets: 2 }, { id: threeSeatEvent }),
        book({ tickets: 2 }, { id: threeSeatEvent }),
      ]);

      expect(responses.map((res) => res.status).sort()).toEqual([201, 400]);
      expect(await getSeats(threeSeatEvent)).toBe(1);
    });
  });

  it('returns 401 when not signed in', async () => {
    const res = await book({ tickets: 1 }, { auth: null });

    expect(res.status).toBe(401);
    expect(await getSeats(eventId)).toBe(10);
  });
});
