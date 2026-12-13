/**
 * Sends email. Kept behind a one-function interface, { send(message) }, so
 * the outbox can be tested with a fake and the transport swapped without
 * touching callers. Two transports:
 *
 * - smtp: Nodemailer over SMTP (e.g. Gmail with an app password).
 * - file: for local development without a mail account. Each email is saved
 *   as an HTML file to open in a browser, so the whole booking flow, email
 *   included, can be seen without sending anything.
 *
 * A message is { to, subject, text, html, qrCode? }. When qrCode is set, its
 * QR code image goes with the email, where the HTML refers to it as
 * cid:ticket-qr (see emails/qrCode.js).
 */
const fs = require('fs/promises');
const path = require('path');
const nodemailer = require('nodemailer');
const { TICKET_QR_CID, qrCodePng, qrCodeDataUrl } = require('../emails/qrCode');

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

/**
 * The Nodemailer options for a message: the QR code goes as an inline PNG
 * attachment, because many email apps (Gmail among them) block data: images.
 */
async function toMailOptions({ to, subject, text, html, qrCode }, from) {
  const attachments = qrCode
    ? [{ filename: `ticket-${qrCode}.png`, content: await qrCodePng(qrCode), contentType: 'image/png', cid: TICKET_QR_CID }]
    : [];
  return { from, to, subject, text, html, attachments };
}

function createSmtpMailer({ host, port, user, pass, from }) {
  const transporter = nodemailer.createTransport({
    host,
    port,
    // Port 465 uses TLS from the start; other ports (587) upgrade with STARTTLS.
    secure: port === 465,
    auth: { user, pass },
  });

  return {
    kind: 'smtp',
    async send(message) {
      await transporter.sendMail(await toMailOptions(message, from || user));
    },
  };
}

/** "20261213-104512-123", in UTC, so saved emails sort in the order they were sent. */
function timestamp(date = new Date()) {
  const iso = date.toISOString();
  return `${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}-${iso.slice(20, 23)}`;
}

const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

function createFileMailer(saveDir, log) {
  return {
    kind: 'file',
    async send({ to, subject, html, qrCode }) {
      // A browser cannot resolve cid: references, so the saved copy embeds the image.
      const body = qrCode ? html.split(`cid:${TICKET_QR_CID}`).join(await qrCodeDataUrl(qrCode)) : html;
      const page =
        '<!DOCTYPE html><html><head><meta charset="utf-8">' +
        `<title>${escapeHtml(subject)}</title></head>` +
        '<body style="margin:0;padding:24px;background:#f1f5f9">' +
        '<div style="font:13px Arial,sans-serif;color:#475569;margin:0 auto 16px;max-width:560px">' +
        `<div><strong>To:</strong> ${escapeHtml(to)}</div>` +
        `<div><strong>Subject:</strong> ${escapeHtml(subject)}</div>` +
        '<div style="margin-top:4px;color:#94a3b8">Saved by the development mailer: SMTP is not configured.</div>' +
        `</div>${body}</body></html>`;

      await fs.mkdir(saveDir, { recursive: true });
      const file = path.join(saveDir, `${timestamp()}-${slugify(subject)}.html`);
      await fs.writeFile(file, page, 'utf8');
      log(`Email to ${to} saved to ${file}`);
    },
  };
}

/**
 * @param {{ host, port, user, pass, from, saveDir }} mailConfig config.mail
 * @param {{ log?: Function }} options log reports where the file mailer saved each email
 * @returns {{ kind: 'smtp' | 'file', send(message): Promise<void> } | null}
 *   SMTP when configured; else the file mailer when saveDir is set; else null
 */
function createMailer(mailConfig, { log = console.log } = {}) {
  if (mailConfig.user && mailConfig.pass) return createSmtpMailer(mailConfig);
  if (mailConfig.saveDir) return createFileMailer(mailConfig.saveDir, log);
  return null;
}

module.exports = { createMailer, toMailOptions };
