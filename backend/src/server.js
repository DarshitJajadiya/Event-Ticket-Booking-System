/**
 * Starts the HTTP server (`npm run dev` / `npm start`).
 */
const config = require('./config/env');
const db = require('./db');
const { createApp } = require('./app');
const { createMailer } = require('./services/mailer');
const { startBackgroundJobs } = require('./jobs/backgroundJobs');

// Fail fast: without a secret, tokens could not be signed or would be forgeable.
if (!config.auth.jwtSecret) {
  console.error('JWT_SECRET is not set. Add it to backend/.env (see .env.example).');
  process.exit(1);
}

const server = createApp().listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port} (${config.env})`);
});

const mailer = createMailer(config.mail);
if (!mailer) {
  console.warn('SMTP_USER and SMTP_PASS are not set: confirmation emails stay queued until they are (see .env.example).');
} else if (mailer.kind === 'file') {
  console.log(`SMTP is not configured: emails are saved as HTML files in ${config.mail.saveDir} instead of being sent.`);
}
const stopBackgroundJobs = startBackgroundJobs({ mailer });

/** Close the server, background jobs and database pool cleanly on Ctrl+C or platform shutdown. */
function shutdown() {
  stopBackgroundJobs();
  server.close(() => db.end().finally(() => process.exit(0)));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
