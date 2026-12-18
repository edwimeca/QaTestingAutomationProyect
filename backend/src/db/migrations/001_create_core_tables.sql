-- Core relational schema for the EEMC Airline Web Check-in API.
-- Managed by backend/src/db/migrate.js; do not edit after it has been applied
-- to an existing database. Add a new numbered migration instead.

CREATE TABLE passengers (
  id TEXT PRIMARY KEY,
  booking_reference TEXT NOT NULL COLLATE NOCASE UNIQUE,
  surname TEXT NOT NULL COLLATE NOCASE,
  full_name TEXT NOT NULL,
  flight_number TEXT NOT NULL,
  route TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  checked_in INTEGER NOT NULL DEFAULT 0 CHECK (checked_in IN (0, 1)),
  checked_in_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (checked_in = 1 AND checked_in_at IS NOT NULL)
    OR (checked_in = 0 AND checked_in_at IS NULL)
  )
);

CREATE TABLE checkins (
  id TEXT PRIMARY KEY,
  passenger_id TEXT NOT NULL REFERENCES passengers(id) ON DELETE CASCADE,
  booking_reference TEXT NOT NULL COLLATE NOCASE,
  seat_row INTEGER NOT NULL CHECK (seat_row BETWEEN 1 AND 9),
  seat_letter TEXT NOT NULL CHECK (seat_letter IN ('A', 'B', 'C')),
  seat_label TEXT NOT NULL,
  baggage_code TEXT NOT NULL,
  frequent_flyer_number TEXT,
  confirmation_code TEXT NOT NULL UNIQUE,
  checked_in_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_checkins_passenger_id ON checkins(passenger_id);
CREATE INDEX idx_checkins_booking_reference ON checkins(booking_reference);
CREATE INDEX idx_passengers_booking_reference ON passengers(booking_reference);
