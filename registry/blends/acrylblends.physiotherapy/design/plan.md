# Physiotherapy Blend - design plan

Status: built (2026-12-19). 2026-12-19.

## Product

One ACRYL Blend for a physiotherapy practice: a public website (German first, English second), online booking, and a practice admin behind sign-in for the team. Demo content is the fictional practice "Physiotherapie Muster, Wien" with invented people, address, phone, prices and a demo prescription; no real patient data. The Blend is the template for a real physiotherapy practice: facts, texts, treatments and media are changed in the admin, not in code.

Built with the current framework: create-blends 1.7.55, every feature is a Cordis plugin folder `plugins/<name>/` with a row in `blend.yaml`; `src/` only composes the app; data on the `db` port (SQLite); `@acryldev/webboxes-kit` 0.2.1 for `permissions.may`. Runs standalone (`npm start`), in the ACRYL frame (`npm run dev`), and as a WebBoxes.ai box.

## Reused from 23-dental-clinic

- Booking engine: pure availability (`plugins/booking/domain.ts`), lifecycle (request, accept, cancel, move, complete, no-show, hold expiry, reminders), conflict-safe transaction, calendar file, emails.
- Setup code, team accounts, password resets (single-use emailed link, 30 minutes), admin shell and pages, therapist profiles (edit and add), content editor and hero media, proposals approval, HTTP agent operations served through `@acryldev/webboxes-kit` 0.2.1 `kit.handle` in a box (signed broker calls at `/operations/<name>` and `/app/operations/<name>`).
- German-first structure, legal pages, cookie consent and consent-gated external media, light/dark theme, tests under three timezones, 390/1440 px screenshots.

## Physiotherapy specifics

- **Session lengths 30/45/60 minutes**: every treatment has one of these lengths (`SESSION_LENGTHS`); the treatments admin offers a select and the service refuses anything else. Demo treatments cover all three lengths.
- **Treatment series on a prescription**: a series has a code (`SER-XXXXXX`), patient details and a total session count (e.g. 6 on one Verordnung). Uploading a prescription with a booking creates the series; later bookings give the series code (same patient email). `remainingSessions = max(0, total - counted)` is derived from bookings in `requested`, `confirmed`, `completed` or `no_show`; cancelled and expired bookings release their session and rebooking counts once, so the count never goes below zero and a cancelled-and-rebooked session is never counted twice. A new booking is refused when no sessions are left.
- **Private prescription upload**: PDF, JPEG or PNG only (checked by magic bytes, never by name or browser type), at most 5 MB (`MAX_PRESCRIPTION_BYTES`), plus body-size middleware. Stored as `<app home>/prescriptions/<uuid>.<ext>` (mode 0600), never under `/media`. Served only by `/admin/serien/verordnung/:id`: admin session cookie locally, or `permissions.may(request, 'box.admin')` through `@acryldev/webboxes-kit` inside a box; fail closed otherwise. The admin series page lists series with total, counted and remaining sessions and the download link.
- **Home visits**: a treatment can be flagged `homeVisit` (demo "Hausbesuch 60 Min."); the booking form then asks for street, postcode and city, stores them on the booking, shows them in admin, confirmation and the email.
- **Therapist specialisations**: `specialtyDe`/`specialtyEn` holds the therapist's specialisations (e.g. "Manuelle Therapie, Orthopädie, Rehabilitation nach Operationen"), shown on the team page and editable in settings; allowed treatments restrict who can be booked for which treatment.
- **No-show rule text**: editable content keys `booking.rules.title` and `booking.rules.text` (under Termin buchen in the content editor), shown on the booking details page and the manage page, and matching how the series count treats no-shows (counted as a used session; cancellations release it).

## Data model additions (migration 003)

- `treatment_series` (id, code unique, patient_name/email/phone, total_sessions 1..30, demo flag, timestamps).
- `prescriptions` (id, series_id unique, filename, mime, bytes, stored_name unique, uploaded_at).
- `treatments.home_visit`; `bookings.series_id`, `bookings.visit_street`, `visit_zip`, `visit_city`; index on `bookings.series_id`.

## Plugins added

- `series` (service `ctx.series`): validate/store/discard prescription files, create series, resolve a series code for a booking (email match, remaining > 0), usage query, list/get, demo series seed and cleanup.
- `box` (service `ctx.box`): `permissions.may(request, 'box.admin')` via `@acryldev/webboxes-kit` 0.2.1 in a box; false locally.
- `admin-series`: `/admin/serien` list and `/admin/serien/verordnung/:id` download.

## Verification

- Tests: existing suites adapted to the physio demo data plus `test/series.test.ts` (remaining never below zero, cancel-and-rebook counted once, move/complete/no-show, code checks, file type/size rules, box permission with a fake broker fetch). All pass under UTC, America/Los_Angeles and Asia/Tokyo.
- Gallery: 52 screenshots (`docs/screenshots.json`) in light and dark, desktop 1440 px and phone 390 px.
- Store listing: prepared on a branch of `acrylblends.github.io`, not merged while the repository is private.
