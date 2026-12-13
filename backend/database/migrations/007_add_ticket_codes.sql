-- 007: ticket codes. A confirmed booking gets a random ticket code, shown on
-- the ticket and encoded in its QR code, so staff can look the booking up at
-- the door. The app generates the codes (src/utils/ticketCode.js).

ALTER TABLE bookings ADD COLUMN ticket_code VARCHAR(14);

-- Codes for bookings confirmed before this migration, plus those cancelled
-- after being confirmed (paid, or from before payments existed). Same format
-- as the app's: 12 characters from the same alphabet, grouped by dashes,
-- taken from the random bytes of a v4 UUID, one UUID per booking. Bytes 6
-- and 8 are skipped: they hold the UUID's fixed version and variant bits.
WITH random_bytes AS (
  SELECT id, uuid_send(gen_random_uuid()) AS bytes
  FROM bookings
  WHERE status = 'confirmed'
     OR (status = 'cancelled' AND (paid_at IS NOT NULL OR payer_upi_id IS NULL))
)
UPDATE bookings b
SET ticket_code = (
  SELECT string_agg(
           substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(r.bytes, pos.idx) % 32 + 1, 1)
             || CASE WHEN pos.n IN (4, 8) THEN '-' ELSE '' END,
           '' ORDER BY pos.n)
  FROM unnest(ARRAY[0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13]) WITH ORDINALITY AS pos(idx, n)
)
FROM random_bytes r
WHERE r.id = b.id;

-- Every confirmed booking has a ticket. A cancelled one keeps the code it had.
ALTER TABLE bookings
  ADD CONSTRAINT bookings_ticket_code_check CHECK (status <> 'confirmed' OR ticket_code IS NOT NULL);

-- No two tickets share a code, and a code finds its booking fast.
CREATE UNIQUE INDEX bookings_ticket_code_unique ON bookings (ticket_code) WHERE ticket_code IS NOT NULL;

-- Text an email shows as a QR code image. The image is made when the email is
-- sent, so the outbox stores only the text.
ALTER TABLE email_outbox ADD COLUMN qr_code VARCHAR(255);
