/**
 * Event business logic: no HTTP and no SQL here.
 */
const eventRepository = require('../repositories/event.repository');
const {
  validateCreateEvent,
  validateUpdateEvent,
  validateSearchQuery,
  validateEventPeriod,
  parseEventId,
  ENDS_BEFORE_START_MESSAGE,
} = require('../validators/event.validator');
const { validateSeatsToAdd } = require('../validators/booking.validator');
const { ConflictError, NotFoundError, ValidationError } = require('../utils/errors');

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const ENDS_AFTER_STARTS_CHECK = 'events_ends_after_starts_check';

function duplicateCodeError(code) {
  return new ConflictError(`An event with code ${code} already exists`);
}

/**
 * Runs a write and turns database rule violations into client errors:
 * - a duplicate event code becomes a 409. The unique index is the single source
 *   of truth, so two admins saving the same code at once cannot both succeed.
 * - an end time not after the start becomes a 400 on endsAt. This catches an
 *   update that moves only one of the two times past the stored other one.
 */
async function withEventRules(fields, write) {
  try {
    return await write();
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION && fields.eventCode) throw duplicateCodeError(fields.eventCode);
    if (error.code === CHECK_VIOLATION && error.constraint === ENDS_AFTER_STARTS_CHECK) {
      throw new ValidationError({ endsAt: ENDS_BEFORE_START_MESSAGE });
    }
    throw error;
  }
}

/** Creates an event. @throws {ValidationError} {ConflictError} */
async function createEvent(input, createdBy) {
  const fields = validateCreateEvent(input);
  return withEventRules(fields, () => eventRepository.create(fields, createdBy));
}

/** All upcoming events, soonest first. */
function listUpcomingEvents() {
  return eventRepository.findUpcoming();
}

/** Upcoming events matching the query filters. @throws {ValidationError} */
function searchEvents(query) {
  return eventRepository.findUpcoming(validateSearchQuery(query));
}

/** Admin: upcoming or past events with tickets sold, confirmed bookings and revenue. @throws {ValidationError} */
function listEventsWithSales(query) {
  return eventRepository.findWithSales(validateEventPeriod(query));
}

/** Updates the fields sent. @throws {NotFoundError} {ValidationError} {ConflictError} */
async function updateEvent(idParam, input) {
  const id = parseEventId(idParam);
  const fields = validateUpdateEvent(input);

  const event = await withEventRules(fields, () => eventRepository.update(id, fields));
  if (!event) throw new NotFoundError('Event not found');
  return event;
}

/** Adds seats to an event in one atomic update. @throws {NotFoundError} {ValidationError} */
async function addSeats(idParam, input) {
  const id = parseEventId(idParam);
  const seats = validateSeatsToAdd(input);

  const event = await eventRepository.changeSeats(id, seats);
  if (!event) throw new NotFoundError('Event not found');
  return event;
}

/** Deletes an event and its bookings. @throws {NotFoundError} */
async function deleteEvent(idParam) {
  const id = parseEventId(idParam);
  if (!(await eventRepository.remove(id))) throw new NotFoundError('Event not found');
}

module.exports = { createEvent, listUpcomingEvents, searchEvents, listEventsWithSales, updateEvent, addSeats, deleteEvent };
