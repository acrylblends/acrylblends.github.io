# Physiotherapy: set up the practice in 2 to 3 hours

This guide walks through setting up a real physiotherapy practice with the Blend `acrylblends.physiotherapy`. Everything happens in the browser: create the box, read the setup code, create the admin account, enter practice facts, hours, team, treatments with session lengths and home visits, the cancellation and no-show rule, treatment series and the first appointment. No code is edited.

The demo content of the fictional "Physiotherapie Muster, Wien" is placeholder content and is fully replaced by the practice's real details. People, addresses, phone numbers, prices, prescriptions and appointments in the demo are invented.

German version: [setup-de.md](setup-de.md).

## What you need before starting

Prepare these details in advance; setup then takes about 2 to 3 hours.

| What | For which step |
| --- | --- |
| Access to WebBoxes.ai with the project the practice should run in | Create the box |
| Practice name, legal name, owner, address, phone, email | Settings > Practice & imprint |
| Acute line and name of the emergency service | Home, treatments, contact |
| VAT ID, professional title, professional association, professional regulations, supervisory authority | Imprint |
| Latitude and longitude of the practice (e.g. from OpenStreetMap: search, right click, "Share") | Map on the contact page |
| Opening hours, breaks, holidays and closures | Hours & blocks |
| Working hours and breaks of every therapist | Hours & blocks > Working hours & breaks |
| Treatments: name, session length (30, 45 or 60 minutes), description, cost note, home visit yes/no, bookable online or phone only | Treatments |
| Team: names, titles, roles, specialisations, short biographies, who may do which treatment | Settings > Therapists |
| Team accounts (name, email, password, role) | Settings > Team |
| Texts for every page in German and English, and the cancellation/no-show rule | Content & hero |
| Hero video: a YouTube link or your own file (mp4/webm, at most 25 MB) with usage rights, or no video | Content & hero |
| A preferred slot for the first test booking and a test series code | First appointment |

Time plan as a guide:

| Step | Time |
| --- | --- |
| 1. Create and open the box | 10 minutes |
| 2. Read the setup code | 5 minutes |
| 3. Create the admin account | 5 minutes |
| 4. Enter practice and imprint facts | 20 minutes |
| 5. Opening hours, closures and working hours | 25 minutes |
| 6. Therapist profiles and team accounts | 25 minutes |
| 7. Treatments, session lengths and home visits | 20 minutes |
| 8. Texts in German and English, cancellation/no-show rule | 40 minutes |
| 9. Set the hero video (or leave it empty on purpose) | 10 minutes |
| 10. Check the series, book and accept the first appointment, remove demo data | 20 minutes |

## 1. Create and open the box

1. Sign in at [webboxes.ai](https://webboxes.ai) and open the project the practice website should run in.
2. Create a new box and choose `https://github.com/acrylblends/23-physiotherapy` as the source. Pick a lower-case name with hyphens, for example `physio-muster-wien`.
3. Wait until the box is ready. The first build takes about a minute; repository boxes can take up to three minutes. If nothing appears, open the box logs.
4. Open the app ("Open app" or `box_open_url`). The website runs in the box under `/app`. All admin addresses in this guide are relative to it: `/admin/anmeldung` is `/app/admin/anmeldung` in the box.

To test on your own machine (no box, no `/app` prefix):

```sh
git clone https://github.com/acrylblends/23-physiotherapy
cd 23-physiotherapy
npm install
npm start        # prints the address, normally http://127.0.0.1:3100
```

## 2. Read the setup code

On first start the app generates a one-time setup code. It is shown:

- in the box logs (console) as `physiotherapy: first-run setup code: ...`,
- in the file `SETUP-CODE.txt` in the app folder (on webboxes.ai under the box's files).

Alternatively set the environment variable `PHYSIO_SETUP_CODE` before the first start. The code works once: setup is closed after the first account exists.

## 3. Create the admin account

1. Open `/admin/anmeldung`; on the first visit the app redirects to `/admin/einrichten`.
2. Enter the setup code, your name, email address and a password (at least 8 characters), then choose "Konto anlegen und anmelden".

<img src="admin-setup-light-1440.png" alt="First-run setup: form with setup code, name, email and password" width="720">

You are now the administrator. The dashboard shows today's appointments, open requests, confirmed appointments over the next seven days, the mail status and the hero video link.

<img src="admin-dashboard-light-1440.png" alt="Admin dashboard with open requests, today's appointments, hero video link and next steps" width="720">

## 4. Enter practice and imprint facts

1. Open "Einstellungen" (Settings).
2. Under "Praxis & Impressum" enter the real details: practice name, legal name, owner, street, postcode, city, country, phone, acute line, emergency service, email, website, VAT ID, professional title, professional association, professional regulations, supervisory authority, and the map latitude and longitude.
3. Choose "Praxisangaben speichern". The details appear in the imprint, privacy policy, contact area and emails.

<img src="admin-settings-light-1440.png" alt="Settings: practice and imprint facts, therapists, online booking, team, demo data" width="720">

## 5. Opening hours, closures and working hours

1. Open "Zeiten & Sperren" (Hours & blocks).
2. Enter opening hours per weekday; breaks and several windows per day are possible.
3. Add closures and holiday ranges under closures.
4. Add blocked times (e.g. training) for the whole practice or one person.
5. For each therapist set the weekly working windows and their own breaks under "Arbeitszeiten".

<img src="admin-hours-light-1440.png" alt="Hours & blocks: opening hours, working-hours links, closures and blocked times" width="720">

<img src="admin-staff-schedule-light-1440.png" alt="Working hours and breaks of one therapist" width="720">

The free slots of online booking are calculated from exactly these values, the treatments' session lengths and existing appointments.

## 6. Therapist profiles and team accounts

1. Under Settings > "Therapeut:innen" choose "Bearbeiten" on a demo profile and set name, title, role (German/English), **specialisations** (German/English), biography (German/English), allowed treatments, order and active. The specialisations appear on the team page.
2. Use "＋ Neue:r Therapeut:in" to add more profiles. The id is derived from the name (umlauts transliterated) and numbered when needed; then set working hours under "Arbeitszeiten".
3. Switch demo profiles that no longer work at the practice to inactive.

<img src="admin-practitioners-light-1440.png" alt="Editing a therapist profile: name, title, roles, specialisations, biographies, allowed treatments, order, active, link to working hours" width="720">

<img src="admin-practitioner-new-light-1440.png" alt="Adding a therapist: empty profile form with specialisations, allowed treatments, order and active" width="720">

### Team accounts

Under Settings > "Team" create more accounts: name, email, password (at least 8 characters) and the role "Team" or "Administrator". New accounts can sign in at once.

### Forgot password

"Passwort vergessen?" on the sign-in page opens `/admin/passwort-vergessen`. After entering the email address the app sends a link valid for 30 minutes and usable once. The answer is the same for unknown addresses. A successful password reset signs out every session of the account.

<img src="admin-forgot-light-1440.png" alt="Forgot password: enter email address and request the link" width="720">

<img src="admin-reset-light-1440.png" alt="Set a new password via the single-use link" width="720">

## 7. Treatments, session lengths and home visits

1. Open "Leistungen" (Treatments). The demo treatments cover initial assessment, individual therapy 30/45/60 minutes, manual therapy, neurological physiotherapy, manual lymphatic drainage, home visit 60 minutes and the acute pain appointment.
2. On "Bearbeiten" edit the German and English name and description, the **session length** (only 30, 45 or 60 minutes), the cost note, "Online buchbar", "Nur telefonisch (Akut)", **"Hausbesuch"** and the order.
3. Checking "Hausbesuch" means that booking this treatment asks for the patient's address (street, postcode, city), stores it and shows it in the admin and the email.
4. "Nur telefonisch (Akut)" shows the phone number instead of the booking form.
5. Use "＋ Neue Leistung" to add your own treatments.

<img src="admin-treatments-light-1440.png" alt="Treatments: list of all treatments with session length, home visit and online booking" width="720">

## 8. Texts, cancellation/no-show rule and hero video

1. Open "Inhalte & Hero" (Content & hero). Every page has a group with all texts in German and English; saved texts are public at once.
2. Open the group "Termin buchen" and check and adapt the **cancellation and no-show rule** ("Absage & Nichterscheinen"). It is shown on the booking page and the manage page and matches how a used session is counted.
3. Check the remaining page texts in German and English, in particular the privacy policy which includes a section about the prescription and series.
4. Hero video: set a YouTube link, upload your own file (mp4 or webm, at most 25 MB) and choose it as the hero, or leave the source as "Kein Video". The demo starts without a video and shows the designed artwork.

<img src="admin-content-light-1440.png" alt="Content & hero: page groups, hero video source and preview" width="720">

<img src="admin-content-editor-light-1440.png" alt="Text editor: German and English side by side, cancellation and no-show rule under Termin buchen" width="720">

## 9. Treatment series and home visits

- **Upload a prescription:** at online booking patients can upload a prescription as PDF, JPEG or PNG (at most 5 MB) and enter the number of sessions (e.g. 6). The file is stored privately and served only through the admin; it is never public.
- **Series code:** after the first booking the confirmation page (and the email) shows the series code, e.g. `SER-ABC123`, and how many sessions are left. With that code and the same email address patients book the further sessions. Staff can also enter a series code on "Neuer Termin" or upload a new prescription.
- **Counting:** a session counts while the appointment is requested, confirmed, completed or no-show. A cancellation or an expired appointment releases the session; an appointment booked afterwards for it counts once. The remaining count never goes below zero; when no session is left, another booking with the code is refused.
- **Admin:** under "Serien" you see every series with sessions, counted, remaining and the link "PDF öffnen" (or JPEG/PNG). The download is available only to signed-in team members (and inside a WebBoxes box to people with the platform's `box.admin` permission).
- **Home visits:** for a "Hausbesuch" treatment (or your own home visit treatment) enter the patient's address; it appears in the booking detail and the email.

<img src="admin-series-light-1440.png" alt="Series & prescriptions: all series with sessions, counted, remaining and the protected prescription link" width="720">

## 10. Book and accept the first appointment, remove demo data

1. Open `/termin` in a private browser window and walk through the flow: choose treatment, therapist, free time, details, optionally upload a prescription or enter a series code, consent, send.

<img src="booking-step1-light-1440.png" alt="Booking step 1: choose a treatment with its session length" width="720">

<img src="booking-step2-light-1440.png" alt="Booking step 2: therapist, date and free times" width="720">

<img src="booking-step3-light-1440.png" alt="Booking step 3: details, prescription and series, cancellation and no-show rule" width="720">

2. For a home visit treatment the home visit address fields appear as well.

<img src="booking-homevisit-light-1440.png" alt="Booking a home visit with address fields" width="720">

3. The confirmation page shows the reference, appointment details, the series code with remaining sessions, the manage link and the calendar link.

<img src="booking-confirmation-light-1440.png" alt="Confirmation page with series code and remaining sessions" width="720">

4. In the admin under "Termine" open the request, check it and choose "Anfrage annehmen". The booking detail also shows the series and prescription link.

<img src="admin-booking-detail-light-1440.png" alt="Booking detail with series, prescription link and actions" width="720">

5. Create a staff appointment under "Neuer Termin" (confirmed at once), with home visit address, prescription and series code as needed.

<img src="admin-new-booking-light-1440.png" alt="New booking with home visit address, prescription and series code" width="720">

6. When everything fits, click "Demo-Daten entfernen" under Settings > "Demo-Daten". This removes the fictional demo appointments and the demo series with its demo prescription; real appointments, treatments, hours and content stay untouched, and no emails are sent.

## Operation and privacy

- **Backups:** back up the SQLite file (in a WebBoxes box `data/physiotherapy.sqlite`, otherwise through `PHYSIO_DB`) **and** the `prescriptions/` folder in the app folder. Series rows point at those private files.
- **Email:** without setup every mail goes to the local outbox (visible only in the admin, nothing leaves the server). In a WebBoxes box the mail connector can be used; otherwise SMTP through the `SMTP_*` or `EMAIL_*` environment variables.
- **Prescriptions:** only PDF, JPEG or PNG up to 5 MB are accepted (checked by file content). The files are never served publicly; only through `/admin/serien/verordnung/<id>` with a session or `box.admin` permission.
- **Before going live:** remove all demo data, check practice facts and legal texts, adapt the privacy policy to your practice, use a strong admin password and set `PUBLIC_ORIGIN` if the practice runs under its own address.
