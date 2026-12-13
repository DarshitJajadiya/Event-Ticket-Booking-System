/**
 * Ticket codes: the random code printed on a ticket and encoded in its QR code.
 */
const { generateTicketCode, TICKET_CODE_PATTERN } = require('../../src/utils/ticketCode');

describe('generateTicketCode', () => {
  it('makes three groups of four characters, joined by dashes', () => {
    expect(generateTicketCode()).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });

  it('never uses characters that are easy to misread (0, O, 1, I)', () => {
    const codes = Array.from({ length: 500 }, generateTicketCode).join('');

    expect(codes).not.toMatch(/[01OI]/);
  });

  it('makes a different code each time', () => {
    const codes = new Set(Array.from({ length: 1000 }, generateTicketCode));

    expect(codes.size).toBe(1000);
  });

  it('makes codes that match TICKET_CODE_PATTERN', () => {
    expect(generateTicketCode()).toMatch(TICKET_CODE_PATTERN);
    expect('K7Q9-XWD3-M2PF').toMatch(TICKET_CODE_PATTERN);
    expect('K7Q9-XWD3-M2P').not.toMatch(TICKET_CODE_PATTERN);
    expect('k7q9-xwd3-m2pf').not.toMatch(TICKET_CODE_PATTERN);
  });
});
