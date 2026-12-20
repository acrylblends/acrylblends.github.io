-- Physiotherapy: home-visit treatments and addresses, treatment series (a prescription's sessions) with its private prescription file.

CREATE TABLE treatment_series (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  patient_name TEXT NOT NULL,
  patient_email TEXT NOT NULL,
  patient_phone TEXT NOT NULL DEFAULT '',
  total_sessions INTEGER NOT NULL CHECK (total_sessions >= 1 AND total_sessions <= 30),
  demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- One uploaded prescription per series, stored as a private file in <app home>/prescriptions/<stored_name> and served only by the admin route.
CREATE TABLE prescriptions (
  id TEXT PRIMARY KEY,
  series_id TEXT NOT NULL UNIQUE REFERENCES treatment_series(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  stored_name TEXT NOT NULL UNIQUE,
  uploaded_at TEXT NOT NULL
);

ALTER TABLE treatments ADD COLUMN home_visit INTEGER NOT NULL DEFAULT 0;

-- A booking linked to a series counts as one session while requested, confirmed, completed or no_show; cancelled and expired release it again.
ALTER TABLE bookings ADD COLUMN series_id TEXT REFERENCES treatment_series(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN visit_street TEXT NOT NULL DEFAULT '';
ALTER TABLE bookings ADD COLUMN visit_zip TEXT NOT NULL DEFAULT '';
ALTER TABLE bookings ADD COLUMN visit_city TEXT NOT NULL DEFAULT '';

CREATE INDEX bookings_by_series ON bookings (series_id);
