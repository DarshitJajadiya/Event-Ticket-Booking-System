/**
 * Choosing how email is sent from the configuration, and turning a queued
 * message into what is actually sent (with its QR code image).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMailer, toMailOptions } = require('../../src/services/mailer');
const { TICKET_QR_CID } = require('../../src/emails/qrCode');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

const message = {
  to: 'asha@example.com',
  subject: 'Booking confirmed: Rock Night (#42)',
  text: 'Ticket code: K7Q9-XWD3-M2PF',
  html: `<p>Ticket</p><img src="cid:${TICKET_QR_CID}" alt="QR code">`,
  qrCode: 'K7Q9-XWD3-M2PF',
};

describe('createMailer', () => {
  it('returns null when neither SMTP nor a folder for saved emails is configured, so email stays queued', () => {
    expect(createMailer({ host: 'smtp.gmail.com', port: 465, user: '', pass: '' })).toBeNull();
    expect(createMailer({ host: 'smtp.gmail.com', port: 465, user: 'me@gmail.com', pass: undefined })).toBeNull();
  });

  it('returns an SMTP mailer when SMTP is configured', () => {
    const mailer = createMailer({ host: 'smtp.gmail.com', port: 465, user: 'me@gmail.com', pass: 'app-password', from: 'me@gmail.com' });

    expect(mailer.kind).toBe('smtp');
    expect(typeof mailer.send).toBe('function');
  });

  it('prefers SMTP over saving to a folder when both are configured', () => {
    const mailer = createMailer({ user: 'me@gmail.com', pass: 'app-password', saveDir: os.tmpdir() });

    expect(mailer.kind).toBe('smtp');
  });

  describe('without SMTP, with a folder for saved emails (local development)', () => {
    let dir;
    const logged = [];
    let mailer;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evently-mail-'));
      logged.length = 0;
      mailer = createMailer({ user: '', pass: '', saveDir: dir }, { log: (line) => logged.push(line) });
    });

    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    it('saves each email as an HTML file you can open in a browser, and logs where', async () => {
      expect(mailer.kind).toBe('file');

      await mailer.send(message);

      const files = fs.readdirSync(dir);
      expect(files).toHaveLength(1);
      expect(files[0]).toMatch(/^\d{8}-\d{6}-\d{3}-booking-confirmed-rock-night-42\.html$/);
      const html = fs.readFileSync(path.join(dir, files[0]), 'utf8');
      expect(html).toContain('asha@example.com');
      expect(html).toContain('Booking confirmed: Rock Night (#42)');
      expect(html).toContain('<p>Ticket</p>');
      expect(logged).toEqual([expect.stringContaining(path.join(dir, files[0]))]);
    });

    it('embeds the QR code in the saved file, since a browser cannot show cid: images', async () => {
      await mailer.send(message);

      const html = fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), 'utf8');
      expect(html).toContain('src="data:image/png;base64,');
      expect(html).not.toContain(`cid:${TICKET_QR_CID}`);
    });

    it('escapes the address and subject shown above the saved email', async () => {
      await mailer.send({ ...message, subject: '<script>x</script>', qrCode: null });

      const html = fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), 'utf8');
      expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
      expect(html).not.toContain('<script>x');
    });

    it('creates the folder if it does not exist yet', async () => {
      const nested = path.join(dir, 'not', 'there');
      const nestedMailer = createMailer({ saveDir: nested }, { log: () => {} });

      await nestedMailer.send(message);

      expect(fs.readdirSync(nested)).toHaveLength(1);
    });
  });
});

describe('toMailOptions', () => {
  it('attaches the QR code as an inline PNG the HTML refers to by its cid', async () => {
    const options = await toMailOptions(message, 'Evently <me@gmail.com>');

    expect(options).toMatchObject({
      from: 'Evently <me@gmail.com>',
      to: 'asha@example.com',
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    expect(options.attachments).toHaveLength(1);
    const [qr] = options.attachments;
    expect(qr).toMatchObject({ cid: TICKET_QR_CID, filename: 'ticket-K7Q9-XWD3-M2PF.png', contentType: 'image/png' });
    expect(qr.content.subarray(0, 4)).toEqual(PNG_SIGNATURE);
  });

  it('attaches nothing when the email has no QR code', async () => {
    const options = await toMailOptions({ ...message, qrCode: null }, 'me@gmail.com');

    expect(options.attachments).toEqual([]);
  });
});
