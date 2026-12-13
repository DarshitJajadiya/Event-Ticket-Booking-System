/**
 * The booking confirmation email's content: the ticket the user shows at the venue.
 */
const { bookingConfirmedEmail } = require('../../src/emails/bookingConfirmed');
const { TICKET_QR_CID } = require('../../src/emails/qrCode');

const booking = {
  id: 42,
  tickets: 3,
  totalPrice: 1500,
  utr: '412345678901',
  ticketCode: 'K7Q9-XWD3-M2PF',
  paidAt: '2026-12-13T10:00:00.000Z',
  event: {
    name: 'Rock Night',
    venue: 'City Arena',
    startsAt: '2026-12-20T14:00:00.000Z',
    endsAt: '2026-12-20T17:00:00.000Z',
  },
};
const user = { name: 'Asha Patel', email: 'asha@example.com' };
const options = { appUrl: 'https://evently.example' };

const render = (overrides = {}) => bookingConfirmedEmail({ ...booking, ...overrides }, user, options);

describe('bookingConfirmedEmail', () => {
  it('is addressed to the user, with the event and booking number in the subject', () => {
    const message = render();

    expect(message.to).toBe('asha@example.com');
    expect(message.subject).toBe('Booking confirmed: Rock Night (#42)');
  });

  it.each(['text', 'html'])('includes every booking detail and the ticket code in the %s version', (part) => {
    const body = render()[part];

    for (const detail of ['Asha Patel', '#42', 'Rock Night', 'City Arena', '3', '₹1,500.00', '412345678901', 'K7Q9-XWD3-M2PF']) {
      expect(body).toContain(detail);
    }
    // Event start in Indian time, labelled as such: 14:00 UTC is 7:30 pm IST.
    expect(body).toMatch(/20 Dec 2026/);
    expect(body).toMatch(/7:30\s?pm IST/i);
  });

  it.each(['text', 'html'])('tells the user what to show at the entrance and how to cancel in the %s version', (part) => {
    const body = render()[part];

    expect(body).toMatch(/show this QR code or ticket code at the entrance/i);
    expect(body).toMatch(/cancel/i);
    expect(body).toContain('https://evently.example/bookings');
    expect(body).toContain('Evently');
  });

  it('shows the QR code as an inline image, and asks for the ticket code to be encoded in it', () => {
    const message = render();

    expect(message.html).toContain(`src="cid:${TICKET_QR_CID}"`);
    expect(message.html).toMatch(/alt="QR code for ticket K7Q9-XWD3-M2PF"/);
    expect(message.qrCode).toBe('K7Q9-XWD3-M2PF');
  });

  it('shows a free booking as free, without a UTR line', () => {
    const message = render({ totalPrice: 0, utr: null });

    expect(message.text).toContain('Amount paid: Free');
    expect(message.text).not.toContain('UTR');
    expect(message.html).not.toContain('UTR');
  });

  it('escapes HTML in names in the HTML version, but not in the text version', () => {
    const message = render({ event: { ...booking.event, name: '<b>Rock & Roll</b>' } });

    expect(message.html).toContain('&lt;b&gt;Rock &amp; Roll&lt;/b&gt;');
    expect(message.html).not.toContain('<b>Rock');
    expect(message.text).toContain('<b>Rock & Roll</b>');
  });

  it('links to My bookings without a doubled slash when the app URL ends in one', () => {
    const message = bookingConfirmedEmail(booking, user, { appUrl: 'https://evently.example/' });

    expect(message.text).toContain('https://evently.example/bookings');
    expect(message.text).not.toContain('example//bookings');
  });
});
