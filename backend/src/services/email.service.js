/**
 * The email outbox. Emails are queued in the database, in the same
 * transaction as the change they report, so a slow or failing mail server
 * never holds up or undoes a booking. A background job then sends them.
 *
 * Delivery is at least once: if the process stops between sending an email
 * and recording it as sent, the email is sent again on the next run.
 */
const { withTransaction } = require('../db/transaction');
const emailOutboxRepository = require('../repositories/emailOutbox.repository');

const MAX_ATTEMPTS = 5;
const DEFAULT_BATCH_SIZE = 20;

/**
 * Queues an email.
 * @param {{ to, subject, text, html, qrCode? }} message qrCode: text the mailer shows as a QR code image
 * @param executor the pool, or a client inside the transaction that caused the email
 */
function queueEmail(message, executor) {
  return emailOutboxRepository.insert(message, executor);
}

/**
 * Sends up to `batchSize` pending emails, oldest first, trying each once. A
 * failed email stays queued for the next run, until it has failed
 * MAX_ATTEMPTS times.
 * @param {{ send(message): Promise<void> }} mailer
 * @returns {Promise<{ sent: number, failed: number }>}
 */
async function sendQueuedEmails(mailer, { batchSize = DEFAULT_BATCH_SIZE } = {}) {
  const result = { sent: 0, failed: 0 };
  let lastId = 0;

  for (let i = 0; i < batchSize; i += 1) {
    const outcome = await withTransaction(async (client) => {
      const email = await emailOutboxRepository.lockNextPending(lastId, client);
      if (!email) return null;
      lastId = email.id;

      try {
        const { to, subject, text, html, qrCode } = email;
        await mailer.send({ to, subject, text, html, qrCode });
        await emailOutboxRepository.markSent(email.id, client);
        return 'sent';
      } catch (error) {
        await emailOutboxRepository.markAttemptFailed(email.id, error.message, MAX_ATTEMPTS, client);
        return 'failed';
      }
    });

    if (!outcome) break;
    result[outcome] += 1;
  }
  return result;
}

module.exports = { queueEmail, sendQueuedEmails, MAX_ATTEMPTS };
