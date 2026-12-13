/**
 * POST /api/events/:id/book (any signed-in user): holds the seats while the
 * user pays by UPI. Paying is covered in pay.test.js.
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { db, resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions, createUserAuths } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { bookTickets, bookAndPay, getSeats, getBookingRow, countBookings, PAYER_UPI_ID } = require('../helpers/bookings');
const { TICKET_CODE_PATTERN } = require('../../src/utils/ticketCode');

const HOLD_MS = 10 * 60 * 1000;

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
    it('creates a booking awaiting payment and returns 201 with its details', async () => {
      const res = await book({ tickets: 3 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toEqual({
        id: expect.any(Number),
        tickets: 3,
        totalPrice: 1499.97,
        status: 'pending_payment',
        bookedAt: expect.any(String),
        cancelledAt: null,
        expiresAt: expect.any(String),
        paidAt: null,
        payerUpiId: PAYER_UPI_ID,
        utr: null,
        // A ticket is issued only once the booking is paid.
        ticketCode: null,
        canCancel: true,
        canPay: true,
        event: expect.objectContaining({ id: eventId, name: 'Rock Night', startsAt: expect.any(String) }),
      });
    });

    it('holds the seats for ten minutes', async () => {
      const { booking } = (await book({ tickets: 1 })).body;

      const holdMs = new Date(booking.expiresAt) - new Date(booking.bookedAt);
      expect(holdMs).toBeGreaterThanOrEqual(HOLD_MS - 1000);
      expect(holdMs).toBeLessThanOrEqual(HOLD_MS + 1000);
    });

    it('ends the hold when the event starts, if that is sooner than ten minutes', async () => {
      const startsAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const soonEvent = await insertEvent({ startsAt });

      const { booking } = (await book({ tickets: 1 }, { id: soonEvent })).body;

      expect(booking.expiresAt).toBe(startsAt);
    });

    it('stores the UPI ID trimmed and in lower case', async () => {
      const res = await book({ tickets: 1, upiId: '  Asha.Patel@OKAXIS ' });

      expect(res.status).toBe(201);
      expect(res.body.booking.payerUpiId).toBe('asha.patel@okaxis');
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
        status: 'pending_payment',
        payer_upi_id: PAYER_UPI_ID,
        utr: null,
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

  describe('with an invalid UPI ID', () => {
    it.each([
      ['the UPI ID is missing', { upiId: undefined }],
      ['the UPI ID is blank', { upiId: '   ' }],
      ['the UPI ID has no @', { upiId: 'ashapatel' }],
      ['the UPI ID has nothing before the @', { upiId: '@okaxis' }],
      ['the bank handle has digits', { upiId: 'asha@ok4xis' }],
      ['the UPI ID has spaces inside', { upiId: 'asha patel@okaxis' }],
      ['the UPI ID is not a string', { upiId: 12345 }],
      ['the UPI ID is too long', { upiId: `${'a'.repeat(250)}@okaxis` }],
    ])('returns 400 when %s, and changes nothing', async (_case, fields) => {
      const res = await book({ tickets: 1, ...fields });

      expect(res.status).toBe(400);
      expect(res.body.error.details.upiId).toBe('Enter a valid UPI ID, like name@bank');
      expect(await getSeats(eventId)).toBe(10);
      expect(await countBookings()).toBe(0);
    });
  });

  describe('while the user already has a booking awaiting payment', () => {
    it('returns 409 for the same event, and holds no more seats', async () => {
      await book({ tickets: 2 }).expect(201);

      const res = await book({ tickets: 1 });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe(
        'You already have a booking awaiting payment for this event. Pay for it or cancel it first',
      );
      expect(await getSeats(eventId)).toBe(8);
      expect(await countBookings()).toBe(1);
    });

    it('holds seats only once when the same user books twice at the same time', async () => {
      const responses = await Promise.all([book({ tickets: 2 }), book({ tickets: 2 })]);

      expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
      expect(await getSeats(eventId)).toBe(8);
    });

    it('allows a booking for a different event', async () => {
      await book({ tickets: 2 }).expect(201);
      const otherEvent = await insertEvent();

      expect((await book({ tickets: 1 }, { id: otherEvent })).status).toBe(201);
    });

    it('allows another booking for the same event once the first is paid', async () => {
      await bookAndPay(app, eventId, 2, sessions.userAuth);

      expect((await book({ tickets: 1 })).status).toBe(201);
    });
  });

  describe('for a free event', () => {
    let freeEvent;

    beforeEach(async () => {
      freeEvent = await insertEvent({ name: 'Open Mic', ticketPrice: 0, seatsAvailable: 10 });
    });

    it('confirms the booking at once, with no UPI ID and no payment step', async () => {
      const res = await book({ tickets: 2, upiId: undefined }, { id: freeEvent });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        status: 'confirmed',
        totalPrice: 0,
        payerUpiId: null,
        expiresAt: null,
        utr: null,
        canPay: false,
        canCancel: true,
      });
      expect(await getSeats(freeEvent)).toBe(8);
    });

    it('issues a ticket code at once, and stores it', async () => {
      const res = await book({ tickets: 2, upiId: undefined }, { id: freeEvent });

      expect(res.body.booking.ticketCode).toMatch(TICKET_CODE_PATTERN);
      expect((await getBookingRow(res.body.booking.id)).ticket_code).toBe(res.body.booking.ticketCode);
    });

    it('ignores a UPI ID if one is sent', async () => {
      const res = await book({ tickets: 1, upiId: 'not a upi id' }, { id: freeEvent });

      expect(res.status).toBe(201);
      expect(res.body.booking.payerUpiId).toBeNull();
    });

    it('queues the confirmation email, with the ticket code for its QR code', async () => {
      const { booking } = (await book({ tickets: 1 }, { id: freeEvent }).expect(201)).body;

      const { rows } = await db.query('SELECT to_address, subject, text_body, qr_code FROM email_outbox');
      expect(rows).toEqual([
        {
          to_address: 'user@example.com',
          subject: expect.stringContaining('Open Mic'),
          text_body: expect.stringContaining(booking.ticketCode),
          qr_code: booking.ticketCode,
        },
      ]);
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
      await bookAndPay(app, eventId, 10, sessions.userAuth);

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
    it('never holds more seats than exist', async () => {
      const fiveSeatEvent = await insertEvent({ seatsAvailable: 5 });
      const buyers = await createUserAuths(app, 10);

      const responses = await Promise.all(buyers.map((auth) => book({ tickets: 1 }, { id: fiveSeatEvent, auth })));

      const statuses = responses.map((res) => res.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(5);
      expect(statuses.filter((status) => status === 400)).toHaveLength(5);
      expect(await getSeats(fiveSeatEvent)).toBe(0);
      expect(await countBookings()).toBe(5);
    });

    it('lets only one of two bookings through when both cannot fit', async () => {
      const threeSeatEvent = await insertEvent({ seatsAvailable: 3 });
      const [other] = await createUserAuths(app, 1);

      const responses = await Promise.all([
        book({ tickets: 2 }, { id: threeSeatEvent }),
        book({ tickets: 2 }, { id: threeSeatEvent, auth: other }),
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
