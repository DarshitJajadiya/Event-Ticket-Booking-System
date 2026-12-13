-- 006: simulated UPI payment. Booking first holds the seats for a short time
-- (pending_payment). Entering the UTR of the payment confirms the booking; a
-- hold that is not paid in time expires and its seats go back on sale.

ALTER TABLE bookings DROP CONSTRAINT bookings_status_check;
ALTER TABLE bookings ALTER COLUMN status TYPE VARCHAR(20);
ALTER TABLE bookings
  ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending_payment', 'confirmed', 'cancelled', 'expired'));

ALTER TABLE bookings
  ADD COLUMN payer_upi_id VARCHAR(255),
  -- When the seat hold runs out unless the booking is paid.
  ADD COLUMN expires_at   TIMESTAMPTZ,
  -- UTR (UPI transaction reference) or transaction ID the user entered.
  ADD COLUMN utr          VARCHAR(35),
  ADD COLUMN paid_at      TIMESTAMPTZ;

-- A hold always knows who pays and until when. Bookings made before this
-- migration were confirmed without a payment step, so these stay optional
-- for other statuses.
ALTER TABLE bookings
  ADD CONSTRAINT bookings_pending_payment_check
  CHECK (status <> 'pending_payment' OR (payer_upi_id IS NOT NULL AND expires_at IS NOT NULL));

-- A UTR is recorded exactly when the booking is paid.
ALTER TABLE bookings
  ADD CONSTRAINT bookings_paid_check CHECK ((utr IS NULL) = (paid_at IS NULL));

-- One payment cannot pay for two bookings.
CREATE UNIQUE INDEX bookings_utr_unique ON bookings (utr) WHERE utr IS NOT NULL;

-- A user holds seats for an event at most once at a time.
CREATE UNIQUE INDEX bookings_one_hold_per_user_event
  ON bookings (user_id, event_id) WHERE status = 'pending_payment';

-- The expiry sweep looks for holds whose time has run out.
CREATE INDEX bookings_pending_expires_at_idx ON bookings (expires_at) WHERE status = 'pending_payment';

-- Emails waiting to be sent. They are written in the same transaction as the
-- change they report, then sent by a background job that retries failures.
CREATE TABLE email_outbox (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  to_address  VARCHAR(255) NOT NULL,
  subject     VARCHAR(255) NOT NULL,
  text_body   TEXT         NOT NULL,
  html_body   TEXT         NOT NULL,
  status      VARCHAR(10)  NOT NULL DEFAULT 'pending'
              CONSTRAINT email_outbox_status_check CHECK (status IN ('pending', 'sent', 'failed')),
  attempts    INTEGER      NOT NULL DEFAULT 0,
  last_error  TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  sent_at     TIMESTAMPTZ
);

CREATE INDEX email_outbox_pending_idx ON email_outbox (id) WHERE status = 'pending';
