/**
 * The email outbox: emails are queued in the database inside the transaction
 * that causes them, then a background job sends them, retrying failures.
 */
const { db, resetDatabase, closeDatabase } = require('../helpers/db');
const { queueEmail, sendQueuedEmails, MAX_ATTEMPTS } = require('../../src/services/email.service');

const email = (to = 'asha@example.com') => ({ to, subject: 'Your tickets', text: 'Hello', html: '<p>Hello</p>' });

/** A mailer that records what it sends, failing for any address in `failFor`. */
function fakeMailer(failFor = []) {
  const sent = [];
  return {
    sent,
    async send(message) {
      if (failFor.includes(message.to)) throw new Error('SMTP connection refused');
      sent.push(message);
    },
  };
}

async function outboxRows() {
  const { rows } = await db.query('SELECT * FROM email_outbox ORDER BY id');
  return rows;
}

beforeEach(resetDatabase);
afterAll(closeDatabase);

describe('queueEmail', () => {
  it('stores the email as pending', async () => {
    await queueEmail(email());

    expect(await outboxRows()).toEqual([
      expect.objectContaining({
        to_address: 'asha@example.com',
        subject: 'Your tickets',
        text_body: 'Hello',
        html_body: '<p>Hello</p>',
        status: 'pending',
        attempts: 0,
      }),
    ]);
  });
});

describe('sendQueuedEmails', () => {
  it('passes on the text to show as a QR code, for the mailer to turn into an image', async () => {
    await queueEmail({ ...email(), qrCode: 'K7Q9-XWD3-M2PF' });
    const mailer = fakeMailer();

    await sendQueuedEmails(mailer);

    expect(mailer.sent[0].qrCode).toBe('K7Q9-XWD3-M2PF');
    expect((await outboxRows())[0].qr_code).toBe('K7Q9-XWD3-M2PF');
  });

  it('sends every pending email, oldest first, and marks each sent', async () => {
    await queueEmail(email('first@example.com'));
    await queueEmail(email('second@example.com'));
    const mailer = fakeMailer();

    const result = await sendQueuedEmails(mailer);

    expect(result).toEqual({ sent: 2, failed: 0 });
    expect(mailer.sent.map((m) => m.to)).toEqual(['first@example.com', 'second@example.com']);
    expect(mailer.sent[0]).toEqual({
      to: 'first@example.com',
      subject: 'Your tickets',
      text: 'Hello',
      html: '<p>Hello</p>',
      qrCode: null,
    });
    for (const row of await outboxRows()) {
      expect(row).toMatchObject({ status: 'sent', attempts: 1, last_error: null });
      expect(row.sent_at).toBeInstanceOf(Date);
    }
  });

  it('never sends an email twice', async () => {
    await queueEmail(email());
    const mailer = fakeMailer();

    await sendQueuedEmails(mailer);
    await sendQueuedEmails(mailer);

    expect(mailer.sent).toHaveLength(1);
  });

  it('sends each email once when two workers run at the same time', async () => {
    await queueEmail(email('first@example.com'));
    await queueEmail(email('second@example.com'));
    const mailer = fakeMailer();

    await Promise.all([sendQueuedEmails(mailer), sendQueuedEmails(mailer)]);

    expect(mailer.sent.map((m) => m.to).sort()).toEqual(['first@example.com', 'second@example.com']);
  });

  it('keeps a failed email pending with the error, and still sends the rest', async () => {
    await queueEmail(email('broken@example.com'));
    await queueEmail(email('fine@example.com'));
    const mailer = fakeMailer(['broken@example.com']);

    const result = await sendQueuedEmails(mailer);

    expect(result).toEqual({ sent: 1, failed: 1 });
    const [broken, fine] = await outboxRows();
    expect(broken).toMatchObject({ status: 'pending', attempts: 1, last_error: 'SMTP connection refused', sent_at: null });
    expect(fine.status).toBe('sent');
  });

  it('retries a failed email, and gives up after the last attempt', async () => {
    await queueEmail(email('broken@example.com'));
    const mailer = fakeMailer(['broken@example.com']);

    for (let i = 0; i < MAX_ATTEMPTS + 2; i += 1) await sendQueuedEmails(mailer);

    const [row] = await outboxRows();
    expect(row).toMatchObject({ status: 'failed', attempts: MAX_ATTEMPTS });
  });

  it('sends an email that failed once when it works on a retry', async () => {
    await queueEmail(email());
    await sendQueuedEmails(fakeMailer(['asha@example.com']));

    await sendQueuedEmails(fakeMailer());

    expect((await outboxRows())[0]).toMatchObject({ status: 'sent', attempts: 2 });
  });
});
