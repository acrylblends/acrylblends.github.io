# Dental Clinic: set up your practice in 2-3 hours

This guide walks step by step through setting up a real dental practice with the Blend `acrylblends.dental-clinic`. Everything happens in the browser: create the box, read the setup code, create the admin account, enter the practice facts, hours, team, treatments and texts, load the hero video, and accept the first booking. No code is edited.

The demo content of the fictional "Zahnarztpraxis Dr. Muster, Wien" is placeholder content and is fully replaced by the practice's own details. People, addresses, phone numbers, prices and appointments in the demo are invented.

Deutsche Fassung: [setup-de.md](setup-de.md).

## What to have ready before you start

Collect these details first; then the setup takes about 2 to 3 hours. The admin interface is in German; the German labels are named in parentheses.

| What | Which step |
| --- | --- |
| Access to WebBoxes.ai with the project where the practice should run | Create the box |
| Practice name, legal name, owner, address, phone, email | Settings > Praxis & Impressum |
| Emergency phone number and name of the emergency service | Emergency page, treatments, home page |
| UID number, professional title, chamber, professional law, supervisory authority | Imprint |
| Latitude and longitude of the practice (e.g. from OpenStreetMap: search the place, right click, "Share map") | Map on the contact page |
| Opening hours, breaks, holidays and closure days | Zeiten & Sperren |
| Working hours and breaks of every practitioner | Zeiten & Sperren > Arbeitszeiten & Pausen |
| Treatments: name, duration, description, cost note, bookable online or phone only | Leistungen |
| Team: names, titles, roles, focus areas, short biographies, who may treat what | Einstellungen > Behandler:innen |
| Access for the practice team (name, email, password, role) | Einstellungen > Team |
| Texts for every page, in German and English | Inhalte & Hero |
| Hero video: a YouTube link or an own file (mp4/webm, at most 25 MB) with usage rights | Inhalte & Hero |
| A preferred time for the first test booking | First booking |

Time plan as a guide:

| Step | Time |
| --- | --- |
| 1. Create and open the box | 10 minutes |
| 2. Read the setup code | 5 minutes |
| 3. Create the admin account | 5 minutes |
| 4. Enter practice and imprint facts | 20 minutes |
| 5. Opening hours, closure days and working hours | 25 minutes |
| 6. Practitioner profiles and team accounts | 25 minutes |
| 7. Treatments and durations | 20 minutes |
| 8. Review the texts in German and English | 40 minutes |
| 9. Set the hero video | 10 minutes |
| 10. Book and accept the first appointment, remove demo bookings | 20 minutes |

## 1. Create and open the box

1. Sign in at [webboxes.ai](https://webboxes.ai) and open the project where the practice website should run.
2. Create a new box and choose the public repository `https://github.com/acrylblends/23-dental-clinic` as its source. Use a lowercase name with hyphens, for example `praxis-muster-wien`.
3. Wait until the box is ready. The first build takes about a minute; boxes built from a repository can take up to three minutes. If nothing appears, open the box logs.
4. Open the app ("Open app" or `box_open_url`). Inside the box the website runs under the path `/app`. Every admin address in this guide is relative to that: `/admin/anmeldung` means `/app/admin/anmeldung` in the box.

To try it on your own machine (no box, no `/app` prefix):

```sh
git clone https://github.com/acrylblends/23-dental-clinic
cd 23-dental-clinic
npm install
npm start        # prints its address, normally http://127.0.0.1:3100
```

## 2. Read the setup code

On first boot the app generates a one-time setup code with 128 random bits. Only its SHA-256 hash is stored, in `setup-code.json` in the app folder. You find the plain code in two places:

- **In the box:** in the box files (via webboxes.ai or `box_file_read`), at the top of the workspace in `SETUP-CODE.txt`.
- **In the logs:** in the console or box logs, in the line `dental-clinic: first-run setup code: ...`.

Locally the line is printed in the terminal and the code is in `.acrylblends/SETUP-CODE.txt` in the project folder.

Alternatively set the environment variable `DENTAL_SETUP_CODE` to a value of your choice before the first start; that code is used and no plain code is written.

The code works once. After the first account is created the files are deleted and setup is closed. Five wrong tries lock the form for 15 minutes.

## 3. Create the admin account

1. Open `/admin/anmeldung`. While no account exists yet, the page redirects to `/admin/einrichten`.
2. Enter the setup code, name, email address and a password (at least 8 characters, twice) and click "Konto anlegen und anmelden" (create account and sign in). The account is an administrator and can create further accounts later.

<img src="admin-setup-light-1440.png" alt="First-run setup: form with setup code, name, email and password" width="720">

3. You are signed in and see the overview ("Übersicht"). Use "Abmelden" at the top right to sign out; sign in again at `/admin/anmeldung`.

<img src="admin-dashboard-light-1440.png" alt="Admin dashboard with open requests, today's appointments, hero video link and next steps" width="720">

**Important:** create the account before sharing the box address. Whoever enters the code first becomes the administrator.

## 4. Enter practice and imprint facts

Click "Einstellungen" on the left and fill in every field in the section "Praxis & Impressum":

- **Practice and contact:** Praxisname, Rechtlicher Name, Inhaber:in, Straße, PLZ, Ort, Land, Telefon, Notfallnummer, Notdienst (Bezeichnung), E-Mail, Website (öffentliche Adresse), Karte: Breiten- und Längengrad (latitude and longitude).
- **Imprint (ECG and MedienG):** UID-Nummer, Berufsbezeichnung, Kammer, Berufsrechtliche Vorschriften, Aufsichtsbehörde.

Click "Praxisangaben speichern" (save practice details). The changes are visible on the website at once: home page, contact, footer, imprint, privacy policy and the emails to patients.

<img src="admin-settings-light-1440.png" alt="Settings: practice and imprint facts, practitioners, online booking, team, demo data" width="720">

Then check the pages `/impressum` and `/datenschutz` in the browser. The texts of the "Rechtliches" group (section "Rechtliches" under Inhalte & Hero) are demo templates and must be adapted to the practice. Legal responsibility for the imprint and privacy policy stays with the practice.

The same "Einstellungen" page holds the **Online-Buchung** (online booking) rules:

| Setting | Meaning | Default |
| --- | --- | --- |
| Vorlaufzeit in Minuten | How soon before now nobody can book online | 120 |
| Buchbar bis Tage im Voraus | How far into the future appointments are offered | 90 |
| Raster in Minuten | Spacing between offered start times | 15 |
| Reservierung offener Anfragen in Stunden | How long an unanswered request holds its slot; afterwards it is released automatically and the patient is informed by email | 48 |
| Erinnerung Tage vorher | When a confirmed patient gets the reminder | 1 |
| Anfragen automatisch bestätigen | Without a tick the team confirms every request by hand | off |

Leave "automatically confirm" off while the team wants to review requests. Click "Buchungsregeln speichern".

## 5. Opening hours, closure days and working hours

Under "Zeiten & Sperren" (hours and blocks):

1. **Ordinationszeiten:** enter up to two time windows per weekday (for example Monday to Thursday 08:00-12:00 and 13:00-17:00, Friday 08:00-12:00). "Ordinationszeiten speichern".
2. **Arbeitszeiten & Pausen:** click "Bearbeiten" next to each practitioner and enter the working windows per weekday and up to two breaks. Breaks are lunch breaks or other regular interruptions. "Arbeitszeiten speichern".
3. **Urlaub, Feiertage & Schließtage:** the starter data contains Austrian public holidays 2026 to 2028 and a demo summer closure. Add the real holidays and every day the practice is closed (Von, Bis, Bezeichnung, "Sperre hinzufügen"). Delete unneeded demo entries with "Entfernen", especially "Betriebsurlaub (Demo)".
4. **Gesperrte Zeiten (einzelne Tage):** for meetings, training or single absences enter date, start, end, "Wer" (one person or the whole practice) and reason. "Zeit sperren".

<img src="admin-hours-light-1440.png" alt="Hours and blocks: opening hours, working hours links, closure days and blocked times" width="720">

<img src="admin-staff-schedule-light-1440.png" alt="Working hours and breaks of one practitioner" width="720">

All changes apply to the free slots of online booking at once. A time is free only if the practice is open, the person is working according to their schedule, no break, block or closure applies, and no appointment occupies the slot. The times are Vienna wall-clock time (Europe/Vienna), also across the daylight saving change.

## 6. Team: profiles and accounts

These are two separate things.

**Practitioner profiles** (public team page and online booking): under "Einstellungen" in the section "Behandler:innen" click "Bearbeiten" on each of the three demo profiles:

- Name and title (e.g. "Zahnärztin")
- Role and focus areas in German and English
- Short biography in German and English
- "Darf behandeln": tick which treatments this person may carry out. Nothing ticked means all treatments.
- Order and the "Aktiv" checkbox. Untick demo profiles that are not needed; they disappear from the website and from online booking.

"Profil speichern". Changes apply at once. The profile page also has an "Arbeitszeiten" button that goes straight to this person's working hours.

<img src="admin-practitioners-light-1440.png" alt="Practitioner profile editor: name, title, roles, focus areas, biographies, allowed treatments, order, active, link to working hours" width="720">

For more people (more than three) click "＋ Neue Behandler:in" in the section "Behandler:innen", fill in the form (name required, the rest as above) and click "Profil anlegen". The id for the address is derived from the name; a number is appended if the name repeats. Then the new profile opens: via "Arbeitszeiten" (or "Zeiten & Sperren > Arbeitszeiten & Pausen") enter the working hours. Without working hours the person does not appear in online booking; on the team page they are visible at once while active.

<img src="admin-practitioner-new-light-1440.png" alt="Add a practitioner: empty profile form with allowed treatments, order and active" width="720">

**Team accounts** (sign-in for the admin): in the section "Team" enter name, email, a password (at least 8 characters) and choose the role: "Team" for staff, "Administrator" for people who create accounts and may change everything. "Konto anlegen". The person can sign in at `/admin/anmeldung` at once.

**Forgot password?** On the sign-in page at `/admin/anmeldung` the link "Passwort vergessen?" opens `/admin/passwort-vergessen`. Enter the email address of the team account and click "Link anfordern". The app sends an email with a link to set a new password. The link is valid for 30 minutes, works once and opens `/admin/passwort-neu`; saving the new password signs out every active session of the account. The answer is always the same ("Wenn ein Konto mit dieser E-Mail-Adresse existiert ...") so strangers cannot learn which addresses are registered; for the same address only one email is sent per minute. Delivery uses the same route as the patient emails (WebBoxes mail connector or SMTP). While only the local outbox is active (the dashboard says so), no email arrives; set delivery up as described in step 10 before the team needs the link. Deleting an account or changing a password directly in the admin is not possible yet.

<img src="admin-forgot-light-1440.png" alt="Forgot password: enter the email address and request a link" width="720">

<img src="admin-reset-light-1440.png" alt="Set a new password through the single-use link" width="720">

**Working hours** of each person are not edited here but under "Zeiten & Sperren > Arbeitszeiten & Pausen" (step 5).

## 7. Treatments and durations

Under "Leistungen" every treatment is listed with duration, cost note, online bookability and order. "Bearbeiten" lets you change:

- Slug (address of the treatment, e.g. `prophylaxe`; lowercase letters, digits and hyphens only)
- Duration in minutes (determines how long an appointment occupies the calendar and how many start times are offered)
- Name and description in German and English
- Cost note in German and English (e.g. "€ 90,-", "auf Kassa", "nach Aufwand")
- "Online buchbar": without the tick the treatment appears on the website but cannot be booked online
- "Nur telefonisch (Notfall)": shows the emergency phone number instead of the booking form. This is how the demo treatment "Zahnnotfall" is set up; enter the real emergency number first (step 4).
- "Aktiv" and order

"Leistung speichern". Create new treatments with "Neue Leistung". Review the demo treatments (Kontrolle, Prophylaxe, Füllung, Wurzelbehandlung, Implantat, Ästhetik, Kinder, Angstpatient:innen, Notfall) and adapt duration, texts, prices and availability to the practice. The cost notes are demo values.

<img src="admin-treatments-light-1440.png" alt="Treatments: list of all treatments with duration and online bookability" width="720">

## 8. Texts in German and English

Under "Inhalte & Hero" you see every text of the website, grouped by area:

- Marke & Navigation
- Startseite
- Leistungen
- Team
- Praxis
- Neue Patient:innen
- Versicherung
- Fragen & Antworten
- Kontakt
- Termin buchen
- Rechtliches

Click an area and all texts of that area appear side by side in German and English. "Texte speichern und veröffentlichen" (save and publish) makes the changes live at once.

<img src="admin-content-light-1440.png" alt="Content and hero: hero video source and all text areas" width="720">

<img src="admin-content-editor-light-1440.png" alt="Text editor: German and English side by side" width="720">

Notes:

- German is the main language at `/`, English lives at `/en`. Fill in both languages; empty English fields fall back to the German text.
- Stay factual: no superlatives, no promises of results or guarantees. Austrian advertising rules for dentists are strict about both. The demo texts are written accordingly.
- The demo texts mention "Dr. Muster" and demo addresses. Go through Marke & Navigation, Startseite, Team, Praxis, Versicherung, Kontakt and Rechtliches until no demo details are left.
- Other images (team photos, practice rooms) cannot be replaced in the admin yet: the team page shows initials, the hero area shows the designed artwork, and the remaining images are SVG graphics of the Blend. Own photos need a developer step today.

## 9. Set the hero video

The video in the home page header can be set in two ways:

- **Quick:** on the overview (/admin) in the section "Hero-Video der Startseite" enter a YouTube link and click "Video speichern". Saving an empty link removes the video.
- **With all options:** under "Inhalte & Hero" in the section "Hero-Video der Startseite": choose the video source (YouTube-Link, Hochgeladene Datei or Kein Video), enter a YouTube link, start second, "Video wiederholen" and save with "Hero-Video speichern". Upload an own file (mp4 or webm, at most 25 MB) with "Video hochladen"; it is stored in the app folder under `media/` and served with byte ranges.

<img src="admin-content-light-1440.png" alt="Hero video settings: source, YouTube link, file, start second, loop" width="720">

How the video behaves on the website:

- A YouTube link is embedded privacy-friendly through `youtube-nocookie.com`, muted, looped and without controls. The start second is applied.
- The video loads only after visitors agree to external media in the cookie banner or on the cookie page. Before that, and when the system asks for reduced motion, they see the designed hero artwork with the "Video laden" button.
- The demo starts with the royalty-free video <https://youtu.be/jCv3VOH2HHE> ("Dental Clinic Dubai | Promo Video | Cinegenic"). Use only own or explicitly licensed material for the real practice and record the source in [CREDITS.md](CREDITS.md). Check the license before going public.

<img src="home-light-1440.png" alt="Home page: hero with video area, promise, treatments and team" width="720">

## 10. Email, first booking, remove demo bookings

### Set up email delivery

Without setup, all patient emails only land in the local outbox (`mail_outbox` in the database); nothing is sent, and the admin overview says so. For real delivery:

- **Through WebBoxes:** connect the Gmail connector in the organization and allow it for this box, including the permission to send ("darf senden"). The box picks up the broker credentials itself (`WEBBOXES_BROKER_URL`, `WEBBOXES_BOX_TOKEN`).
- **Or through SMTP:** set the environment variables `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_SENDER` (or `SMTP_*`) in the box.

Check delivery with the first test booking: the email must arrive at the recipient and contain a calendar attachment (`.ics`) and the manage link. Links in the email use the public address (`PUBLIC_ORIGIN`, otherwise the website address from the settings or the box host). With an own domain set `PUBLIC_ORIGIN=https://praxis.example` beforehand, and `TRUST_PROXY=1` when an HTTPS proxy sits in front.

### Remove demo bookings

The starter data creates fictional demo appointments and demo requests on the next open days. Remove them under "Einstellungen" > "Demo-Daten" with "Demo-Termine entfernen". Real appointments, treatments, hours and content stay untouched, and no emails are sent.

### Book the first appointment yourself and accept it

1. Open the website in a private window (or on a phone) and click "Termin online buchen", e.g. `/termin`.
2. Choose a treatment, then the practitioner (one person or "Egal"), a date and a free start time. The offered times come from opening hours, working hours, breaks, blocks, closures and existing appointments.

<img src="booking-step2-light-1440.png" alt="Online booking step 2: practitioner, date and free start times" width="720">

3. On the details page enter name, phone, email, "Neue:r Patient:in" or "Bekannt", an optional note and the privacy consent checkbox. No health data is asked. "Terminanfrage senden" sends the request.

<img src="booking-step3-light-1440.png" alt="Online booking step 3: contact details, note, privacy consent" width="720">

4. The confirmation page shows the reference, the manage link and the calendar download. The slot is held for the default 48 hours until the team accepts or rejects the request. Without an answer the request is released automatically afterwards and the patient is informed by email.

<img src="booking-confirmation-light-1440.png" alt="Booking confirmation page with reference, manage link and calendar download" width="720">

5. In the admin under "Termine" or on the overview the request appears under "Offene Anfragen" (open requests). The overview shows it at once; the day view shows appointments in columns per practitioner, together with breaks and blocks.

<img src="admin-bookings-day-light-1440.png" alt="Appointments day view: columns per practitioner with appointments, breaks and blocks" width="720">

6. Click the request. The detail view holds all details, the history and the actions: "Anfrage annehmen" (accept request), move (date, time, practitioner, treatment, with "Verschieben & Patient:in informieren"), cancel (with a reason, "Absagen & Patient:in informieren"), "Abschließen" (complete) and "Nicht erschienen" (no-show).

<img src="admin-booking-detail-light-1440.png" alt="Appointment detail with accept request, move, cancel, complete and no-show" width="720">

7. "Anfrage annehmen" confirms the appointment and sends the patient an email with a calendar file (.ics) and the manage link. The manage link leads to the page where the patient can cancel or move the appointment to another free time. The day before, the app sends one reminder email for confirmed appointments.

<img src="booking-manage-light-1440.png" alt="Patient manage page: cancel or move the appointment" width="720">

8. Your team can also enter appointments itself: "Termine" > "Neuer Termin". Such appointments are confirmed at once.

9. The demo bookings are gone by now (see above); if not, remove them now under "Einstellungen" > "Demo-Daten".

### Final checks

- Click through the home page in German and English (`/` and `/en`), all treatments, team, practice, new patients, insurance, FAQ, contact, imprint, privacy policy and cookie settings.
- Click phone and emergency numbers: they must open the phone app on a mobile phone.
- The map on the contact page and the hero video load only after consent to external media; before that the designed area appears.
- The imprint and privacy policy contain the real practice details, no demo details.
- No demo appointments are left in the calendar, and no demo names, addresses or prices are left on the website.
- The test appointment is accepted, the email with the calendar file arrived, and the manage link works.

## Agent tools and approval

Inside WebBoxes the box agent can propose changes to texts and settings (tools `site.overview`, `site.get_content`, `site.list_proposals`, `site.propose_content_change`, `site.propose_settings_change`). Nothing gets published until a signed-in team member approves it under "Vorschläge" with "Genehmigen und veröffentlichen" or rejects it with "Ablehnen". The agent cannot change appointments, read patient data or manage accounts. The HTTP interface under `/app/operations/...` answers only the WebBoxes broker or the box agent; every other request gets 401.

<img src="admin-proposals-light-1440.png" alt="Proposals: the agent's change proposals with old and new value, approve or reject" width="720">

## What the admin cannot do yet

- Upload and replace own images besides the hero video (team photos, practice rooms, alt texts).
- Delete accounts or change the role of an existing account.
- Receive incoming email at a box's own address.

## Data and backup

All data lives in the SQLite file `data/dental-clinic.sqlite` in the app folder of the box (in the platform's data area for the box). A backup is a copy of this file while the app is stopped. For a fresh start with pure demo data, delete the file and restart the app.

See also [README](../README.md), [CREDITS.md](CREDITS.md) and [setup-de.md](setup-de.md).
