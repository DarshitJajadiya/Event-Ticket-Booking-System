/**
 * Read-only views for the admin console that span events and bookings.
 */
const bookingRepository = require('../repositories/booking.repository');
const eventRepository = require('../repositories/event.repository');
const { validateBookingFilters } = require('../validators/booking.validator');

/** Headline figures: events by period, and sales over every confirmed booking. */
async function getSummary() {
  const [events, sales] = await Promise.all([eventRepository.countByPeriod(), bookingRepository.salesTotals()]);
  return { upcomingEvents: events.upcoming, pastEvents: events.past, ...sales };
}

/** Every booking, newest first, optionally filtered by status and a search. @throws {ValidationError} */
function listBookings(query) {
  return bookingRepository.findAll(validateBookingFilters(query));
}

module.exports = { getSummary, listBookings };
