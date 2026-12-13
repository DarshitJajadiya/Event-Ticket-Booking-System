/**
 * HTTP layer for events: reads the request, calls the service, shapes the response.
 */
const eventService = require('../services/event.service');

async function create(req, res) {
  const event = await eventService.createEvent(req.body, req.user.id);
  res.status(201).json({ event });
}

async function list(req, res) {
  const events = await eventService.listUpcomingEvents();
  res.json({ events });
}

async function search(req, res) {
  const events = await eventService.searchEvents(req.query);
  res.json({ events });
}

/** Admin: events with their sales figures, ?when=upcoming|past. */
async function listWithSales(req, res) {
  const events = await eventService.listEventsWithSales(req.query);
  res.json({ events });
}

async function update(req, res) {
  const event = await eventService.updateEvent(req.params.id, req.body);
  res.json({ event });
}

async function addSeats(req, res) {
  const event = await eventService.addSeats(req.params.id, req.body);
  res.json({ event });
}

async function remove(req, res) {
  await eventService.deleteEvent(req.params.id);
  res.status(204).end();
}

module.exports = { create, list, search, listWithSales, update, addSeats, remove };
