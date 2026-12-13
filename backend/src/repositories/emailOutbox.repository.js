/**
 * Data access for the email_outbox table. Functions that take `client` must
 * run inside a transaction (see db/transaction.js).
 */
const db = require('../db');

/**
 * Adds an email to the outbox. `qrCode` is text to show as a QR code image, or absent.
 * @param executor the pool, or a client inside a transaction
 */
async function insert({ to, subject, text, html, qrCode = null }, executor = db) {
  await executor.query(
    'INSERT INTO email_outbox (to_address, subject, text_body, html_body, qr_code) VALUES ($1, $2, $3, $4, $5)',
    [to, subject, text, html, qrCode],
  );
}

/**
 * Locks the oldest pending email with an id above `afterId` until the
 * transaction ends. Emails another worker has locked are skipped, so two
 * workers never send the same email.
 * @returns {{ id, to, subject, text, html, qrCode, attempts }} or null when none is waiting
 */
async function lockNextPending(afterId, client) {
  const { rows } = await client.query(
    `SELECT id, to_address, subject, text_body, html_body, qr_code, attempts
     FROM email_outbox
     WHERE status = 'pending' AND id > $1
     ORDER BY id
     LIMIT 1
     FOR UPDATE SKIP LOCKED`,
    [afterId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    to: row.to_address,
    subject: row.subject,
    text: row.text_body,
    html: row.html_body,
    qrCode: row.qr_code,
    attempts: row.attempts,
  };
}

async function markSent(id, client) {
  await client.query(
    "UPDATE email_outbox SET status = 'sent', attempts = attempts + 1, last_error = NULL, sent_at = NOW() WHERE id = $1",
    [id],
  );
}

/** Records a failed attempt; after `maxAttempts` attempts the email is marked failed and not retried. */
async function markAttemptFailed(id, error, maxAttempts, client) {
  await client.query(
    `UPDATE email_outbox
     SET attempts = attempts + 1,
         last_error = $2,
         status = CASE WHEN attempts + 1 >= $3 THEN 'failed' ELSE 'pending' END
     WHERE id = $1`,
    [id, error, maxAttempts],
  );
}

module.exports = { insert, lockNextPending, markSent, markAttemptFailed };
