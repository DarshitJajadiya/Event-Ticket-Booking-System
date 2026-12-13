/**
 * Database helpers for API tests that commit real rows.
 */
const db = require('../../src/db');

/** Empties every application table and restarts id sequences. */
async function resetDatabase() {
  // CASCADE also empties tables that reference users (e.g. refresh_tokens).
  await db.query('TRUNCATE email_outbox, bookings, events, users RESTART IDENTITY CASCADE');
}

/** Closes the shared pool so Jest can exit. Call from afterAll. */
async function closeDatabase() {
  await db.end();
}

module.exports = { db, resetDatabase, closeDatabase };
