/**
 * Data access for the refresh_tokens table. Works only with token hashes.
 */
const db = require('../db');

async function create({ userId, tokenHash, expiresAt }) {
  await db.query('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)', [
    userId,
    tokenHash,
    expiresAt,
  ]);
}

/**
 * Atomically revokes the token if it is still active (not revoked, not expired)
 * and returns its user id; returns null otherwise. Being a single UPDATE, two
 * simultaneous calls with the same token cannot both succeed.
 */
async function consumeActive(tokenHash) {
  const { rows } = await db.query(
    `UPDATE refresh_tokens SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
     RETURNING user_id`,
    [tokenHash],
  );
  return rows[0] ? rows[0].user_id : null;
}

/** Returns { userId, revokedAt } for a stored token, or null if unknown. */
async function findByHash(tokenHash) {
  const { rows } = await db.query('SELECT user_id, revoked_at FROM refresh_tokens WHERE token_hash = $1', [
    tokenHash,
  ]);
  return rows[0] ? { userId: rows[0].user_id, revokedAt: rows[0].revoked_at } : null;
}

/** Revokes one token (no-op if it is unknown or already revoked). */
async function revoke(tokenHash) {
  await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL', [
    tokenHash,
  ]);
}

/**
 * Revokes every active token of a user, ending all their sessions.
 * @param executor the pool, or a client inside a transaction
 */
async function revokeAllForUser(userId, executor = db) {
  await executor.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
    userId,
  ]);
}

module.exports = { create, consumeActive, findByHash, revoke, revokeAllForUser };
