/**
 * Booking business rules. Booking and cancelling each run in one transaction
 * that locks the affected row first, so concurrent requests cannot oversell
 * seats or return the same tickets twice.
 */
const { withTransaction } = require('../db/transaction');
const bookingRepository = require('../repositories/booking.repository');
const eventRepository = require('../repositories/event.repository');
const { parseEventId } = require('../validators/event.validator');
const { validateTicketCount, parseBookingId } = require('../validators/booking.validator');
const { ValidationError, ConflictError, ForbiddenError, NotFoundError } = require('../utils/errors');

const ADMIN_BOOKING_MESSAGE = 'Admins manage events and cannot book tickets';

function seatsLeftMessage(seats) {
  if (seats === 0) return 'This event is sold out';
  return `Only ${seats} ${seats === 1 ? 'seat' : 'seats'} available`;
}

/**
 * Books tickets for an upcoming event. Only regular users book: admins run
 * events, and their bookings would distort the sales figures.
 * @param {{ id: number, role: string }} user the signed-in user
 * @throws {ForbiddenError} the user is an admin
 * @throws {NotFoundError} unknown event
 * @throws {ValidationError} bad ticket count, or more tickets than seats available
 * @throws {ConflictError} the event has already started
 */
async function bookTickets(eventIdParam, user, body) {
  if (user.role === 'admin') throw new ForbiddenError(ADMIN_BOOKING_MESSAGE);
  const userId = user.id;
  const eventId = parseEventId(eventIdParam);
  const tickets = validateTicketCount(body);

  return withTransaction(async (client) => {
    const event = await eventRepository.lockById(eventId, client);
    if (!event) throw new NotFoundError('Event not found');

    if (event.startsAt <= new Date()) {
      throw new ConflictError('This event has already started and can no longer be booked');
    }
    if (tickets > event.seatsAvailable) {
      throw new ValidationError({ tickets: seatsLeftMessage(event.seatsAvailable) });
    }

    await eventRepository.changeSeats(eventId, -tickets, client);
    const bookingId = await bookingRepository.create({ userId, eventId, tickets }, client);
    return bookingRepository.findById(bookingId, client);
  });
}

/** The user's bookings, newest first. */
function listUserBookings(userId) {
  return bookingRepository.findByUser(userId);
}

/**
 * An event and everyone's bookings for it, newest first. Works for past
 * events too, so the admin keeps the record after an event has run.
 * @throws {NotFoundError} unknown event
 */
async function listEventBookings(eventIdParam) {
  const eventId = parseEventId(eventIdParam);
  const event = await eventRepository.findById(eventId);
  if (!event) throw new NotFoundError('Event not found');
  return { event, bookings: await bookingRepository.findByEvent(eventId) };
}

/**
 * Cancels a booking and returns its tickets to the event.
 * @throws {NotFoundError} unknown booking
 * @throws {ForbiddenError} the booking belongs to someone else
 * @throws {ConflictError} already cancelled, or the event has already started
 */
async function cancelBooking(bookingIdParam, userId) {
  const bookingId = parseBookingId(bookingIdParam);

  return withTransaction(async (client) => {
    const booking = await bookingRepository.lockById(bookingId, client);
    if (!booking) throw new NotFoundError('Booking not found');

    if (booking.userId !== userId) throw new ForbiddenError('You can only cancel your own bookings');
    if (booking.status === 'cancelled') throw new ConflictError('This booking is already cancelled');
    if (booking.eventStartsAt <= new Date()) {
      throw new ConflictError('This event has already started, so the booking can no longer be cancelled');
    }

    await bookingRepository.markCancelled(bookingId, client);
    await eventRepository.changeSeats(booking.eventId, booking.tickets, client);
    return bookingRepository.findById(bookingId, client);
  });
}

module.exports = { bookTickets, listUserBookings, listEventBookings, cancelBooking };
