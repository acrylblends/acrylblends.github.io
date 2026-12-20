# Physiotherapie: Die Praxis in 2 bis 3 Stunden einrichten

Diese Anleitung führt Schritt für Schritt durch die Einrichtung einer echten Physiotherapiepraxis mit dem Blend `acrylblends.physiotherapy`. Alles passiert im Browser: Box anlegen, Einrichtungs-Code lesen, Admin-Konto erstellen, Praxisangaben, Zeiten, Team, Leistungen mit Sitzungsdauern und Hausbesuchen, die Absage- und No-Show-Regel, Verordnungsserien und den ersten Termin. Es wird kein Code bearbeitet.

Die Demo-Inhalte der fiktiven "Physiotherapie Muster, Wien" sind Platzhalter und werden dabei vollständig durch die echten Angaben der Praxis ersetzt. Personen, Adressen, Telefonnummern, Preise, Verordnungen und Termine in der Demo sind erfunden.

English version: [setup-en.md](setup-en.md).

## Was Sie vor dem Start brauchen

Legen Sie sich die Angaben vorher zurecht. Dann dauert die Einrichtung etwa 2 bis 3 Stunden.

| Was | Für welchen Schritt |
| --- | --- |
| Zugang zu WebBoxes.ai mit dem Projekt, in dem die Praxis laufen soll | Box anlegen |
| Praxisname, rechtlicher Name, Inhaber:in, Adresse, Telefon, E-Mail | Einstellungen > Praxis & Impressum |
| Akutnummer und Name des Bereitschaftsdienstes | Startseite, Leistungen, Kontakt |
| UID-Nummer, Berufsbezeichnung, Berufsverband, berufsrechtliche Vorschriften, Aufsichtsbehörde | Impressum |
| Breiten- und Längengrad der Praxis (z. B. aus OpenStreetMap: Ort suchen, Rechtsklick, "Karte mitteilen") | Karte auf der Kontaktseite |
| Ordinationszeiten, Pausen, Urlaub und Schließtage | Zeiten & Sperren |
| Arbeitszeiten und Pausen jeder Therapeutin und jedes Therapeuten | Zeiten & Sperren > Arbeitszeiten & Pausen |
| Leistungen: Name, Sitzungsdauer (30, 45 oder 60 Minuten), Beschreibung, Kostenhinweis, Hausbesuch ja/nein, online buchbar oder nur telefonisch | Leistungen |
| Team: Namen, Titel, Rollen, Spezialisierungen, Kurzbiografien, wer welche Leistungen behandeln darf | Einstellungen > Therapeut:innen |
| Zugänge für das Praxisteam (Name, E-Mail, Passwort, Rolle) | Einstellungen > Team |
| Texte für alle Seiten, auf Deutsch und Englisch, und die Absage-/No-Show-Regel | Inhalte & Hero |
| Hero-Video: ein YouTube-Link oder eine eigene Datei (mp4/webm, höchstens 25 MB) mit Nutzungsrechten, oder kein Video | Inhalte & Hero |
| Wunschtermin für den ersten Testtermin und einen Test-Serien-Code | Erster Termin |

Zeitplan als Orientierung:

| Schritt | Zeit |
| --- | --- |
| 1. Box anlegen und öffnen | 10 Minuten |
| 2. Einrichtungs-Code lesen | 5 Minuten |
| 3. Admin-Konto anlegen | 5 Minuten |
| 4. Praxis- und Impressumsdaten eintragen | 20 Minuten |
| 5. Öffnungszeiten, Schließtage und Arbeitszeiten | 25 Minuten |
| 6. Therapeut:innen-Profile und Team-Zugänge | 25 Minuten |
| 7. Leistungen, Sitzungsdauern und Hausbesuche | 20 Minuten |
| 8. Texte auf Deutsch und Englisch, Absage-/No-Show-Regel | 40 Minuten |
| 9. Hero-Video setzen (oder bewusst leer lassen) | 10 Minuten |
| 10. Verordnungsserie prüfen, ersten Termin buchen und annehmen, Demo-Daten entfernen | 20 Minuten |

## 1. Box anlegen und öffnen

1. Bei [webboxes.ai](https://webboxes.ai) anmelden und das Projekt öffnen, in dem die Praxis-Website laufen soll.
2. Neue Box anlegen und als Quelle das öffentliche Repository `https://github.com/acrylblends/23-physiotherapy` wählen. Als Namen einen klein geschriebenen Namen mit Bindestrichen nehmen, zum Beispiel `physio-muster-wien`.
3. Warten, bis die Box bereit ist. Der erste Bau dauert etwa eine Minute, bei Repository-Boxen kann es bis zu drei Minuten dauern. Wenn nichts kommt, die Protokolle der Box öffnen.
4. Die App öffnen ("Open app" bzw. `box_open_url`). Die Website läuft in der Box unter dem Pfad `/app`. Alle Verwaltungsadressen in dieser Anleitung sind relativ dazu: `/admin/anmeldung` heißt in der Box `/app/admin/anmeldung`.

Zum Testen auf dem eigenen Rechner (ohne Box, ohne `/app`-Präfix):

```sh
git clone https://github.com/acrylblends/23-physiotherapy
cd 23-physiotherapy
npm install
npm start        # zeigt die Adresse, normalerweise http://127.0.0.1:3100
```

## 2. Einrichtungs-Code lesen

Beim ersten Start erzeugt die App einen einmaligen Einrichtungs-Code. Er steht:

- in den Protokollen der Box (Konsole) in der Zeile `physiotherapy: first-run setup code: ...`,
- in der Datei `SETUP-CODE.txt` im App-Verzeichnis (auf webboxes.ai unter "Dateien der Box" sichtbar).

Alternativ können Sie vor dem ersten Start die Umgebungsvariable `PHYSIO_SETUP_CODE` setzen. Der Code gilt nur einmal: Nach dem Anlegen des ersten Kontos wird die Einrichtung gesperrt.

## 3. Admin-Konto anlegen

1. `/admin/anmeldung` öffnen; beim ersten Besuch leitet die App zu `/admin/einrichten`.
2. Einrichtungs-Code, Ihren Namen, E-Mail-Adresse und ein Passwort (mindestens 8 Zeichen) eingeben und "Konto anlegen und anmelden" wählen.

<img src="admin-setup-light-1440.png" alt="Ersteinrichtung: Formular mit Einrichtungs-Code, Name, E-Mail und Passwort" width="720">

Damit sind Sie Administrator:in. Die Übersicht zeigt heute Termine, offene Anfragen, bestätigte Termine der nächsten sieben Tage, den E-Mail-Versand und den Hero-Video-Link.

<img src="admin-dashboard-light-1440.png" alt="Admin-Übersicht mit offenen Anfragen, heutigen Terminen, Hero-Video-Link und nächsten Schritten" width="720">

## 4. Praxis- und Impressumsdaten eintragen

1. "Einstellungen" öffnen.
2. Unter "Praxis & Impressum" die echten Angaben eintragen: Praxisname, rechtlicher Name, Inhaber:in, Straße, PLZ, Ort, Land, Telefon, Akutnummer, Bereitschaftsdienst, E-Mail, Website, UID-Nummer, Berufsbezeichnung, Berufsverband, berufsrechtliche Vorschriften, Aufsichtsbehörde sowie Breiten- und Längengrad der Praxis.
3. "Praxisangaben speichern" wählen. Die Angaben erscheinen im Impressum, in der Datenschutzerklärung, im Kontaktbereich und in E-Mails.

<img src="admin-settings-light-1440.png" alt="Einstellungen: Praxis- und Impressumsdaten, Therapeut:innen, Online-Buchung, Team, Demo-Daten" width="720">

## 5. Öffnungszeiten, Schließtage und Arbeitszeiten

1. "Zeiten & Sperren" öffnen.
2. Ordinationszeiten pro Wochentag eintragen; Pausen und mehrere Fenster pro Tag sind möglich.
3. Schließtage und Urlaubszeiträume unter "Schließtage & Feiertage" anlegen.
4. Gesperrte Zeiten (z. B. Fortbildung) für die ganze Praxis oder eine Person eintragen.
5. Für jede Therapeutin und jeden Therapeuten unter "Arbeitszeiten" die wöchentlichen Fenster und die eigenen Pausen setzen.

<img src="admin-hours-light-1440.png" alt="Zeiten & Sperren: Ordinationszeiten, Arbeitszeiten-Links, Schließtage und gesperrte Zeiten" width="720">

<img src="admin-staff-schedule-light-1440.png" alt="Arbeitszeiten und Pausen einer Therapeutin" width="720">

Die freien Termine der Online-Buchung werden aus genau diesen Angaben, den Sitzungsdauern der Leistungen und den bestehenden Terminen berechnet.

## 6. Therapeut:innen-Profile und Team-Zugänge

1. Unter Einstellungen > "Therapeut:innen" bei einem Demo-Profil "Bearbeiten" wählen und Name, Titel, Rolle (Deutsch/Englisch), **Spezialisierungen** (Deutsch/Englisch), Lebenslauf (Deutsch/Englisch), erlaubte Leistungen, Reihenfolge und Aktiv setzen. Die Spezialisierungen erscheinen auf der Team-Seite.
2. Mit "＋ Neue:r Therapeut:in" legen Sie weitere Profile an. Die Kennung wird aus dem Namen gebildet (Umlaute umgeschrieben) und bei Bedarf nummeriert; danach tragen Sie unter "Arbeitszeiten" die Arbeitszeiten ein.
3. Nicht mehr tätige Demo-Profile schalten Sie mit "Aktiv" aus.

<img src="admin-practitioners-light-1440.png" alt="Therapeut:innen-Profil bearbeiten: Name, Titel, Rollen, Spezialisierungen, Biografien, erlaubte Leistungen, Reihenfolge, Aktiv, Link zu Arbeitszeiten" width="720">

<img src="admin-practitioner-new-light-1440.png" alt="Neue:r Therapeut:in anlegen: leeres Profilformular mit Spezialisierungen, erlaubten Leistungen, Reihenfolge und Aktiv" width="720">

### Team-Zugänge

Unter Einstellungen > "Team" legen Sie weitere Zugänge an: Name, E-Mail, Passwort (mindestens 8 Zeichen) und Rolle "Team" oder "Administrator". Neue Konten können sich sofort anmelden.

### Passwort vergessen

Auf der Anmeldeseite führt "Passwort vergessen?" zu `/admin/passwort-vergessen`. Nach Eingabe der E-Mail-Adresse sendet die App einen Link, der 30 Minuten gültig und nur einmal verwendbar ist. Die Antwort ist für unbekannte Adressen dieselbe. Nach erfolgreichem Setzen eines neuen Passworts werden alle Sitzungen des Kontos beendet.

<img src="admin-forgot-light-1440.png" alt="Passwort vergessen: E-Mail-Adresse eingeben und Link anfordern" width="720">

<img src="admin-reset-light-1440.png" alt="Neues Passwort setzen über den einmaligen Link" width="720">

## 7. Leistungen, Sitzungsdauern und Hausbesuche

1. "Leistungen" öffnen. Die Demo-Leistungen decken Erstbefund, Einzeltherapie 30/45/60 Minuten, Manuelle Therapie, Neurologische Physiotherapie, Manuelle Lymphdrainage, Hausbesuch 60 Minuten und Akutschmerz-Termin ab.
2. Bei "Bearbeiten" ändern Sie Name und Beschreibung auf Deutsch und Englisch, die **Sitzungsdauer** (nur 30, 45 oder 60 Minuten), den Kostenhinweis, "Online buchbar", "Nur telefonisch (Akut)", **"Hausbesuch"** und die Reihenfolge.
3. Ein Häkchen bei "Hausbesuch" bedeutet: Bei der Buchung dieser Leistung wird die Adresse der Patient:in (Straße, PLZ, Ort) verlangt, gespeichert und im Admin sowie in der E-Mail angezeigt.
4. "Nur telefonisch (Akut)" zeigt statt des Buchungsformulars die Telefonnummer.
5. Mit "＋ Neue Leistung" legen Sie eigene Leistungen an.

<img src="admin-treatments-light-1440.png" alt="Leistungen: Liste aller Behandlungen mit Sitzungsdauer, Hausbesuch und Online-Buchbarkeit" width="720">

## 8. Texte, Absage-/No-Show-Regel und Hero-Video

1. "Inhalte & Hero" öffnen. Jede Seite hat einen Bereich mit allen Texten auf Deutsch und Englisch; gespeicherte Texte sind sofort öffentlich.
2. Den Bereich "Termin buchen" öffnen und die **Absage- und No-Show-Regel** ("Absage & Nichterscheinen") prüfen und an Ihre Praxis anpassen. Sie wird auf der Buchungsseite und der Terminverwaltung angezeigt und bestimmt, wie eine verbrauchte Einheit behandelt wird.
3. Die übrigen Texte der Seiten (Startseite, Leistungen, Team, Praxis, Neue Patient:innen, Verordnung, Fragen, Kontakt, Rechtliches) auf Deutsch und Englisch prüfen; insbesondere die Datenschutzerklärung enthält einen Abschnitt zur Verordnung und Serie.
4. Hero-Video: entweder einen YouTube-Link setzen, eine eigene Datei (mp4 oder webm, höchstens 25 MB) hochladen und als Hero wählen, oder die Videoquelle auf "Kein Video" lassen. Die Demo startet ohne Video und zeigt die gestaltete Fläche.

<img src="admin-content-light-1440.png" alt="Inhalte & Hero: Seitenbereiche, Hero-Videoquelle und Vorschau" width="720">

<img src="admin-content-editor-light-1440.png" alt="Texteditor: Deutsch und Englisch nebeneinander, Absage- und No-Show-Regel unter Termin buchen" width="720">

## 9. Verordnungsserien und Hausbesuche

- **Verordnung hochladen:** Patient:innen können bei der Online-Buchung eine Verordnung als PDF, JPEG oder PNG (höchstens 5 MB) hochladen und die Zahl der Einheiten angeben (z. B. 6). Die Datei wird privat gespeichert und nur über die Verwaltung ausgeliefert; sie ist nie öffentlich.
- **Serien-Code:** Nach der ersten Buchung zeigt die Bestätigung (und die E-Mail) den Serien-Code, z. B. `SER-ABC123`, und wie viele Einheiten noch übrig sind. Mit diesem Code und derselben E-Mail-Adresse buchen Patient:innen die weiteren Einheiten. Auch das Praxisteam kann bei "Neuer Termin" einen Serien-Code eintragen oder eine neue Verordnung hochladen.
- **Zählung:** Eine Einheit ist belegt, solange der Termin angefragt, bestätigt, abgeschlossen oder nicht erschienen ist. Eine Absage oder ein abgelaufener Termin gibt die Einheit wieder frei; ein danach neu gebuchter Termin zählt einmal. Die Zahl der übrigen Einheiten sinkt nie unter null; ohne offene Einheit wird eine weitere Buchung mit dem Code abgelehnt.
- **Verwaltung:** Unter "Serien" sehen Sie alle Serien mit Einheiten, belegt, übrig und dem Link "PDF öffnen" bzw. "JPEG/PNG öffnen". Der Download ist nur angemeldeten Teammitgliedern möglich (in einer WebBoxes-Box zusätzlich Personen mit `box.admin`-Berechtigung der Plattform).
- **Hausbesuche:** Wählen Sie bei der Leistung "Hausbesuch" (oder einer eigenen Hausbesuch-Leistung) die Adresse der Patient:in; sie erscheint im Termindetail und in der E-Mail.

<img src="admin-series-light-1440.png" alt="Serien & Verordnungen: alle Serien mit Einheiten, belegt, übrig und dem geschützten Verordnungslink" width="720">

## 10. Ersten Termin buchen und annehmen, Demo-Daten entfernen

1. In einem privaten Browserfenster `/termin` öffnen und den Ablauf prüfen: Leistung wählen, Therapeut:in, freie Zeit, Angaben, optional Verordnung hochladen oder Serien-Code eingeben, Einwilligung, absenden.

<img src="booking-step1-light-1440.png" alt="Buchung Schritt 1: Leistung mit Sitzungsdauer wählen" width="720">

<img src="booking-step2-light-1440.png" alt="Buchung Schritt 2: Therapeut:in, Datum und freie Zeiten" width="720">

<img src="booking-step3-light-1440.png" alt="Buchung Schritt 3: Angaben, Verordnung und Serie, Absage- und No-Show-Regel" width="720">

2. Bei einer Hausbesuch-Leistung erscheint zusätzlich die Hausbesuch-Adresse.

<img src="booking-homevisit-light-1440.png" alt="Buchung eines Hausbesuchs mit Adressfeldern" width="720">

3. Die Bestätigungsseite zeigt Referenz, Termindetails, Serien-Code mit übrigen Einheiten, Verwaltungs- und Kalenderlink.

<img src="booking-confirmation-light-1440.png" alt="Bestätigungsseite mit Serien-Code und übrigen Einheiten" width="720">

4. Im Admin unter "Termine" die Anfrage öffnen, prüfen und "Anfrage annehmen" wählen. Das Termindetail zeigt auch Serie und Verordnungslink.

<img src="admin-booking-detail-light-1440.png" alt="Termindetail mit Serie, Verordnungslink und Aktionen" width="720">

5. Einen neuen Termin für die Praxis können Sie unter "Neuer Termin" anlegen (sofort bestätigt), mit Hausbesuch-Adresse, Verordnung und Serien-Code.

<img src="admin-new-booking-light-1440.png" alt="Neuer Termin mit Hausbesuch-Adresse, Verordnung und Serien-Code" width="720">

6. Wenn alles passt, unter Einstellungen > "Demo-Daten" auf "Demo-Daten entfernen" klicken. Entfernt werden die fiktiven Demo-Termine und die Demo-Serie samt Demo-Verordnung; echte Termine, Leistungen, Zeiten und Inhalte bleiben unberührt, und es werden keine E-Mails verschickt.

## Betrieb und Datenschutz

- **Datensicherung:** Sichern Sie die SQLite-Datei (auf WebBoxes in der Box unter `data/physiotherapy.sqlite`, sonst über `PHYSIO_DB`) **und** den Ordner `prescriptions/` im App-Verzeichnis. Verordnungsserien verweisen auf diese privaten Dateien.
- **E-Mail:** Ohne Einrichtung landen alle E-Mails im lokalen Ausgang (nur in der Verwaltung sichtbar, nichts verlässt den Server). In einer WebBoxes-Box kann der Mail-Connector genutzt werden; sonst SMTP über die Umgebungsvariablen `SMTP_*` bzw. `EMAIL_*`.
- **Verordnungen:** Nur PDF, JPEG oder PNG bis 5 MB werden angenommen (geprüft am Dateiinhalt). Die Dateien werden nie öffentlich ausgeliefert und nur über `/admin/serien/verordnung/<id>` mit Anmeldung bzw. `box.admin`-Berechtigung.
- **Vor dem Livegang:** Alle Demo-Daten entfernen, Praxisangaben und Rechtstexte prüfen, die Datenschutzerklärung an die eigene Praxis anpassen, ein sicheres Admin-Passwort verwenden und `PUBLIC_ORIGIN` setzen, falls die Praxis unter einer eigenen Adresse läuft.
