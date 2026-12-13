/**
 * Booking business rules.
 *
 * Booking is a simulated UPI payment in two steps:
 *   1. bookTickets holds the seats for a short time (status pending_payment).
 *   2. payBooking records the UTR the user entered and confirms the booking.
 * A hold that is not paid in time expires and its seats go back on sale.
 * Bookings for free events need no payment and are confirmed at once.
 * A booking gets its ticket code, the code on its QR code, when confirmed.
 * The UTR is checked for shape and reuse only: there is no payment gateway.
 *
 * Every change runs in one transaction that locks the event row first and
 * then the booking row. The fixed order means concurrent requests cannot
 * oversell seats, return the same seats twice, or deadlock each other.
 */
const config = require('../config/env');
const { withTransaction } = require('../db/transaction');
const bookingRepository = require('../repositories/booking.repository');
const eventRepository = require('../repositories/event.repository');
const userRepository = require('../repositories/user.repository');
const { queueEmail } = require('./email.service');
const { bookingConfirmedEmail } = require('../emails/bookingConfirmed');
const { generateTicketCode } = require('../utils/ticketCode');
const { parseEventId } = require('../validators/event.validator');
const { validateTicketCount, validateUpiId, validateUtr, parseBookingId } = require('../validators/booking.validator');
const { ValidationError, ConflictError, ForbiddenError, NotFoundError } = require('../utils/errors');

const ADMIN_BOOKING_MESSAGE = 'Admins manage events and cannot book tickets';
const BOOKING_NOT_FOUND_MESSAGE = 'Booking not found';
const PAYMENT_WINDOW_CLOSED_MESSAGE = 'The payment window has closed. Please book again';
const UNIQUE_VIOLATION = '23505';

function seatsLeftMessage(seats) {
  if (seats === 0) return 'This event is sold out';
  return `Only ${seats} ${seats === 1 ? 'seat' : 'seats'} available`;
}

/**
 * Expires the event's holds whose time has run out and returns their seats.
 * Call with the event row locked.
 * @returns {Promise<{ count: number, tickets: number }>}
 */
async function releaseOverdueHolds(eventId, client) {
  const released = await bookingRepository.expireOverdueHolds(eventId, client);
  if (released.tickets > 0) await eventRepository.changeSeats(eventId, released.tickets, client);
  return released;
}

/**
 * Expires every hold whose time has run out and returns its seats, one event
 * per transaction. Run regularly by a background job, and before reads that
 * show booking statuses.
 * @returns {Promise<number>} how many holds expired
 */
async function expireStaleHolds() {
  let expired = 0;
  for (const eventId of await bookingRepository.findEventIdsWithOverdueHolds()) {
    expired += await withTransaction(async (client) => {
      if (!(await eventRepository.lockById(eventId, client))) return 0;
      return (await releaseOverdueHolds(eventId, client)).count;
    });
  }
  return expired;
}

/** Queues the "booking confirmed" email to the user who made the booking. */
async function queueConfirmationEmail(bookingId, userId, client) {
  const booking = await bookingRepository.findById(bookingId, client);
  const user = await userRepository.findById(userId);
  await queueEmail(bookingConfirmedEmail(booking, user, { appUrl: config.appUrl }), client);
  return booking;
}

/**
 * Starts a booking for an upcoming event: holds the seats for the user, who
 * pays by UPI and then confirms with payBooking. A free event is booked and
 * confirmed at once, with no UPI ID. Only regular users book: admins run
 * events, and their bookings would distort the sales figures.
 * @param {{ id: number, role: string }} user the signed-in user
 * @param {{ tickets, upiId }} body upiId is the UPI ID the user pays from (paid events only)
 * @returns the booking, awaiting payment (or confirmed, for a free event)
 * @throws {ForbiddenError} the user is an admin
 * @throws {NotFoundError} unknown event
 * @throws {ValidationError} bad ticket count or UPI ID, or more tickets than seats available
 * @throws {ConflictError} the event has already started, or the user already holds seats for it
 */
async function bookTickets(eventIdParam, user, body) {
  if (user.role === 'admin') throw new ForbiddenError(ADMIN_BOOKING_MESSAGE);
  const userId = user.id;
  const eventId = parseEventId(eventIdParam);
  const tickets = validateTicketCount(body);

  return withTransaction(async (client) => {
    const event = await eventRepository.lockById(eventId, client);
    if (!event) throw new NotFoundError('Event not found');
    const free = event.ticketPrice === 0;
    const payerUpiId = free ? null : validateUpiId(body);

    if (event.startsAt <= new Date()) {
      throw new ConflictError('This event has already started and can no longer be booked');
    }

    // Seats held by unpaid bookings whose time ran out are on sale again.
    const released = await releaseOverdueHolds(eventId, client);
    const seatsAvailable = event.seatsAvailable + released.tickets;

    if (await bookingRepository.hasHold(userId, eventId, client)) {
      throw new ConflictError(
        'You already have a booking awaiting payment for this event. Pay for it or cancel it first',
      );
    }
    if (tickets > seatsAvailable) {
      throw new ValidationError({ tickets: seatsLeftMessage(seatsAvailable) });
    }

    await eventRepository.changeSeats(eventId, -tickets, client);
    if (free) {
      const bookingId = await bookingRepository.createConfirmed(
        { userId, eventId, tickets, ticketCode: generateTicketCode() },
        client,
      );
      return queueConfirmationEmail(bookingId, userId, client);
    }
    const bookingId = await bookingRepository.createHold(
      { userId, eventId, tickets, payerUpiId, holdMinutes: config.payments.holdMinutes },
      client,
    );
    return bookingRepository.findById(bookingId, client);
  });
}

/**
 * Runs `work(booking, client)` in a transaction with the booking's event and
 * then the booking locked (the order every booking change uses).
 * @throws {NotFoundError} unknown booking
 */
function withLockedBooking(bookingId, work) {
  return withTransaction(async (client) => {
    const eventId = await bookingRepository.findEventId(bookingId, client);
    if (!eventId) throw new NotFoundError(BOOKING_NOT_FOUND_MESSAGE);
    await eventRepository.lockById(eventId, client);

    const booking = await bookingRepository.lockById(bookingId, client);
    if (!booking) throw new NotFoundError(BOOKING_NOT_FOUND_MESSAGE);
    return work(booking, client);
  });
}

/**
 * Confirms a booking awaiting payment with the UTR (or transaction ID) of the
 * user's UPI payment, issues its ticket code, and queues a confirmation email.
 * @returns the confirmed booking
 * @throws {ValidationError} bad UTR
 * @throws {NotFoundError} unknown booking
 * @throws {ForbiddenError} the booking belongs to someone else
 * @throws {ConflictError} already paid, cancelled or expired, or the UTR was used before
 */
async function payBooking(bookingIdParam, userId, body) {
  const bookingId = parseBookingId(bookingIdParam);
  const utr = validateUtr(body);

  const outcome = await withLockedBooking(bookingId, async (booking, client) => {
    if (booking.userId !== userId) throw new ForbiddenError('You can only pay for your own bookings');
    if (booking.status === 'confirmed') throw new ConflictError('This booking is already paid');
    if (booking.status === 'cancelled') throw new ConflictError('This booking was cancelled');
    if (booking.status === 'expired') throw new ConflictError(PAYMENT_WINDOW_CLOSED_MESSAGE);

    if (booking.expiresAt <= new Date()) {
      // Not yet released by the background job: release it now. Committed,
      // so the error is reported after the transaction ends.
      await releaseOverdueHolds(booking.eventId, client);
      return { windowClosed: true };
    }

    try {
      await bookingRepository.markPaid(bookingId, { utr, ticketCode: generateTicketCode() }, client);
    } catch (error) {
      if (error.code === UNIQUE_VIOLATION && error.constraint === 'bookings_utr_unique') {
        throw new ConflictError('This UTR has already been used for another booking');
      }
      throw error;
    }

    return { booking: await queueConfirmationEmail(bookingId, userId, client) };
  });

  if (outcome.windowClosed) throw new ConflictError(PAYMENT_WINDOW_CLOSED_MESSAGE);
  return outcome.booking;
}

/** The user's bookings, newest first, with holds that ran out shown as expired. */
async function listUserBookings(userId) {
  await expireStaleHolds();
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
 * Cancels a booking, paid or awaiting payment, and returns its seats to the event.
 * @throws {NotFoundError} unknown booking
 * @throws {ForbiddenError} the booking belongs to someone else
 * @throws {ConflictError} already cancelled or expired, or the event has already started
 */
async function cancelBooking(bookingIdParam, userId) {
  const bookingId = parseBookingId(bookingIdParam);

  return withLockedBooking(bookingId, async (booking, client) => {
    if (booking.userId !== userId) throw new ForbiddenError('You can only cancel your own bookings');
    if (booking.status === 'cancelled') throw new ConflictError('This booking is already cancelled');
    if (booking.status === 'expired') throw new ConflictError('This booking has expired');
    if (booking.eventStartsAt <= new Date()) {
      throw new ConflictError('This event has already started, so the booking can no longer be cancelled');
    }

    await bookingRepository.markCancelled(bookingId, client);
    await eventRepository.changeSeats(booking.eventId, booking.tickets, client);
    return bookingRepository.findById(bookingId, client);
  });
}

module.exports = {
  bookTickets,
  payBooking,
  expireStaleHolds,
  listUserBookings,
  listEventBookings,
  cancelBooking,
};
