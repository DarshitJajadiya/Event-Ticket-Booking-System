/**
 * POST /api/bookings/:id/pay (only the user who made the booking): the user
 * enters the UTR or transaction ID of their UPI payment, which confirms the
 * booking. Payment is simulated: the UTR is checked for shape and reuse, not
 * against a bank.
 */
const { createApp } = require('../../src/app');
const { db, resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions, registerUser, loginUser } = require('../helpers/auth');
const { insertEvent } = require('../helpers/events');
const {
  bookTickets,
  payBooking,
  insertBooking,
  getBookingRow,
  getSeats,
  nextUtr,
} = require('../helpers/bookings');
const { TICKET_CODE_PATTERN } = require('../../src/utils/ticketCode');

const app = createApp();
let sessions;
let eventId;
let bookingId;

function pay(body, { id = bookingId, auth = sessions.userAuth } = {}) {
  return payBooking(app, id, body, auth);
}

async function queuedEmails() {
  const { rows } = await db.query('SELECT * FROM email_outbox ORDER BY id');
  return rows;
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  eventId = await insertEvent({ name: 'Rock Night', venue: 'City Arena', ticketPrice: 500, seatsAvailable: 10 });
  const res = await bookTickets(app, eventId, { tickets: 3 }, sessions.userAuth).expect(201);
  bookingId = res.body.booking.id;
});

afterAll(closeDatabase);

describe('POST /api/bookings/:id/pay', () => {
  describe('with a valid UTR, while the seats are held', () => {
    it('confirms the booking and returns 200 with it', async () => {
      const res = await pay({ utr: '412345678901' });

      expect(res.status).toBe(200);
      expect(res.body.booking).toMatchObject({
        id: bookingId,
        status: 'confirmed',
        utr: '412345678901',
        paidAt: expect.any(String),
        ticketCode: expect.stringMatching(TICKET_CODE_PATTERN),
        canPay: false,
        canCancel: true,
      });
      expect(await getBookingRow(bookingId)).toMatchObject({
        status: 'confirmed',
        utr: '412345678901',
        ticket_code: res.body.booking.ticketCode,
      });
    });

    it('issues a different ticket code for each booking', async () => {
      const first = (await pay({ utr: nextUtr() })).body.booking;
      const otherEvent = await insertEvent({ name: 'Jazz Brunch', ticketPrice: 300 });
      const held = (await bookTickets(app, otherEvent, { tickets: 1 }, sessions.userAuth).expect(201)).body.booking;
      const second = (await pay({ utr: nextUtr() }, { id: held.id })).body.booking;

      expect(second.ticketCode).toMatch(TICKET_CODE_PATTERN);
      expect(second.ticketCode).not.toBe(first.ticketCode);
    });

    it('accepts a transaction ID with letters, stored trimmed and in upper case', async () => {
      const res = await pay({ utr: '  t2412abc9xyz ' });

      expect(res.status).toBe(200);
      expect(res.body.booking.utr).toBe('T2412ABC9XYZ');
    });

    it('leaves the seats as they were, since they were taken when the seats were held', async () => {
      await pay({ utr: nextUtr() }).expect(200);

      expect(await getSeats(eventId)).toBe(7);
    });

    it('queues a confirmation email to the user with the booking details and ticket', async () => {
      const { booking } = (await pay({ utr: '412345678901' }).expect(200)).body;

      const emails = await queuedEmails();
      expect(emails).toHaveLength(1);
      expect(emails[0]).toMatchObject({ to_address: 'user@example.com', status: 'pending' });
      expect(emails[0].subject).toBe(`Booking confirmed: Rock Night (#${bookingId})`);
      for (const detail of ['Rock Night', 'City Arena', '3', '1,500.00', '412345678901', `#${bookingId}`, booking.ticketCode]) {
        expect(emails[0].text_body).toContain(detail);
        expect(emails[0].html_body).toContain(detail);
      }
      // The background job turns this into the QR code image in the email.
      expect(emails[0].qr_code).toBe(booking.ticketCode);
    });
  });

  describe('with an invalid UTR', () => {
    it.each([
      ['the UTR is missing', {}],
      ['the UTR is blank', { utr: '   ' }],
      ['the UTR is too short', { utr: '1234567' }],
      ['the UTR is too long', { utr: '1'.repeat(36) }],
      ['the UTR has symbols', { utr: '4123-4567-8901' }],
      ['the UTR is a number, not a string', { utr: 412345678901 }],
    ])('returns 400 when %s, and keeps the booking awaiting payment', async (_case, body) => {
      const res = await pay(body);

      expect(res.status).toBe(400);
      expect(res.body.error.details.utr).toBe('Enter the UTR or transaction ID: 8 to 35 letters or digits');
      expect((await getBookingRow(bookingId)).status).toBe('pending_payment');
      expect(await queuedEmails()).toHaveLength(0);
    });

    it('returns 409 for a UTR already used for another booking', async () => {
      const otherEvent = await insertEvent({ seatsAvailable: 10 });
      const other = await bookTickets(app, otherEvent, { tickets: 1 }, sessions.userAuth).expect(201);
      await pay({ utr: '412345678901' }, { id: other.body.booking.id }).expect(200);

      const res = await pay({ utr: '412345678901' });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('This UTR has already been used for another booking');
      expect((await getBookingRow(bookingId)).status).toBe('pending_payment');
    });
  });

  describe('for a booking that is not awaiting payment', () => {
    it('returns 409 when it is already paid, and keeps the first UTR and ticket code', async () => {
      const { ticketCode } = (await pay({ utr: '412345678901' }).expect(200)).body.booking;

      const res = await pay({ utr: '499999999999' });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('This booking is already paid');
      expect(await getBookingRow(bookingId)).toMatchObject({ utr: '412345678901', ticket_code: ticketCode });
      expect(await queuedEmails()).toHaveLength(1);
    });

    it('confirms only once when two payments arrive at the same time', async () => {
      const responses = await Promise.all([pay({ utr: nextUtr() }), pay({ utr: nextUtr() })]);

      expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
      expect(await queuedEmails()).toHaveLength(1);
    });

    it('returns 409 when it was cancelled', async () => {
      const cancelledId = await insertBooking({ userId: sessions.userId, eventId, status: 'cancelled' });

      const res = await pay({ utr: nextUtr() }, { id: cancelledId });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('This booking was cancelled');
    });

    it('returns 409 when its hold has already expired', async () => {
      const expiredId = await insertBooking({ userId: sessions.userId, eventId, status: 'expired' });

      const res = await pay({ utr: nextUtr() }, { id: expiredId });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('The payment window has closed. Please book again');
    });

    it('returns 409 when the hold ran out but was not yet released, and releases it now', async () => {
      const overdueEvent = await insertEvent({ seatsAvailable: 8 });
      const overdueId = await insertBooking({
        userId: sessions.userId,
        eventId: overdueEvent,
        tickets: 2,
        status: 'pending_payment',
        expiresAt: new Date(Date.now() - 1000),
      });

      const res = await pay({ utr: nextUtr() }, { id: overdueId });

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('The payment window has closed. Please book again');
      expect((await getBookingRow(overdueId)).status).toBe('expired');
      expect(await getSeats(overdueEvent)).toBe(10);
    });
  });

  describe('by someone other than the booking\'s owner', () => {
    it('returns 403 for another user and keeps the booking awaiting payment', async () => {
      const other = await registerUser(app, { email: 'other@example.com' });
      const { accessToken } = await loginUser(app, other);

      const res = await pay({ utr: nextUtr() }, { auth: `Bearer ${accessToken}` });

      expect(res.status).toBe(403);
      expect(res.body.error.message).toBe('You can only pay for your own bookings');
      expect((await getBookingRow(bookingId)).status).toBe('pending_payment');
    });

    it('returns 403 for an admin too', async () => {
      expect((await pay({ utr: nextUtr() }, { auth: sessions.adminAuth })).status).toBe(403);
    });
  });

  it.each([['an id that does not exist', 999999], ['a non-numeric id', 'abc']])(
    'returns 404 for %s',
    async (_case, id) => {
      const res = await pay({ utr: nextUtr() }, { id });

      expect(res.status).toBe(404);
      expect(res.body.error.message).toBe('Booking not found');
    },
  );

  it('returns 401 when not signed in', async () => {
    expect((await pay({ utr: nextUtr() }, { auth: null })).status).toBe(401);
  });
});
