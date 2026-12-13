/**
 * Recurring work the API server runs in the background:
 * - expire seat holds whose payment time ran out, returning their seats
 * - send queued emails
 *
 * Both are safe to run from several server processes at once: they lock the
 * rows they work on. A run is skipped while the previous one is still going.
 */
const { expireStaleHolds } = require('../services/booking.service');
const { sendQueuedEmails } = require('../services/email.service');

const EXPIRE_HOLDS_EVERY_MS = 30 * 1000;
const SEND_EMAILS_EVERY_MS = 15 * 1000;

/** Calls `task` every `intervalMs`, never two runs at once, logging failures. Returns a stop function. */
function every(intervalMs, name, task, log) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await task();
    } catch (error) {
      log(`Background job "${name}" failed: ${error.message}`);
    } finally {
      running = false;
    }
  }, intervalMs);
  // Do not keep the process alive just for these timers.
  timer.unref();
  return () => clearInterval(timer);
}

/**
 * @param {{ mailer: { send } | null, log?: Function }} options with no mailer, emails stay queued
 * @returns {() => void} stops every job
 */
function startBackgroundJobs({ mailer, log = console.error }) {
  const stops = [every(EXPIRE_HOLDS_EVERY_MS, 'expire seat holds', expireStaleHolds, log)];
  if (mailer) stops.push(every(SEND_EMAILS_EVERY_MS, 'send emails', () => sendQueuedEmails(mailer), log));
  return () => stops.forEach((stop) => stop());
}

module.exports = { startBackgroundJobs };
