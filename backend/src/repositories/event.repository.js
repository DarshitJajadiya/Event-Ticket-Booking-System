/**
 * Data access for the events table. The only module that writes SQL for events.
 */
const db = require('../db');
const { escapeLike } = require('../utils/sql');

const COLUMNS =
  'id, event_code, name, venue, category, starts_at, ends_at, ticket_price, seats_available, created_at, updated_at';

/** API field name -> column name, for the fields an admin can set. */
const WRITABLE_COLUMNS = {
  eventCode: 'event_code',
  name: 'name',
  venue: 'venue',
  category: 'category',
  startsAt: 'starts_at',
  endsAt: 'ends_at',
  ticketPrice: 'ticket_price',
  seatsAvailable: 'seats_available',
};

/** Maps a database row to the API shape. NUMERIC arrives as a string from pg. */
function toEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    ticketPrice: Number(row.ticket_price),
    seatsAvailable: row.seats_available,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function create(fields, createdBy) {
  const columns = Object.keys(fields).map((field) => WRITABLE_COLUMNS[field]);
  const values = Object.values(fields);
  const placeholders = values.map((_, i) => `$${i + 1}`);

  const { rows } = await db.query(
    `INSERT INTO events (${columns.join(', ')}, created_by)
     VALUES (${placeholders.join(', ')}, $${values.length + 1})
     RETURNING ${COLUMNS}`,
    [...values, createdBy],
  );
  return toEvent(rows[0]);
}

/** Any event by id, past or upcoming, or null if it does not exist. */
async function findById(id) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM events WHERE id = $1`, [id]);
  return toEvent(rows[0]);
}

/**
 * Upcoming events (start time still in the future) matching every given
 * filter, soonest first. With no filters, returns all upcoming events.
 * `q` matches part of the name or the venue.
 * @param {{ q?, name?, venue?, category?, from?: Date, before?: Date, minPrice?, maxPrice? }} filters
 */
async function findUpcoming(filters = {}) {
  const conditions = ['starts_at > NOW()'];
  const params = [];
  // Every ? in `sql` stands for the same `value`.
  const addCondition = (sql, value) => {
    params.push(value);
    conditions.push(sql.replaceAll('?', `$${params.length}`));
  };

  if (filters.q) addCondition('(name ILIKE ? OR venue ILIKE ?)', `%${escapeLike(filters.q)}%`);
  if (filters.name) addCondition('name ILIKE ?', `%${escapeLike(filters.name)}%`);
  if (filters.venue) addCondition('venue ILIKE ?', `%${escapeLike(filters.venue)}%`);
  if (filters.category) addCondition('category = ?', filters.category);
  if (filters.from) addCondition('starts_at >= ?', filters.from);
  if (filters.before) addCondition('starts_at < ?', filters.before);
  if (filters.minPrice !== undefined) addCondition('ticket_price >= ?', filters.minPrice);
  if (filters.maxPrice !== undefined) addCondition('ticket_price <= ?', filters.maxPrice);

  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM events WHERE ${conditions.join(' AND ')} ORDER BY starts_at, id`,
    params,
  );
  return rows.map(toEvent);
}

/**
 * Events with their sales so far, counted from confirmed bookings only:
 * cancelled tickets went back on sale and were not paid for.
 * - upcoming: not started yet, soonest first
 * - past: already started, most recent first
 * Revenue is summed in exact NUMERIC arithmetic and converted once.
 * @param {'upcoming' | 'past'} period
 */
async function findWithSales(period) {
  const columns = COLUMNS.split(', ').map((column) => `e.${column}`).join(', ');
  const [condition, order] =
    period === 'past' ? ['e.starts_at <= NOW()', 'e.starts_at DESC, e.id DESC'] : ['e.starts_at > NOW()', 'e.starts_at, e.id'];

  const { rows } = await db.query(
    `SELECT ${columns},
            COALESCE(SUM(b.tickets) FILTER (WHERE b.status = 'confirmed'), 0)::int AS tickets_sold,
            COUNT(b.id) FILTER (WHERE b.status = 'confirmed')::int AS confirmed_bookings,
            COALESCE(SUM(b.total_price) FILTER (WHERE b.status = 'confirmed'), 0) AS revenue
     FROM events e
     LEFT JOIN bookings b ON b.event_id = e.id
     WHERE ${condition}
     GROUP BY e.id
     ORDER BY ${order}`,
  );
  return rows.map((row) => ({
    ...toEvent(row),
    ticketsSold: row.tickets_sold,
    confirmedBookings: row.confirmed_bookings,
    revenue: Number(row.revenue),
  }));
}

/** How many events have not started yet, and how many have. */
async function countByPeriod() {
  const { rows } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE starts_at > NOW())::int AS upcoming,
            COUNT(*) FILTER (WHERE starts_at <= NOW())::int AS past
     FROM events`,
  );
  return { upcoming: rows[0].upcoming, past: rows[0].past };
}

/** Updates the given fields; returns the updated event, or null if it does not exist. */
async function update(id, fields) {
  const entries = Object.entries(fields);
  const assignments = entries.map(([field], i) => `${WRITABLE_COLUMNS[field]} = $${i + 2}`);

  const { rows } = await db.query(
    `UPDATE events SET ${assignments.join(', ')} WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, ...entries.map(([, value]) => value)],
  );
  return toEvent(rows[0]);
}

/**
 * Locks the event row until the surrounding transaction ends, so concurrent
 * bookings for the same event run one after another.
 * @param client a client inside a transaction
 * @returns {{ id, startsAt: Date, seatsAvailable, ticketPrice: number }} or null if it does not exist
 */
async function lockById(id, client) {
  const { rows } = await client.query(
    'SELECT id, starts_at, seats_available, ticket_price FROM events WHERE id = $1 FOR UPDATE',
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return { id: row.id, startsAt: row.starts_at, seatsAvailable: row.seats_available, ticketPrice: Number(row.ticket_price) };
}

/**
 * Adds `delta` (negative to remove) to the seats available in one atomic
 * UPDATE. Returns the updated event, or null if it does not exist.
 * @param executor the pool, or a client inside a transaction
 */
async function changeSeats(id, delta, executor = db) {
  const { rows } = await executor.query(
    `UPDATE events SET seats_available = seats_available + $2 WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, delta],
  );
  return toEvent(rows[0]);
}

/** Deletes the event (and, via ON DELETE CASCADE, its bookings). Returns true if it existed. */
async function remove(id) {
  const { rowCount } = await db.query('DELETE FROM events WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { create, findById, findUpcoming, findWithSales, countByPeriod, update, lockById, changeSeats, remove };
