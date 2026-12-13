/**
 * DELETE /api/events/:id (admin only)
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { db, resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { insertEvent } = require('../helpers/events');
const { insertBooking } = require('../helpers/bookings');

const app = createApp();
let sessions;
let eventId;

function deleteEvent(id, auth = sessions.adminAuth) {
  const req = request(app).delete(`/api/events/${id}`);
  return auth ? req.set('Authorization', auth) : req;
}

async function eventExists(id) {
  const { rowCount } = await db.query('SELECT 1 FROM events WHERE id = $1', [id]);
  return rowCount === 1;
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  eventId = await insertEvent();
});

afterAll(closeDatabase);

describe('DELETE /api/events/:id', () => {
  it('deletes the event and returns 204', async () => {
    const res = await deleteEvent(eventId);

    expect(res.status).toBe(204);
    expect(await eventExists(eventId)).toBe(false);
  });

  it('removes the event\'s bookings with it', async () => {
    await insertBooking({ userId: sessions.userId, eventId });

    await deleteEvent(eventId).expect(204);

    const { rowCount } = await db.query('SELECT 1 FROM bookings WHERE event_id = $1', [eventId]);
    expect(rowCount).toBe(0);
  });

  it('returns 404 for an event that does not exist, including one already deleted', async () => {
    await deleteEvent(eventId).expect(204);

    const res = await deleteEvent(eventId);

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Event not found');
  });

  it('returns 404 for a non-numeric id', async () => {
    expect((await deleteEvent('abc')).status).toBe(404);
  });

  it('returns 401 when not signed in', async () => {
    expect((await deleteEvent(eventId, null)).status).toBe(401);
    expect(await eventExists(eventId)).toBe(true);
  });

  it('returns 403 for a regular user and deletes nothing', async () => {
    expect((await deleteEvent(eventId, sessions.userAuth)).status).toBe(403);
    expect(await eventExists(eventId)).toBe(true);
  });
});
