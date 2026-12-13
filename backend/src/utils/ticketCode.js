/**
 * Ticket codes: the code printed on a confirmed booking's ticket and encoded
 * in its QR code, which staff can look up at the door.
 *
 * Booking ids are sequential and easy to guess, so the ticket carries a
 * random code instead: 12 characters from a 32-character alphabet, 60 bits
 * from a cryptographically secure source. A unique index backs this up.
 */
const crypto = require('crypto');

// 32 characters, without 0/O and 1/I, which are easy to misread when a code
// is read out or typed. 32 divides 256, so every character is equally likely.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GROUPS = 3;
const GROUP_LENGTH = 4;

const TICKET_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

/** @returns {string} a new random code such as "K7Q9-XWD3-M2PF" */
function generateTicketCode() {
  const bytes = crypto.randomBytes(GROUPS * GROUP_LENGTH);
  const chars = [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');
  return chars.match(new RegExp(`.{${GROUP_LENGTH}}`, 'g')).join('-');
}

module.exports = { generateTicketCode, TICKET_CODE_PATTERN };
