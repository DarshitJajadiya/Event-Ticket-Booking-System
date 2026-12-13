/**
 * CSV export for the admin console (RFC 4180: CRLF rows, quoted fields).
 */

// Spreadsheet apps run cells starting with these as formulas; booker names are
// user input, so such text is prefixed with ' to keep it plain (CSV injection).
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

function field(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * @param {{ header: string, value: (row) => unknown }[]} columns
 * @param {object[]} rows
 * @returns {string} a header row, then one line per row
 */
export function toCsv(columns, rows) {
  const lines = [columns.map((column) => field(column.header))];
  rows.forEach((row) => lines.push(columns.map((column) => field(column.value(row)))));
  return lines.map((cells) => cells.join(',')).join('\r\n');
}

const BOOKING_COLUMNS = [
  { header: 'Booking', value: (b) => b.id },
  { header: 'Ticket code', value: (b) => b.ticketCode },
  { header: 'Event code', value: (b) => b.event.eventCode },
  { header: 'Event', value: (b) => b.event.name },
  { header: 'Name', value: (b) => b.user.name },
  { header: 'Email', value: (b) => b.user.email },
  { header: 'Tickets', value: (b) => b.tickets },
  // Text, so the amount keeps its paise (1498.50, not 1498.5).
  { header: 'Amount', value: (b) => b.totalPrice.toFixed(2) },
  { header: 'Status', value: (b) => b.status },
  { header: 'Payer UPI ID', value: (b) => b.payerUpiId },
  { header: 'UTR', value: (b) => b.utr },
  { header: 'Booked at', value: (b) => b.bookedAt },
  { header: 'Paid at', value: (b) => b.paidAt },
  { header: 'Cancelled at', value: (b) => b.cancelledAt },
];

/** Bookings, each with its `event` and `user`, as CSV. */
export function bookingsToCsv(bookings) {
  return toCsv(BOOKING_COLUMNS, bookings);
}
