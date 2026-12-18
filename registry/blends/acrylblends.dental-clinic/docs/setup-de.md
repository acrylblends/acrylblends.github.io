# Dental Clinic: Die Praxis in 2 bis 3 Stunden einrichten

Diese Anleitung führt Schritt für Schritt durch die Einrichtung einer echten Zahnarztpraxis mit dem Blend `acrylblends.dental-clinic`. Alles passiert im Browser: Box anlegen, Einrichtungs-Code lesen, Admin-Konto erstellen, Praxisangaben, Zeiten, Team, Leistungen und Texte eintragen, Hero-Video laden und den ersten Termin annehmen. Es wird kein Code bearbeitet.

Die Demo-Inhalte der fiktiven "Zahnarztpraxis Dr. Muster, Wien" sind Platzhalter und werden dabei vollständig durch die echten Angaben der Praxis ersetzt. Personen, Adressen, Telefonnummern, Preise und Termine in der Demo sind erfunden.

English version: [setup-en.md](setup-en.md).

## Was Sie vor dem Start brauchen

Legen Sie sich die Angaben vorher zurecht. Dann dauert die Einrichtung etwa 2 bis 3 Stunden.

| Was | Für welchen Schritt |
| --- | --- |
| Zugang zu WebBoxes.ai mit dem Projekt, in dem die Praxis laufen soll | Box anlegen |
| Praxisname, rechtlicher Name, Inhaber:in, Adresse, Telefon, E-Mail | Einstellungen > Praxis & Impressum |
| Notfallnummer und Name des Notdienstes | Notfallseite, Leistungen, Startseite |
| UID-Nummer, Berufsbezeichnung, Kammer, berufsrechtliche Vorschriften, Aufsichtsbehörde | Impressum |
| Breiten- und Längengrad der Praxis (z. B. aus OpenStreetMap: Ort suchen, Rechtsklick, "Karte mitteilen") | Karte auf der Kontaktseite |
| Ordinationszeiten, Pausen, Urlaub und Schließtage | Zeiten & Sperren |
| Arbeitszeiten und Pausen jeder Behandlerin und jedes Behandlers | Zeiten & Sperren > Arbeitszeiten & Pausen |
| Leistungen: Name, Dauer, Beschreibung, Kostenhinweis, online buchbar oder nur telefonisch | Leistungen |
| Team: Namen, Titel, Rollen, Schwerpunkte, Kurzbiografien, wer was behandeln darf | Einstellungen > Behandler:innen |
| Zugänge für das Praxisteam (Name, E-Mail, Passwort, Rolle) | Einstellungen > Team |
| Texte für alle Seiten, auf Deutsch und Englisch | Inhalte & Hero |
| Hero-Video: ein YouTube-Link oder eine eigene Datei (mp4/webm, höchstens 25 MB) mit Nutzungsrechten | Inhalte & Hero |
| Wunschtermin für den ersten Testtermin | Erster Termin |

Zeitplan als Orientierung:

| Schritt | Zeit |
| --- | --- |
| 1. Box anlegen und öffnen | 10 Minuten |
| 2. Einrichtungs-Code lesen | 5 Minuten |
| 3. Admin-Konto anlegen | 5 Minuten |
| 4. Praxis- und Impressumsdaten eintragen | 20 Minuten |
| 5. Öffnungszeiten, Schließtage und Arbeitszeiten | 25 Minuten |
| 6. Team-Profile und Team-Zugänge | 25 Minuten |
| 7. Leistungen und Dauern | 20 Minuten |
| 8. Texte auf Deutsch und Englisch prüfen | 40 Minuten |
| 9. Hero-Video setzen | 10 Minuten |
| 10. Ersten Termin buchen und annehmen, Demo-Termine entfernen | 20 Minuten |

## 1. Box anlegen und öffnen

1. Bei [webboxes.ai](https://webboxes.ai) anmelden und das Projekt öffnen, in dem die Praxis-Website laufen soll.
2. Neue Box anlegen und als Quelle das öffentliche Repository `https://github.com/acrylblends/23-dental-clinic` wählen. Als Namen einen klein geschriebenen Namen mit Bindestrichen nehmen, zum Beispiel `praxis-muster-wien`.
3. Warten, bis die Box bereit ist. Der erste Bau dauert etwa eine Minute, bei Repository-Boxen kann es bis zu drei Minuten dauern. Wenn nichts kommt, die Protokolle der Box öffnen.
4. Die App öffnen ("Open app" bzw. `box_open_url`). Die Website läuft in der Box unter dem Pfad `/app`. Alle Verwaltungsadressen in dieser Anleitung sind relativ dazu: `/admin/anmeldung` heißt in der Box `/app/admin/anmeldung`.

Zum Testen auf dem eigenen Rechner (ohne Box, ohne `/app`-Präfix):

```sh
git clone https://github.com/acrylblends/23-dental-clinic
cd 23-dental-clinic
npm install
npm start        # zeigt die Adresse, normalerweise http://127.0.0.1:3100
```

## 2. Einrichtungs-Code lesen

Beim ersten Start erzeugt die App einen einmaligen Einrichtungs-Code mit 128 Bit Zufall. Gespeichert wird nur sein SHA-256-Hash in `setup-code.json` im App-Verzeichnis. Den Klartext finden Sie an zwei Stellen:

- **In der Box:** in den Dateien der Box (über webboxes.ai bzw. `box_file_read`) ganz oben im Arbeitsverzeichnis in `SETUP-CODE.txt`.
- **In den Protokollen:** in der Konsole bzw. den Box-Protokollen in der Zeile `dental-clinic: first-run setup code: ...`.

Lokal steht die Zeile im Terminal und der Code in `.acrylblends/SETUP-CODE.txt` im Projektordner.

Alternativ können Sie vor dem ersten Start die Umgebungsvariable `DENTAL_SETUP_CODE` auf einen eigenen Wert setzen; dann gilt dieser Code und es wird kein Klartext geschrieben.

Der Code ist einmal verwendbar. Nach dem Anlegen des ersten Kontos werden die Dateien gelöscht und die Einrichtung ist geschlossen. Fünf falsche Eingaben sperren das Formular für 15 Minuten.

## 3. Admin-Konto anlegen

1. `/admin/anmeldung` öffnen. Solange noch kein Konto existiert, leitet die Seite auf `/admin/einrichten`.
2. Einrichtungs-Code, Name, E-Mail-Adresse und Passwort (mindestens 8 Zeichen, zweimal) eingeben und auf "Konto anlegen und anmelden" klicken. Das Konto ist Administrator:in und kann später weitere Konten anlegen.

<img src="admin-setup-light-1440.png" alt="Ersteinrichtung: Formular mit Einrichtungs-Code, Name, E-Mail und Passwort" width="720">

3. Danach sind Sie angemeldet und sehen die Übersicht. Über "Abmelden" oben rechts melden Sie sich ab; angemeldet wird künftig unter `/admin/anmeldung`.

<img src="admin-dashboard-light-1440.png" alt="Admin-Übersicht mit offenen Anfragen, heutigen Terminen, Hero-Video-Link und nächsten Schritten" width="720">

**Wichtig:** Richten Sie das Konto ein, bevor Sie die Adresse der Box weitergeben. Wer den Code zuerst eingibt, wird Administrator:in.

## 4. Praxis- und Impressumsdaten eintragen

Links auf "Einstellungen" und dann im Abschnitt "Praxis & Impressum" alle Felder ausfüllen:

- **Praxis & Kontakt:** Praxisname, Rechtlicher Name, Inhaber:in, Straße, PLZ, Ort, Land, Telefon, Notfallnummer, Notdienst (Bezeichnung), E-Mail, Website (öffentliche Adresse), Karte: Breiten- und Längengrad.
- **Impressum (ECG und MedienG):** UID-Nummer, Berufsbezeichnung, Kammer, berufsrechtliche Vorschriften, Aufsichtsbehörde.

"Praxisangaben speichern" klicken. Die Änderungen sind sofort auf der Website sichtbar: Startseite, Kontakt, Fußzeile, Impressum, Datenschutz und in den E-Mails an Patient:innen.

<img src="admin-settings-light-1440.png" alt="Einstellungen: Praxis- und Impressumsdaten, Behandler:innen, Online-Buchung, Team, Demo-Daten" width="720">

Prüfen Sie danach die Seiten `/impressum` und `/datenschutz` im Browser. Die Texte der Rechtliches-Gruppe (Abschnitt "Rechtliches" unter Inhalte & Hero) sind Demo-Vorlagen und müssen an die Praxis angepasst werden. Die rechtliche Verantwortung für Impressum und Datenschutzerklärung bleibt bei der Praxis.

Im selben Abschnitt "Einstellungen" stehen die **Online-Buchung**-Regeln:

| Einstellung | Bedeutung | Standard |
| --- | --- | --- |
| Vorlaufzeit in Minuten | So kurzfristig vor jetzt kann online niemand buchen | 120 |
| Buchbar bis Tage im Voraus | Wie weit in die Zukunft Termine angeboten werden | 90 |
| Raster in Minuten | Abstand zwischen angebotenen Startzeiten | 15 |
| Reservierung offener Anfragen in Stunden | So lange hält eine unbeantwortete Anfrage ihren Platz, danach wird sie automatisch freigegeben und die Patient:in per E-Mail informiert | 48 |
| Erinnerung Tage vorher | Wann die bestätigte Patient:in die Erinnerung bekommt | 1 |
| Anfragen automatisch bestätigen | Ohne Haken bestätigt das Team jede Anfrage von Hand | aus |

Lassen Sie "automatisch bestätigen" aus, solange das Team Anfragen prüfen möchte. "Buchungsregeln speichern" klicken.

## 5. Öffnungszeiten, Schließtage und Arbeitszeiten

Unter "Zeiten & Sperren":

1. **Ordinationszeiten:** Für jeden Wochentag bis zu zwei Zeitfenster eintragen (z. B. Montag bis Donnerstag 08:00-12:00 und 13:00-17:00, Freitag 08:00-12:00). "Ordinationszeiten speichern".
2. **Arbeitszeiten & Pausen:** Über "Bearbeiten" bei jeder Behandlerin und jedem Behandler die Arbeitszeitfenster je Wochentag und bis zu zwei Pausen eintragen. Die Pausen sind die Mittagspause oder andere regelmäßige Unterbrechungen. "Arbeitszeiten speichern".
3. **Urlaub, Feiertage & Schließtage:** Das Startpaket enthält österreichische Feiertage 2026 bis 2028 und einen Demo-Betriebsurlaub. Ergänzen Sie den echten Urlaub und alle Tage, an denen die Praxis geschlossen ist (Von, Bis, Bezeichnung, "Sperre hinzufügen"). Nicht benötigte Demo-Einträge mit "Entfernen" löschen, insbesondere "Betriebsurlaub (Demo)".
4. **Gesperrte Zeiten (einzelne Tage):** Für Meetings, Fortbildungen oder einzelne Ausfälle Datum, Beginn, Ende, "Wer" (eine Person oder ganze Praxis) und Grund eintragen. "Zeit sperren".

<img src="admin-hours-light-1440.png" alt="Zeiten & Sperren: Ordinationszeiten, Arbeitszeiten-Links, Schließtage und gesperrte Zeiten" width="720">

<img src="admin-staff-schedule-light-1440.png" alt="Arbeitszeiten und Pausen einer Behandlerin" width="720">

Alle Änderungen wirken sofort auf die freien Termine der Online-Buchung. Eine Zeit ist nur frei, wenn die Praxis geöffnet hat, die Person laut Arbeitszeit da ist, keine Pause, Sperre oder Schließung dagegen spricht und kein Termin den Platz belegt. Die Zeiten sind Wiener Wanduhrzeit (Europe/Vienna), auch über die Sommerzeitumstellung hinweg.

## 6. Team: Profile und Zugänge

Das sind zwei getrennte Dinge.

**Behandler:innen-Profile** (öffentliche Team-Seite und Online-Buchung): Unter "Einstellungen" im Abschnitt "Behandler:innen" bei jedem der drei Demo-Profile auf "Bearbeiten":

- Name und Titel (z. B. "Zahnärztin")
- Rolle und Schwerpunkte auf Deutsch und Englisch
- Kurzbiografie auf Deutsch und Englisch
- "Darf behandeln": anhaken, welche Leistungen diese Person durchführen darf. Nichts angekreuzt bedeutet alle Leistungen.
- Reihenfolge und Haken "Aktiv". Nicht benötigte Demo-Profile abwählen (inaktiv), sie verschwinden dann aus der Website und aus der Online-Buchung.

"Profil speichern". Änderungen gelten sofort. Die Seite des Profils hat außerdem eine Schaltfläche "Arbeitszeiten", die direkt zu den Arbeitszeiten dieser Person führt.

<img src="admin-practitioners-light-1440.png" alt="Behandler:innen-Profil bearbeiten: Name, Titel, Rollen, Schwerpunkte, Biografien, erlaubte Behandlungen, Reihenfolge, Aktiv, Link zu Arbeitszeiten" width="720">

Für weitere Personen (mehr als drei) im Abschnitt "Behandler:innen" auf "＋ Neue Behandler:in" klicken, das Formular ausfüllen (Name ist Pflicht, alles andere wie oben) und "Profil anlegen" klicken. Die Kennung für die Adresse wird aus dem Namen gebildet; bei gleichem Namen wird automatisch eine Nummer angehängt. Danach öffnet sich das neue Profil: Über "Arbeitszeiten" (oder "Zeiten & Sperren > Arbeitszeiten & Pausen") tragen Sie die Arbeitszeiten ein. Ohne Arbeitszeiten erscheint die Person nicht in der Online-Buchung; auf der Team-Seite ist sie, solange sie aktiv ist, sofort sichtbar.

<img src="admin-practitioner-new-light-1440.png" alt="Neue Behandler:in anlegen: leeres Profilformular mit erlaubten Behandlungen, Reihenfolge und Aktiv" width="720">

**Team-Zugänge** (Anmeldung für die Verwaltung): Im Abschnitt "Team" Name, E-Mail, ein Passwort (mindestens 8 Zeichen) und die Rolle wählen: "Team" für Mitarbeitende, "Administrator" für Personen, die Konten anlegen und alles ändern dürfen. "Konto anlegen". Die Person kann sich sofort unter `/admin/anmeldung` anmelden.

**Passwort vergessen?** Auf der Anmeldeseite unter `/admin/anmeldung` führt der Link "Passwort vergessen?" zur Seite `/admin/passwort-vergessen`. Dort die E-Mail-Adresse des Team-Kontos eingeben und "Link anfordern" klicken. Die App sendet eine E-Mail mit einem Link zum Setzen eines neuen Passworts. Der Link ist 30 Minuten gültig, nur einmal verwendbar und öffnet `/admin/passwort-neu`; nach dem Speichern werden alle laufenden Anmeldungen des Kontos abgemeldet. Die Antwort lautet immer gleich ("Wenn ein Konto mit dieser E-Mail-Adresse existiert ..."), damit fremde Personen nicht erfahren, welche Adressen registriert sind; für dieselbe Adresse wird innerhalb einer Minute nur eine E-Mail verschickt. Der Versand läuft über denselben Weg wie die Patienten-E-Mails (WebBoxes-Mail-Connector oder SMTP). Solange nur der lokale Ausgangskorb aktiv ist (Hinweis auf der Übersicht), kommt keine E-Mail an; richten Sie den Versand wie in Schritt 10 beschrieben ein, bevor das Team den Link braucht. Ein Konto löschen oder ein Passwort direkt in der Verwaltung ändern ist noch nicht möglich.

<img src="admin-forgot-light-1440.png" alt="Passwort vergessen: E-Mail-Adresse eingeben und Link anfordern" width="720">

<img src="admin-reset-light-1440.png" alt="Neues Passwort setzen über den einmaligen Link" width="720">

**Arbeitszeiten** jeder Person werden nicht hier, sondern unter "Zeiten & Sperren > Arbeitszeiten & Pausen" gepflegt (Schritt 5).

## 7. Leistungen und Dauern

Unter "Leistungen" steht jede Behandlung mit Dauer, Kostenhinweis, Online-Buchbarkeit und Reihenfolge. Bei "Bearbeiten" ändern Sie:

- Slug (Adresse der Leistung, z. B. `prophylaxe`; nur Kleinbuchstaben, Ziffern und Bindestriche)
- Dauer in Minuten (bestimmt, wie lange ein Termin im Kalender belegt und wie viele Startzeiten angeboten werden)
- Name und Beschreibung auf Deutsch und Englisch
- Kostenhinweis auf Deutsch und Englisch (z. B. "€ 90,-", "auf Kassa", "nach Aufwand")
- "Online buchbar": ohne Haken erscheint die Leistung auf der Website, ist aber nicht online buchbar
- "Nur telefonisch (Notfall)": zeigt die Notfallnummer statt des Buchungsformulars. So ist die Demo-Leistung "Zahnnotfall" eingerichtet; tragen Sie vorher die echte Notfallnummer ein (Schritt 4).
- "Aktiv" und Reihenfolge

"Leistung speichern". Neue Leistungen legen Sie mit "Neue Leistung" an. Prüfen Sie die Demo-Leistungen (Kontrolle, Prophylaxe, Füllung, Wurzelbehandlung, Implantat, Ästhetik, Kinder, Angstpatient:innen, Notfall) und passen Sie Dauer, Texte, Preise und Verfügbarkeit an die Praxis an. Die Kostenhinweise sind Demo-Werte.

<img src="admin-treatments-light-1440.png" alt="Leistungen: Liste aller Behandlungen mit Dauer und Online-Buchbarkeit" width="720">

## 8. Texte auf Deutsch und Englisch

Unter "Inhalte & Hero" sehen Sie alle Texte der Website, gruppiert nach Bereich:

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

Einen Bereich anklicken, dann erscheinen alle Texte dieses Bereichs nebeneinander auf Deutsch und Englisch. "Texte speichern und veröffentlichen" klickt die Änderungen sofort live.

<img src="admin-content-light-1440.png" alt="Inhalte & Hero: Hero-Video-Quelle und alle Textbereiche" width="720">

<img src="admin-content-editor-light-1440.png" alt="Texteditor: Deutsch und Englisch nebeneinander" width="720">

Hinweise:

- Deutsch ist die Hauptsprache unter `/`, Englisch liegt unter `/en`. Füllen Sie beide Sprachen aus; leere englische Felder fallen auf den deutschen Text zurück.
- Bleiben Sie sachlich: keine Superlative, keine Erfolgsversprechen oder Garantien. Das österreichische Werberecht für Zahnärzt:innen ist dabei streng. Die Demo-Texte sind entsprechend formuliert.
- Die Demo-Texte nennen "Dr. Muster" und Demo-Adressen. Suchen Sie die Bereiche Marke & Navigation, Startseite, Team, Praxis, Versicherung, Kontakt und Rechtliches durch, bis nirgends mehr Demo-Angaben stehen.
- Weitere Bilder (Teamfotos, Praxisräume) lassen sich derzeit noch nicht im Admin ersetzen: Die Team-Seite zeigt Initialen, die Hero-Fläche zeigt die gestaltete Grafik, und die restlichen Bilder sind SVG-Grafiken des Blends. Für eigene Fotos ist heute ein Entwickler-Schritt nötig.

## 9. Hero-Video setzen

Das Video im Seitenkopf der Startseite lässt sich auf zwei Wegen setzen:

- **Schnell:** Auf der Übersicht (/admin) im Abschnitt "Hero-Video der Startseite" einen YouTube-Link eintragen und "Video speichern" klicken. Leer speichern entfernt das Video.
- **Mit allen Optionen:** Unter "Inhalte & Hero" im Abschnitt "Hero-Video der Startseite": Videoquelle wählen (YouTube-Link, Hochgeladene Datei oder Kein Video), YouTube-Link eintragen, Start bei Sekunde, "Video wiederholen" setzen und "Hero-Video speichern". Eine eigene Datei (mp4 oder webm, höchstens 25 MB) laden Sie mit "Video hochladen" hoch; sie wird im App-Verzeichnis unter `media/` gespeichert und mit Byte-Bereichen ausgeliefert.

<img src="admin-content-light-1440.png" alt="Hero-Video-Einstellungen: Quelle, YouTube-Link, Datei, Startsekunde, Wiederholung" width="720">

So verhält sich das Video auf der Website:

- Der YouTube-Link wird datenschutzfreundlich über `youtube-nocookie.com` eingebettet, stumm, wiederholt und ohne Bedienelemente abgespielt. Die Startsekunde wird übernommen.
- Das Video lädt erst, nachdem Besucher:innen im Cookie-Banner oder auf der Cookie-Seite externen Medien zugestimmt haben. Vorher und bei "Bewegung reduzieren" im System sehen sie die gestaltete Hero-Fläche mit der Schaltfläche "Video laden".
- Die Demo startet mit dem lizenzfreien Video <https://youtu.be/jCv3VOH2HHE> ("Dental Clinic Dubai | Promo Video | Cinegenic"). Für die echte Praxis nur eigenes oder ausdrücklich lizenziertes Material verwenden und die Quelle in [CREDITS.md](CREDITS.md) festhalten. Vor der Veröffentlichung die Lizenz prüfen.

<img src="home-light-1440.png" alt="Startseite: Hero mit Video-Fläche, Versprechen, Leistungen und Team" width="720">

## 10. E-Mail, erster Termin, Demo-Termine entfernen

### E-Mail-Versand einrichten

Ohne Einrichtung landen alle Patienten-E-Mails nur im lokalen Ausgangskorb (`mail_outbox` in der Datenbank), es wird nichts verschickt; die Admin-Übersicht weist darauf hin. Für echten Versand:

- **Über WebBoxes:** In der Organisation den Gmail-Connector verbinden und für diese Box freigeben, einschließlich der Freigabe "darf senden". Die Box erkennt die Broker-Zugangsdaten selbst (`WEBBOXES_BROKER_URL`, `WEBBOXES_BOX_TOKEN`).
- **Alternativ per SMTP:** Die Umgebungsvariablen `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_SENDER` (oder `SMTP_*`) in der Box setzen.

Prüfen Sie den Versand mit dem ersten Testtermin: Die E-Mail muss beim Empfänger ankommen und einen Kalender-Anhang (`.ics`) sowie den Verwalten-Link enthalten. Die Links in der E-Mail verwenden die öffentliche Adresse (`PUBLIC_ORIGIN`, sonst die Website-Adresse aus den Einstellungen bzw. die Host-Adresse der Box). Bei eigener Domain vorher `PUBLIC_ORIGIN=https://praxis.example` setzen und `TRUST_PROXY=1`, wenn ein HTTPS-Proxy davorsteht.

### Demo-Termine entfernen

Das Startpaket legt fiktive Demo-Termine und Demo-Anfragen auf den nächsten offenen Tagen an. Entfernen Sie diese unter "Einstellungen" > "Demo-Daten" mit "Demo-Termine entfernen". Echte Termine, Leistungen, Zeiten und Inhalte bleiben unberührt, und es werden keine E-Mails verschickt.

### Den ersten Termin selbst buchen und annehmen

1. Die Website in einem privaten Fenster (oder am Handy) öffnen und auf "Termin online buchen" klicken, z. B. `/termin`.
2. Leistung wählen, dann "Wer" (eine Person oder "Egal"), ein Datum und eine freie Startzeit. Die angebotenen Zeiten stammen aus Öffnungszeiten, Arbeitszeiten, Pausen, Sperren, Schließungen und vorhandenen Terminen.

<img src="booking-step2-light-1440.png" alt="Online-Buchung Schritt 2: Person, Datum und freie Startzeiten" width="720">

3. Auf der Datenseite Name, Telefon, E-Mail, "Neue:r Patient:in" oder "Bekannt", optional eine Notiz und den Haken zur Datenschutz-Einwilligung eintragen. Es werden keine Gesundheitsdaten abgefragt. "Terminanfrage senden" sendet die Anfrage.

<img src="booking-step3-light-1440.png" alt="Online-Buchung Schritt 3: Kontaktdaten, Anliegen, Datenschutz-Einwilligung" width="720">

4. Die Bestätigungsseite zeigt die Referenz, den Verwalten-Link und den Kalender-Download. Der Platz ist für die Standardzeit von 48 Stunden reserviert, bis das Team die Anfrage annimmt oder ablehnt. Ohne Antwort wird die Anfrage danach automatisch freigegeben und die Patient:in per E-Mail informiert.

<img src="booking-confirmation-light-1440.png" alt="Bestätigungsseite der Online-Buchung mit Referenz, Verwalten-Link und Kalender-Download" width="720">

5. In der Verwaltung unter "Termine" bzw. auf der Übersicht erscheint die Anfrage unter "Offene Anfragen". Die Übersicht zeigt sie sofort; in der Tagesansicht stehen die Termine nach Personen in Spalten, dazu Pausen und Sperren.

<img src="admin-bookings-day-light-1440.png" alt="Termine in der Tagesansicht: Spalten pro Person mit Terminen, Pausen und Sperren" width="720">

6. Auf die Anfrage klicken. In der Detailansicht stehen alle Angaben, der Verlauf und die Aktionen: "Anfrage annehmen", verschieben (Datum, Zeit, Person, Leistung, mit "Verschieben & Patient:in informieren"), absagen (mit Grund, "Absagen & Patient:in informieren"), "Abschließen" und "Nicht erschienen".

<img src="admin-booking-detail-light-1440.png" alt="Termin-Detail mit Anfrage annehmen, verschieben, absagen, abschließen und nicht erschienen" width="720">

7. "Anfrage annehmen" bestätigt den Termin und schickt der Patient:in eine E-Mail mit Kalenderdatei (.ics) und Verwalten-Link. Der Verwalten-Link führt zur Seite, auf der die Patient:in den Termin absagen oder auf eine andere freie Zeit verschieben kann. Einen Tag vorher erinnert die App einmalig per E-Mail an bestätigte Termine.

<img src="booking-manage-light-1440.png" alt="Verwalten-Seite der Patient:in: Termin absagen oder verschieben" width="720">

8. Das eigene Test-Team kann Termine auch selbst eintragen: "Termine" > "Neuer Termin". Solche Termine sind sofort bestätigt.

9. Die Demo-Termine sind danach entfernt (siehe oben); falls nicht, jetzt unter "Einstellungen" > "Demo-Daten" entfernen.

### Zum Schluss prüfen

- Startseite auf Deutsch und Englisch (`/` und `/en`), alle Leistungen, Team, Praxis, Neue Patient:innen, Versicherung, FAQ, Kontakt, Impressum, Datenschutz und Cookie-Einstellungen durchklicken.
- Telefon- und Notfallnummern anklicken: Sie müssen auf dem Handy die Wähler-App öffnen.
- Karte auf der Kontaktseite und Hero-Video laden erst nach Zustimmung zu externen Medien; vorher erscheint die gestaltete Fläche.
- Im Impressum und in der Datenschutzerklärung stehen die echten Praxisangaben, keine Demo-Angaben.
- Keine Demo-Termine mehr im Kalender, keine Demo-Namen, -Adressen oder -Preise mehr auf der Website.
- Der Testtermin ist angenommen, die E-Mail mit Kalenderdatei ist angekommen, und der Verwalten-Link funktioniert.

## Agenten-Werkzeuge und Freigabe

Im WebBoxes-Betrieb kann der Box-Agent Änderungen an Texten und Einstellungen vorschlagen (Werkzeuge `site.overview`, `site.get_content`, `site.list_proposals`, `site.propose_content_change`, `site.propose_settings_change`). Nichts davon wird veröffentlicht, bevor ein angemeldetes Teammitglied es unter "Vorschläge" mit "Genehmigen und veröffentlichen" freigibt oder mit "Ablehnen" verwirft. Der Agent kann keine Termine ändern, keine Patientendaten lesen und keine Konten verwalten. Die HTTP-Schnittstelle unter `/app/operations/...` antwortet nur dem WebBoxes-Broker bzw. dem Box-Agenten; alle anderen Aufrufe bekommen 401.

<img src="admin-proposals-light-1440.png" alt="Vorschläge: Änderungsvorschläge des Agenten mit altem und neuem Wert, genehmigen oder ablehnen" width="720">

## Was heute noch nicht im Admin geht

- Eigene Bilder außer dem Hero-Video hochladen und ersetzen (Teamfotos, Praxisräume, Alt-Texte).
- Konten löschen oder die Rolle eines bestehenden Kontos ändern.
- Eingehende E-Mails an eine eigene Box-Adresse.

## Daten und Sicherung

Alle Daten liegen in der SQLite-Datei `data/dental-clinic.sqlite` im App-Verzeichnis der Box (in der Box im Datenbereich der Plattform). Ein Backup ist eine Kopie dieser Datei, solange die App steht. Zum Neuanfang mit reinen Demo-Daten die Datei löschen und die App neu starten.

Siehe auch [README](../README.md), [CREDITS.md](CREDITS.md) und [setup-en.md](setup-en.md).
