/**
 * GET /api/events/search (any signed-in user)
 *
 * Filters: q (part of the name or the venue), name, venue (partial,
 * case-insensitive), category, from/to (date range on the start time),
 * minPrice/maxPrice. Filters combine with AND and only upcoming events are
 * searched.
 */
const request = require('supertest');
const { createApp } = require('../../src/app');
const { resetDatabase, closeDatabase } = require('../helpers/db');
const { createSessions } = require('../helpers/auth');
const { insertEvent, daysFromNow } = require('../helpers/events');

const app = createApp();
let sessions;

/** YYYY-MM-DD for a date `days` from now (UTC). */
function dateOnly(days) {
  return daysFromNow(days).slice(0, 10);
}

function search(query, auth = sessions.userAuth) {
  const req = request(app).get('/api/events/search').query(query);
  return auth ? req.set('Authorization', auth) : req;
}

async function searchNames(query) {
  const res = await search(query);
  expect(res.status).toBe(200);
  return res.body.events.map((event) => event.name);
}

beforeEach(async () => {
  await resetDatabase();
  sessions = await createSessions(app);
  await insertEvent({ name: 'Rock Night', venue: 'City Arena', category: 'concert', startsAt: daysFromNow(10), ticketPrice: 500 });
  await insertEvent({ name: 'Tech Summit', venue: 'Convention Centre', category: 'conference', startsAt: daysFromNow(20), ticketPrice: 1500 });
  await insertEvent({ name: 'Cricket Final', venue: 'City Stadium', category: 'sports', startsAt: daysFromNow(30), ticketPrice: 800 });
  await insertEvent({ name: 'Old Rock Show', venue: 'City Arena', category: 'concert', startsAt: daysFromNow(-1), ticketPrice: 300 });
});

afterAll(closeDatabase);

describe('GET /api/events/search', () => {
  it('returns every upcoming event, soonest first, when no filters are given', async () => {
    expect(await searchNames({})).toEqual(['Rock Night', 'Tech Summit', 'Cricket Final']);
  });

  it('matches part of the name, ignoring letter case, and skips past events', async () => {
    expect(await searchNames({ name: 'ROCK' })).toEqual(['Rock Night']);
  });

  it('matches part of the venue', async () => {
    expect(await searchNames({ venue: 'city' })).toEqual(['Rock Night', 'Cricket Final']);
  });

  describe('q: one search box for the event name or the venue', () => {
    it('matches part of the event name, ignoring letter case', async () => {
      expect(await searchNames({ q: 'SUMMIT' })).toEqual(['Tech Summit']);
    });

    it('matches part of the venue', async () => {
      expect(await searchNames({ q: 'stadium' })).toEqual(['Cricket Final']);
    });

    it('returns events matching either the name or the venue', async () => {
      await insertEvent({ name: 'City Lights Gala', venue: 'Grand Hall', category: 'other', startsAt: daysFromNow(40) });

      expect(await searchNames({ q: 'city' })).toEqual(['Rock Night', 'Cricket Final', 'City Lights Gala']);
    });

    it('combines with the other filters', async () => {
      expect(await searchNames({ q: 'city', category: 'concert' })).toEqual(['Rock Night']);
      expect(await searchNames({ q: 'city', maxPrice: 600 })).toEqual(['Rock Night']);
    });

    it('ignores a blank search', async () => {
      expect(await searchNames({ q: '   ' })).toEqual(['Rock Night', 'Tech Summit', 'Cricket Final']);
    });

    it('treats % and _ as plain characters, not wildcards', async () => {
      expect(await searchNames({ q: '%' })).toEqual([]);
      expect(await searchNames({ q: '_' })).toEqual([]);
    });
  });

  it('filters by category', async () => {
    expect(await searchNames({ category: 'conference' })).toEqual(['Tech Summit']);
  });

  it('filters by a date range on the start time', async () => {
    expect(await searchNames({ from: daysFromNow(15), to: daysFromNow(25) })).toEqual(['Tech Summit']);
  });

  it('includes the whole day when "to" is a date without a time', async () => {
    expect(await searchNames({ to: dateOnly(10) })).toEqual(['Rock Night']);
  });

  it('filters by a price range, inclusive at both ends', async () => {
    expect(await searchNames({ minPrice: 800, maxPrice: 1500 })).toEqual(['Tech Summit', 'Cricket Final']);
  });

  it('combines filters', async () => {
    expect(await searchNames({ venue: 'city', category: 'sports' })).toEqual(['Cricket Final']);
  });

  it('treats % and _ in the name as plain characters, not wildcards', async () => {
    await insertEvent({ name: '100% Comedy', category: 'comedy', startsAt: daysFromNow(5) });

    expect(await searchNames({ name: '%' })).toEqual(['100% Comedy']);
    expect(await searchNames({ name: '_' })).toEqual([]);
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await searchNames({ name: 'ballet' })).toEqual([]);
  });

  it.each([
    ['q is longer than 100 characters', { q: 'x'.repeat(101) }, 'q'],
    ['category is unknown', { category: 'karaoke' }, 'category'],
    ['from is not a date', { from: 'yesterday' }, 'from'],
    ['to is not a date', { to: '2027-13-45' }, 'to'],
    ['from is after to', { from: daysFromNow(20), to: daysFromNow(10) }, 'to'],
    ['minPrice is not a number', { minPrice: 'cheap' }, 'minPrice'],
    ['minPrice is negative', { minPrice: -1 }, 'minPrice'],
    ['maxPrice is not a number', { maxPrice: '1e' }, 'maxPrice'],
    ['minPrice is above maxPrice', { minPrice: 1000, maxPrice: 500 }, 'maxPrice'],
  ])('returns 400 when %s', async (_case, query, field) => {
    const res = await search(query);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty(field);
  });

  it('returns 401 when not signed in', async () => {
    const res = await search({}, null);

    expect(res.status).toBe(401);
  });
});
