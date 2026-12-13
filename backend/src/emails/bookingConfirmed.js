/**
 * The email a user gets when their booking is confirmed: their ticket, with
 * its QR code and ticket code to show at the entrance.
 *
 * The HTML uses tables and inline styles, which email apps render reliably.
 */
const { TICKET_QR_CID } = require('./qrCode');

const APP_NAME = 'Evently';
const APP_TAGLINE = 'Every event, one easy booking';
const BRAND_COLOR = '#4f46e5';

// Payments are by UPI, so users are in India: show times in Indian time.
const TIME_ZONE = 'Asia/Kolkata';

const formatDateTime = (iso) =>
  `${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE }).format(new Date(iso))} IST`;

const formatAmount = (amount) =>
  amount === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

const ENTRY_LINE = 'Show this QR code or ticket code at the entrance.';
const CANCEL_LINE = "Can't make it? You can cancel from My bookings until the event starts.";

/**
 * @param booking a confirmed booking in the API shape (with its event and ticketCode)
 * @param {{ name, email }} user who made the booking
 * @param {{ appUrl: string }} options where the web app is, for the My bookings link
 * @returns {{ to, subject, text, html, qrCode }} qrCode: the ticket code, to show as a QR code image
 */
function bookingConfirmedEmail(booking, user, { appUrl }) {
  const { event, ticketCode } = booking;
  const bookingsUrl = `${appUrl.replace(/\/+$/, '')}/bookings`;
  const details = [
    ['Event', event.name],
    ['Venue', event.venue],
    ['Starts', formatDateTime(event.startsAt)],
    ['Ends', formatDateTime(event.endsAt)],
    ['Tickets', String(booking.tickets)],
    ['Amount paid', formatAmount(booking.totalPrice)],
    // Free bookings have no payment to refer to.
    ...(booking.utr ? [['UTR / transaction ID', booking.utr]] : []),
    ['Booking', `#${booking.id}`],
  ];

  const text = [
    `Hi ${user.name},`,
    '',
    'Your booking is confirmed. Here is your ticket.',
    '',
    `Ticket code: ${ticketCode}`,
    ENTRY_LINE,
    '',
    ...details.map(([label, value]) => `${label}: ${value}`),
    '',
    `View your tickets: ${bookingsUrl}`,
    CANCEL_LINE,
    '',
    'Enjoy the event!',
    `${APP_NAME} - ${APP_TAGLINE}`,
  ].join('\n');

  const rows = details
    .map(
      ([label, value]) =>
        '<tr>' +
        `<td style="padding:6px 16px 6px 0;color:#64748b;font-size:14px;vertical-align:top">${escapeHtml(label)}</td>` +
        `<td style="padding:6px 0;color:#0f172a;font-size:14px;font-weight:600">${escapeHtml(value)}</td>` +
        '</tr>',
    )
    .join('');

  const html =
    '<div style="background:#f1f5f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#0f172a">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">' +
    // Header
    `<tr><td style="background:${BRAND_COLOR};padding:20px 24px;color:#ffffff;font-size:20px;font-weight:700">` +
    `${APP_NAME}</td></tr>` +
    '<tr><td style="padding:24px">' +
    `<p style="margin:0 0 8px;font-size:15px">Hi ${escapeHtml(user.name)},</p>` +
    '<p style="margin:0 0 20px;font-size:15px">Your booking is confirmed. Here is your ticket.</p>' +
    // Ticket: QR code and ticket code
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'style="border:2px dashed #c7d2fe;border-radius:12px;background:#eef2ff">' +
    '<tr><td align="center" style="padding:20px">' +
    `<img src="cid:${TICKET_QR_CID}" width="180" height="180" alt="QR code for ticket ${escapeHtml(ticketCode)}" ` +
    'style="display:block;background:#ffffff;border-radius:8px">' +
    '<div style="margin-top:12px;font-size:12px;letter-spacing:1px;color:#64748b;text-transform:uppercase">Ticket code</div>' +
    `<div style="font-family:'Courier New',monospace;font-size:22px;font-weight:700;letter-spacing:2px">${escapeHtml(ticketCode)}</div>` +
    `<div style="margin-top:8px;font-size:13px;color:#475569">${escapeHtml(ENTRY_LINE)}</div>` +
    '</td></tr></table>' +
    // Details
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px;border-collapse:collapse">${rows}</table>` +
    // Call to action
    `<p style="margin:24px 0 8px"><a href="${escapeHtml(bookingsUrl)}" ` +
    `style="display:inline-block;background:${BRAND_COLOR};color:#ffffff;text-decoration:none;` +
    'font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px">View my bookings</a></p>' +
    `<p style="margin:0;font-size:13px;color:#475569">${escapeHtml(CANCEL_LINE)} ` +
    `<span style="color:#94a3b8">${escapeHtml(bookingsUrl)}</span></p>` +
    '<p style="margin:20px 0 0;font-size:15px">Enjoy the event!</p>' +
    '</td></tr>' +
    // Footer
    '<tr><td style="padding:16px 24px;background:#f8fafc;color:#94a3b8;font-size:12px">' +
    `${APP_NAME} &middot; ${APP_TAGLINE}</td></tr>` +
    '</table></div>';

  return {
    to: user.email,
    subject: `Booking confirmed: ${event.name} (#${booking.id})`,
    text,
    html,
    qrCode: ticketCode,
  };
}

module.exports = { bookingConfirmedEmail };
