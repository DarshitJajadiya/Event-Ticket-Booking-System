import { bookingsToCsv, toCsv } from './csv';

const NAME = { header: 'Name', value: (row) => row.name };
const COUNT = { header: 'Count', value: (row) => row.count };

describe('toCsv', () => {
  it('writes a header row, then one row per item, with CRLF line endings', () => {
    expect(toCsv([NAME, COUNT], [{ name: 'Asha', count: 2 }, { name: 'Ravi', count: 3 }])).toBe(
      'Name,Count\r\nAsha,2\r\nRavi,3',
    );
  });

  it('quotes fields with commas, quotes or line breaks, doubling the quotes', () => {
    const rows = [{ name: 'Patel, Asha' }, { name: 'The "Boss"' }, { name: 'Two\nlines' }];

    expect(toCsv([NAME], rows)).toBe('Name\r\n"Patel, Asha"\r\n"The ""Boss"""\r\n"Two\nlines"');
  });

  it('stops spreadsheet apps from running text that looks like a formula', () => {
    const rows = [{ name: '=HYPERLINK("http://evil")' }, { name: '+1' }, { name: '-2' }, { name: '@SUM(A1)' }];

    expect(toCsv([NAME], rows)).toBe('Name\r\n"\'=HYPERLINK(""http://evil"")"\r\n\'+1\r\n\'-2\r\n\'@SUM(A1)');
  });

  it('writes numbers as they are and missing values as empty', () => {
    expect(toCsv([NAME, COUNT], [{ name: null, count: -1 }])).toBe('Name,Count\r\n,-1');
  });
});

describe('bookingsToCsv', () => {
  it('lists each booking with its ticket code, event, booker, tickets, amount, status, payment and times', () => {
    const booking = {
      id: 102,
      tickets: 3,
      totalPrice: 1498.5,
      status: 'cancelled',
      bookedAt: '2026-12-10T09:30:00.000Z',
      cancelledAt: '2026-12-11T10:00:00.000Z',
      payerUpiId: 'ravi@okicici',
      utr: '412345678901',
      paidAt: '2026-12-10T09:33:00.000Z',
      ticketCode: 'K7Q9-XWD3-M2PF',
      user: { id: 3, name: 'Ravi Kumar', email: 'ravi@example.com' },
      event: { id: 7, eventCode: 'ROCK-2031', name: 'Rock Night' },
    };

    expect(bookingsToCsv([booking])).toBe(
      'Booking,Ticket code,Event code,Event,Name,Email,Tickets,Amount,Status,Payer UPI ID,UTR,Booked at,Paid at,Cancelled at\r\n' +
        '102,K7Q9-XWD3-M2PF,ROCK-2031,Rock Night,Ravi Kumar,ravi@example.com,3,1498.50,cancelled,ravi@okicici,412345678901,' +
        '2026-12-10T09:30:00.000Z,2026-12-10T09:33:00.000Z,2026-12-11T10:00:00.000Z',
    );
  });
});
