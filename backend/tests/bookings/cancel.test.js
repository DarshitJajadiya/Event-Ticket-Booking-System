/**
 * POST /api/bookings/:id/cancel (only the user who made the booking)
 */
const { createApp } = require('../../src/app');
const { db, resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions, registerUser, loginUser } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');
const { bookTickets, bookAndPay, cancelBooking, insertBooking, getSeats } = require('../helpers/bookings');

const app = createApp();
let sessions;
let eventId;
let bookingId;

function cancel(id = bookingId, auth = sessions.userAuth) {
  return cancelBooking(app, id, auth);
}

async function getBookingRow(id) {
  const { rows } = await db.query('SELECT status, cancelled_at FROM bookings WHERE id = $1', [id]);
  return rows[0];
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  eventId = await insertEvent({ seatsAvailable: 10 });
  bookingId = (await bookAndPay(app, eventId, 4, sessions.userAuth)).id;
});

afterAll(closeDatabase);

describe('POST /api/bookings/:id/cancel', () => {
  describe('by the user who made the booking, before the event', () => {
    it('marks the booking cancelled and returns 200 with it', async () => {
      const res = await cancel();

      expect(res.status).toBe(200);
      expect(res.body.booking).toMatchObject({
        id: bookingId,
        status: 'cancelled',
        cancelledAt: expect.any(String),
        canCancel: false,
      });
      expect((await getBookingRow(bookingId)).status).toBe('cancelled');
    });

    it('returns the booking\'s tickets to the seats available', async () => {
      expect(await getSeats(eventId)).toBe(6);

      await cancel().expect(200);

      expect(await getSeats(eventId)).toBe(10);
    });
  });

  describe('a booking awaiting payment', () => {
    it('can be cancelled, which returns its held seats', async () => {
      const otherEvent = await insertEvent({ seatsAvailable: 10 });
      const held = await bookTickets(app, otherEvent, { tickets: 3 }, sessions.userAuth).expect(201);

      const res = await cancel(held.body.booking.id);

      expect(res.status).toBe(200);
      expect(res.body.booking).toMatchObject({ status: 'cancelled', canPay: false, canCancel: false });
      expect(await getSeats(otherEvent)).toBe(10);
    });
  });

  describe('a booking whose payment window has closed', () => {
    it('returns 409, because its seats were already returned', async () => {
      const expiredId = await insertBooking({ userId: sessions.userId, eventId, status: 'expired' });

      const res = await cancel(expiredId);

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('This booking has expired');
      expect(await getSeats(eventId)).toBe(6);
    });
  });

  describe('a booking that is already cancelled', () => {
    it('cannot be cancelled twice: returns 409 and returns the seats only once', async () => {
      await cancel().expect(200);

      const res = await cancel();

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('This booking is already cancelled');
      expect(await getSeats(eventId)).toBe(10);
    });

    it('returns the seats only once when two cancellations arrive at the same time', async () => {
      const responses = await Promise.all([cancel(), cancel()]);

      expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
      expect(await getSeats(eventId)).toBe(10);
    });
  });

  describe('when the event has already started', () => {
    it('returns 409 and keeps the booking confirmed', async () => {
      const pastEventId = await insertEvent({ startsAt: daysFromNow(-1), seatsAvailable: 0 });
      const pastBookingId = await insertBooking({ userId: sessions.userId, eventId: pastEventId });

      const res = await cancel(pastBookingId);

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe(
        'This event has already started, so the booking can no longer be cancelled',
      );
      expect((await getBookingRow(pastBookingId)).status).toBe('confirmed');
      expect(await getSeats(pastEventId)).toBe(0);
    });
  });

  describe('by someone other than the booking\'s owner', () => {
    it('returns 403 for another user and changes nothing', async () => {
      const other = await registerUser(app, { email: 'other@example.com' });
      const { accessToken } = await loginUser(app, other);

      const res = await cancel(bookingId, `Bearer ${accessToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.message).toBe('You can only cancel your own bookings');
      expect((await getBookingRow(bookingId)).status).toBe('confirmed');
      expect(await getSeats(eventId)).toBe(6);
    });

    it('returns 403 for an admin too', async () => {
      expect((await cancel(bookingId, sessions.adminAuth)).status).toBe(403);
    });
  });

  it.each([['an id that does not exist', 999999], ['a non-numeric id', 'abc']])(
    'returns 404 for %s',
    async (_case, id) => {
      const res = await cancel(id);

      expect(res.status).toBe(404);
      expect(res.body.error.message).toBe('Booking not found');
    },
  );

  it('returns 401 when not signed in', async () => {
    expect((await cancel(bookingId, null)).status).toBe(401);
  });
});
