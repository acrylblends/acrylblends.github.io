-- Dental Clinic: practice data, bilingual content, bookings, staff accounts and the mail outbox.

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE practitioners (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  role_de TEXT NOT NULL DEFAULT '',
  role_en TEXT NOT NULL DEFAULT '',
  specialty_de TEXT NOT NULL DEFAULT '',
  specialty_en TEXT NOT NULL DEFAULT '',
  bio_de TEXT NOT NULL DEFAULT '',
  bio_en TEXT NOT NULL DEFAULT '',
  -- Treatment ids this practitioner may do; an empty list means every treatment.
  treatment_ids TEXT NOT NULL DEFAULT '[]',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE treatments (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_de TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  duration_min INTEGER NOT NULL,
  price_text_de TEXT NOT NULL DEFAULT '',
  price_text_en TEXT NOT NULL DEFAULT '',
  bookable_online INTEGER NOT NULL DEFAULT 1,
  emergency INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

-- Practice opening windows per ISO weekday (1 = Monday .. 7 = Sunday).
CREATE TABLE opening_hours (
  id INTEGER PRIMARY KEY,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_min INTEGER NOT NULL CHECK (start_min >= 0 AND start_min < 1440),
  end_min INTEGER NOT NULL CHECK (end_min > 0 AND end_min <= 1440),
  CHECK (start_min < end_min)
);

CREATE TABLE practitioner_schedules (
  id INTEGER PRIMARY KEY,
  practitioner_id TEXT NOT NULL REFERENCES practitioners(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_min INTEGER NOT NULL CHECK (start_min >= 0 AND start_min < 1440),
  end_min INTEGER NOT NULL CHECK (end_min > 0 AND end_min <= 1440),
  CHECK (start_min < end_min)
);

-- practitioner_id NULL: a break for every practitioner (practice-wide).
CREATE TABLE breaks (
  id INTEGER PRIMARY KEY,
  practitioner_id TEXT REFERENCES practitioners(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_min INTEGER NOT NULL CHECK (start_min >= 0 AND start_min < 1440),
  end_min INTEGER NOT NULL CHECK (end_min > 0 AND end_min <= 1440),
  label TEXT NOT NULL DEFAULT '',
  CHECK (start_min < end_min)
);

CREATE TABLE closures (
  id INTEGER PRIMARY KEY,
  date_from TEXT NOT NULL,
  date_to TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  CHECK (date_from <= date_to)
);

-- practitioner_id NULL: a block for the whole practice.
CREATE TABLE blocks (
  id INTEGER PRIMARY KEY,
  practitioner_id TEXT REFERENCES practitioners(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  start_min INTEGER NOT NULL CHECK (start_min >= 0 AND start_min < 1440),
  end_min INTEGER NOT NULL CHECK (end_min > 0 AND end_min <= 1440),
  reason TEXT NOT NULL DEFAULT '',
  CHECK (start_min < end_min)
);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  treatment_id TEXT NOT NULL,
  practitioner_id TEXT NOT NULL,
  date TEXT NOT NULL,
  start_min INTEGER NOT NULL,
  duration_min INTEGER NOT NULL,
  patient_name TEXT NOT NULL,
  patient_phone TEXT NOT NULL,
  patient_email TEXT NOT NULL,
  is_new_patient INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  gdpr_consent_at TEXT NOT NULL,
  status TEXT NOT NULL,
  manage_token TEXT NOT NULL UNIQUE,
  locale TEXT NOT NULL DEFAULT 'de',
  source TEXT NOT NULL DEFAULT 'online',
  hold_expires_at TEXT,
  calendar_sequence INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX bookings_by_slot ON bookings (date, practitioner_id, status);

CREATE TABLE booking_events (
  id INTEGER PRIMARY KEY,
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  at TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT ''
);

CREATE TABLE reminders (
  booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  due_date TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (booking_id, kind, due_date)
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE mail_outbox (
  id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  text TEXT NOT NULL,
  ics TEXT,
  provider TEXT NOT NULL DEFAULT 'outbox',
  status TEXT NOT NULL DEFAULT 'outbox',
  error TEXT NOT NULL DEFAULT ''
);

CREATE TABLE content (
  key TEXT NOT NULL,
  locale TEXT NOT NULL,
  value TEXT NOT NULL,
  draft_value TEXT,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  PRIMARY KEY (key, locale)
);

CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT '',
  old_value TEXT,
  new_value TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT
);

CREATE TABLE media (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  alt_de TEXT NOT NULL DEFAULT '',
  alt_en TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
