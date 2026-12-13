/**
 * Schema tests: verify that the migrations produce the tables and the
 * database-level guarantees the business rules depend on.
 *
 * Each test runs inside a transaction that is rolled back afterwards, so
 * tests never leave rows behind and can run in any order.
 */
const { createPool } = require('../../src/db/pool');
const { runMigrations } = require('../../src/db/migrator');

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const FOREIGN_KEY_VIOLATION = '23503';
const NOT_NULL_VIOLATION = '23502';

let pool;
let client;

beforeAll(() => {
  pool = createPool();
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  client = await pool.connect();
  await client.query('BEGIN');
});

afterEach(async () => {
  await client.query('ROLLBACK');
  client.release();
});

/** Inserts a user and returns its id. */
async function insertUser(overrides = {}) {
  const user = {
    name: 'Test User',
    email: `user-${Date.now()}-${Math.random()}@example.com`,
    password_hash: 'hashed-password',
    ...overrides,
  };
  const columns = Object.keys(user);
  const placeholders = columns.map((_, i) => `$${i + 1}`);
  const { rows } = await client.query(
    `INSERT INTO users (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
    Object.values(user),
  );
  return rows[0];
}

/** Inserts an event and returns it. */
async function insertEvent(overrides = {}) {
  const event = {
    event_code: `EVT-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'concert',
    starts_at: '2099-01-01T19:00:00Z',
    ends_at: '2099-01-01T22:00:00Z',
    ticket_price: '499.00',
    seats_available: 100,
    ...overrides,
  };
  const columns = Object.keys(event);
  const placeholders = columns.map((_, i) => `$${i + 1}`);
  const { rows } = await client.query(
    `INSERT INTO events (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
    Object.values(event),
  );
  return rows[0];
}

/** Inserts a booking and returns it. */
async function insertBooking(overrides = {}) {
  const booking = { tickets: 2, total_price: '998.00', ...overrides };
  const columns = Object.keys(booking);
  const placeholders = columns.map((_, i) => `$${i + 1}`);
  const { rows } = await client.query(
    `INSERT INTO bookings (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
    Object.values(booking),
  );
  return rows[0];
}

describe('migrations', () => {
  it('creates the users, events and bookings tables', async () => {
    const { rows } = await client.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN ('users', 'events', 'bookings')
       ORDER BY table_name`,
    );
    expect(rows.map((r) => r.table_name)).toEqual(['bookings', 'events', 'users']);
  });

  it('records every applied migration and is safe to run again', async () => {
    const before = await pool.query('SELECT name FROM schema_migrations ORDER BY name');

    const appliedNow = await runMigrations(pool);

    const after = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
    expect(appliedNow).toEqual([]);
    expect(after.rows).toEqual(before.rows);
    expect(after.rows.length).toBeGreaterThanOrEqual(4);
  });
});

describe('users table', () => {
  it('defaults a new user to the "user" role', async () => {
    const user = await insertUser();
    expect(user.role).toBe('user');
    expect(user.created_at).toBeInstanceOf(Date);
  });

  it('rejects a role other than user or admin', async () => {
    await expect(insertUser({ role: 'superuser' })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('treats emails as unique regardless of letter case', async () => {
    await insertUser({ email: 'jane@example.com' });
    await expect(insertUser({ email: 'JANE@Example.com' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });
});

describe('events table', () => {
  it('stores every required event field', async () => {
    const event = await insertEvent({ event_code: 'ROCK-2099' });
    expect(event).toMatchObject({
      event_code: 'ROCK-2099',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      ticket_price: '499.00',
      seats_available: 100,
    });
    expect(event.id).toEqual(expect.any(Number));
    expect(event.starts_at).toBeInstanceOf(Date);
    expect(event.ends_at).toBeInstanceOf(Date);
  });

  it('requires an end time', async () => {
    await expect(insertEvent({ ends_at: null })).rejects.toMatchObject({ code: NOT_NULL_VIOLATION });
  });

  it.each([
    ['before the start', '2099-01-01T18:00:00Z'],
    ['at the same moment as the start', '2099-01-01T19:00:00Z'],
  ])('rejects an end time %s', async (_case, endsAt) => {
    await expect(insertEvent({ ends_at: endsAt })).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint: 'events_ends_after_starts_check',
    });
  });

  it('rejects a duplicate event code, ignoring letter case', async () => {
    await insertEvent({ event_code: 'ROCK-2099' });
    await expect(insertEvent({ event_code: 'rock-2099' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });

  it('rejects negative seats available', async () => {
    await expect(insertEvent({ seats_available: -1 })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('rejects a negative ticket price', async () => {
    await expect(insertEvent({ ticket_price: '-1.00' })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('rejects an unknown category', async () => {
    await expect(insertEvent({ category: 'karaoke' })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });
});

describe('bookings table', () => {
  it('stores user, event, tickets, total price, booking time and a confirmed status', async () => {
    const user = await insertUser();
    const event = await insertEvent();

    const booking = await insertBooking({ user_id: user.id, event_id: event.id });

    expect(booking).toMatchObject({
      user_id: user.id,
      event_id: event.id,
      tickets: 2,
      total_price: '998.00',
      status: 'confirmed',
      cancelled_at: null,
    });
    expect(booking.booked_at).toBeInstanceOf(Date);
  });

  it('rejects fewer than one ticket', async () => {
    const user = await insertUser();
    const event = await insertEvent();
    await expect(
      insertBooking({ user_id: user.id, event_id: event.id, tickets: 0 }),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('rejects a status other than confirmed or cancelled', async () => {
    const user = await insertUser();
    const event = await insertEvent();
    await expect(
      insertBooking({ user_id: user.id, event_id: event.id, status: 'pending' }),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('rejects a booking for an event that does not exist', async () => {
    const user = await insertUser();
    await expect(
      insertBooking({ user_id: user.id, event_id: 999999999 }),
    ).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION });
  });
});

describe('refresh_tokens table', () => {
  /** Inserts a refresh token row for the given user and returns it. */
  async function insertRefreshToken(overrides = {}) {
    const token = {
      token_hash: 'a'.repeat(64),
      expires_at: '2099-01-01T00:00:00Z',
      ...overrides,
    };
    const columns = Object.keys(token);
    const placeholders = columns.map((_, i) => `$${i + 1}`);
    const { rows } = await client.query(
      `INSERT INTO refresh_tokens (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
      Object.values(token),
    );
    return rows[0];
  }

  it('stores a token hash for a user, active until revoked', async () => {
    const user = await insertUser();

    const token = await insertRefreshToken({ user_id: user.id });

    expect(token).toMatchObject({ user_id: user.id, token_hash: 'a'.repeat(64), revoked_at: null });
    expect(token.expires_at).toBeInstanceOf(Date);
  });

  it('rejects a duplicate token hash', async () => {
    const user = await insertUser();
    await insertRefreshToken({ user_id: user.id });

    await expect(insertRefreshToken({ user_id: user.id })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });

  it('deletes a user\'s tokens when the user is deleted', async () => {
    const user = await insertUser();
    await insertRefreshToken({ user_id: user.id });

    await client.query('DELETE FROM users WHERE id = $1', [user.id]);

    const { rowCount } = await client.query('SELECT 1 FROM refresh_tokens WHERE user_id = $1', [user.id]);
    expect(rowCount).toBe(0);
  });
});
