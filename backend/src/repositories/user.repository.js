/**
 * Data access for the users table. The only module that writes SQL for users.
 */
const db = require('../db');

const PUBLIC_COLUMNS = 'id, name, email, role, created_at';

/** Maps a database row to the shape the rest of the app uses. */
function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    ...(row.password_hash !== undefined && { passwordHash: row.password_hash }),
  };
}

/** Finds a user by email (case-insensitive), including the password hash for login checks. */
async function findByEmail(email) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE LOWER(email) = LOWER($1)`,
    [email],
  );
  return toUser(rows[0]);
}

/** Finds a user by id (without the password hash). */
async function findById(id) {
  const { rows } = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id]);
  return toUser(rows[0]);
}

/** Finds a user by id, including the password hash for re-checking the password. */
async function findByIdWithPasswordHash(id) {
  const { rows } = await db.query(`SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE id = $1`, [id]);
  return toUser(rows[0]);
}

/** Changes a user's display name. @returns the updated user, or null if there is no such user */
async function updateName(id, name) {
  const { rows } = await db.query(`UPDATE users SET name = $2 WHERE id = $1 RETURNING ${PUBLIC_COLUMNS}`, [id, name]);
  return toUser(rows[0]);
}

/** @param executor the pool, or a client inside a transaction */
async function updatePasswordHash(id, passwordHash, executor = db) {
  await executor.query('UPDATE users SET password_hash = $2 WHERE id = $1', [id, passwordHash]);
}

/**
 * Inserts a user with the default "user" role. The role is never taken from
 * input here, so nobody can register themselves as an admin.
 */
async function create({ name, email, passwordHash }) {
  const { rows } = await db.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING ${PUBLIC_COLUMNS}`,
    [name, email, passwordHash],
  );
  return toUser(rows[0]);
}

/**
 * Inserts a user with the admin role. Only for trusted setup code (the seed
 * script); no API route calls this.
 */
async function createAdmin({ name, email, passwordHash }) {
  const { rows } = await db.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'admin') RETURNING ${PUBLIC_COLUMNS}`,
    [name, email, passwordHash],
  );
  return toUser(rows[0]);
}

/** Gives an existing user the admin role. Only for trusted setup code. */
async function promoteToAdmin(id) {
  const { rows } = await db.query(
    `UPDATE users SET role = 'admin' WHERE id = $1 RETURNING ${PUBLIC_COLUMNS}`,
    [id],
  );
  return toUser(rows[0]);
}

module.exports = {
  findByEmail,
  findById,
  findByIdWithPasswordHash,
  updateName,
  updatePasswordHash,
  create,
  createAdmin,
  promoteToAdmin,
};
