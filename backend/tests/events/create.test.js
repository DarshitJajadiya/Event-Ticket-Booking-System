/**
 * POST /api/events (admin only)
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { db, resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { eventPayload, daysFromNow } = require('../helpers/events');

const app = createApp();
let sessions;

function createEvent(body, auth = sessions.adminAuth) {
  const req = request(app).post('/api/events').send(body);
  return auth ? req.set('Authorization', auth) : req;
}

async function countEvents() {
  const { rows } = await db.query('SELECT COUNT(*)::int AS count FROM events');
  return rows[0].count;
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
});

afterAll(closeDatabase);

const SAME_MOMENT = daysFromNow(10);

describe('POST /api/events', () => {
  describe('as an admin with valid details', () => {
    it('creates the event and returns 201 with all its fields', async () => {
      const body = eventPayload({ eventCode: 'ROCK-2027' });

      const res = await createEvent(body);

      expect(res.status).toBe(201);
      expect(res.body.event).toEqual({
        id: expect.any(Number),
        eventCode: 'ROCK-2027',
        name: 'Rock Night',
        venue: 'City Arena',
        category: 'concert',
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        ticketPrice: 499.5,
        seatsAvailable: 100,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('records which admin created the event', async () => {
      const res = await createEvent(eventPayload());

      const { rows } = await db.query('SELECT created_by FROM events WHERE id = $1', [res.body.event.id]);
      expect(rows[0].created_by).toBe(sessions.adminId);
    });

    it('trims text fields and stores the event code in upper case', async () => {
      const res = await createEvent(
        eventPayload({ eventCode: '  rock-2027 ', name: '  Rock Night ', venue: ' City Arena  ' }),
      );

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({ eventCode: 'ROCK-2027', name: 'Rock Night', venue: 'City Arena' });
    });

    it('allows free events and events created with no seats yet', async () => {
      const res = await createEvent(eventPayload({ ticketPrice: 0, seatsAvailable: 0 }));

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({ ticketPrice: 0, seatsAvailable: 0 });
    });
  });

  describe('with an event code that already exists', () => {
    it('rejects it with 409, ignoring letter case, and creates nothing', async () => {
      await createEvent(eventPayload({ eventCode: 'ROCK-2027' })).expect(201);

      const res = await createEvent(eventPayload({ eventCode: 'rock-2027' }));

      expect(res.status).toBe(409);
      expect(res.body.error.message).toBe('An event with code ROCK-2027 already exists');
      expect(await countEvents()).toBe(1);
    });
  });

  describe('with invalid details', () => {
    it.each([
      ['eventCode is missing', { eventCode: undefined }, 'eventCode'],
      ['eventCode has spaces inside', { eventCode: 'ROCK 2027' }, 'eventCode'],
      ['eventCode is too long', { eventCode: 'A'.repeat(33) }, 'eventCode'],
      ['name is missing', { name: undefined }, 'name'],
      ['name is blank', { name: '   ' }, 'name'],
      ['name is too long', { name: 'a'.repeat(151) }, 'name'],
      ['venue is missing', { venue: undefined }, 'venue'],
      ['venue is too long', { venue: 'a'.repeat(151) }, 'venue'],
      ['category is missing', { category: undefined }, 'category'],
      ['category is unknown', { category: 'karaoke' }, 'category'],
      ['startsAt is missing', { startsAt: undefined }, 'startsAt'],
      ['startsAt is not a date', { startsAt: 'next friday' }, 'startsAt'],
      ['startsAt is in the past', { startsAt: daysFromNow(-1) }, 'startsAt'],
      ['endsAt is missing', { endsAt: undefined }, 'endsAt'],
      ['endsAt is not a date', { endsAt: 'next saturday' }, 'endsAt'],
      ['endsAt is a date without a time', { endsAt: '2099-01-01' }, 'endsAt'],
      ['endsAt is before startsAt', { startsAt: daysFromNow(10), endsAt: daysFromNow(9) }, 'endsAt'],
      ['endsAt equals startsAt', { startsAt: SAME_MOMENT, endsAt: SAME_MOMENT }, 'endsAt'],
      ['ticketPrice is missing', { ticketPrice: undefined }, 'ticketPrice'],
      ['ticketPrice is negative', { ticketPrice: -1 }, 'ticketPrice'],
      ['ticketPrice is a string', { ticketPrice: '499' }, 'ticketPrice'],
      ['ticketPrice has more than 2 decimals', { ticketPrice: 10.555 }, 'ticketPrice'],
      ['seatsAvailable is missing', { seatsAvailable: undefined }, 'seatsAvailable'],
      ['seatsAvailable is negative', { seatsAvailable: -5 }, 'seatsAvailable'],
      ['seatsAvailable is not a whole number', { seatsAvailable: 1.5 }, 'seatsAvailable'],
      ['seatsAvailable is a string', { seatsAvailable: '100' }, 'seatsAvailable'],
    ])('returns 400 when %s', async (_case, override, field) => {
      const res = await createEvent(eventPayload(override));

      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Validation failed');
      expect(res.body.error.details).toHaveProperty(field);
      expect(await countEvents()).toBe(0);
    });

    it('reports every invalid field at once', async () => {
      const res = await createEvent({});

      expect(res.status).toBe(400);
      expect(Object.keys(res.body.error.details).sort()).toEqual(
        ['category', 'endsAt', 'eventCode', 'name', 'seatsAvailable', 'startsAt', 'ticketPrice', 'venue'],
      );
    });
  });

  describe('without admin rights', () => {
    it('returns 401 when not signed in', async () => {
      const res = await createEvent(eventPayload(), null);

      expect(res.status).toBe(401);
      expect(await countEvents()).toBe(0);
    });

    it('returns 403 for a regular user', async () => {
      const res = await createEvent(eventPayload(), sessions.userAuth);

      expect(res.status).toBe(403);
      expect(await countEvents()).toBe(0);
    });
  });
});
