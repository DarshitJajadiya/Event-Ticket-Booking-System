/**
 * Central place for reading environment configuration.
 *
 * Values come from backend/.env (see .env.example). When NODE_ENV is "test"
 * the app talks to a separate "<DB_NAME>_test" database
 * so running the test suite never touches development data.
 */
const path = require('path');
const dotenv = require('dotenv');
const { parseDuration } = require('../utils/duration');

dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const env = process.env.NODE_ENV || 'development';
const isTest = env === 'test';
const baseDbName = process.env.DB_NAME || 'event_booking_system';

const config = {
  env,
  port: Number(process.env.PORT) || 5000,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  // Where users open the web app, for links in emails. Defaults to the frontend origin.
  appUrl: process.env.APP_URL || process.env.CORS_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: isTest ? `${baseDbName}_test` : baseDbName,
  },
  auth: {
    // bcrypt cost factor. Always the minimum (4) in tests so the suite stays fast,
    // whatever .env says; hashing strength is not what the tests check.
    bcryptSaltRounds: isTest ? 4 : Number(process.env.BCRYPT_SALT_ROUNDS) || 12,
    // Signs access tokens. No default outside tests: server.js refuses to start without it.
    jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-only-jwt-secret' : undefined),
    // Short-lived: sent as a Bearer token on every API request.
    accessTokenTtlMs: parseDuration(process.env.ACCESS_TOKEN_EXPIRES_IN || '15m'),
    // Long-lived: kept in an httpOnly cookie and used only to get new access tokens.
    refreshTokenTtlMs: parseDuration(process.env.REFRESH_TOKEN_EXPIRES_IN || '7d'),
    refreshCookie: {
      name: 'refreshToken',
      path: '/api/auth',
      // "strict" suits the default setup (frontend and API both on localhost).
      // Use "none" when the frontend and API are deployed on different sites.
      sameSite: process.env.REFRESH_COOKIE_SAME_SITE || 'strict',
      // Browsers only accept SameSite=None cookies over HTTPS.
      secure: env === 'production' || process.env.REFRESH_COOKIE_SAME_SITE === 'none',
    },
  },
  payments: {
    // How long a booking holds its seats while the user pays. Always 10 in
    // tests, which check the hold length.
    holdMinutes: isTest ? 10 : Number(process.env.PAYMENT_HOLD_MINUTES) || 10,
  },
  // Outgoing email (booking confirmations), sent over SMTP when SMTP_USER and
  // SMTP_PASS are set. Without them, in development, each email is saved as
  // an HTML file in saveDir instead, so the full flow works with no mail
  // account. In production without SMTP, emails wait in the outbox.
  mail: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 465,
    user: isTest ? '' : process.env.SMTP_USER,
    pass: isTest ? '' : process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    saveDir: isTest || env === 'production' ? '' : path.resolve(__dirname, '../../tmp/emails'),
  },
};

module.exports = config;
