-- 005: events get an end date and time, so users know how long an event runs.

ALTER TABLE events ADD COLUMN ends_at TIMESTAMPTZ;

-- Events created before this migration had no end time: assume three hours.
UPDATE events SET ends_at = starts_at + INTERVAL '3 hours';

ALTER TABLE events ALTER COLUMN ends_at SET NOT NULL;

-- Business rule: an event ends after it starts. Enforced here too, so a partial
-- update that moves only one of the two times can never break it.
ALTER TABLE events
  ADD CONSTRAINT events_ends_after_starts_check CHECK (ends_at > starts_at);
