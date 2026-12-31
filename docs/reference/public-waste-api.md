# Öffentliche Waste-API

## Zweck und Grenze

Die Public-Waste-Runtime stellt öffentliche, ausschließlich lesende Endpunkte für die Standortauswahl und den Abfallkalender bereit. Externe Verbraucher können zuerst alle öffentlich auswählbaren Abholorte laden und anschließend den bestehenden Kalenderendpunkt für genau einen Katalogeintrag verwenden.

Der Ortskatalog verändert keine Waste-Fachdaten. Er liefert keine E-Mail-Abonnements, Consent-, Token-, Outbox-, Credential-, Audit- oder Jobdaten.

## Direkt in eine externe Website einbetten

Im Studio steht der kopierbare Einbettungscode unter **Abfallkalender → Einstellungen → Link zur Webversion**, sobald dort eine Kalenderadresse gespeichert ist. Das Snippet lädt die Kalenderinstanz von der Domain dieser Adresse und öffnet die normale Adressauswahl.

Die bestehende Kalenderoberfläche lässt sich ohne iframe mit einem div und einem JavaScript-Modul einbetten:

```html
<h2>Abfallkalender für Frankfurt (Oder)</h2>
<div data-public-waste-calendar></div>
<script type="module" src="https://frankfurt-oder.abfallkalender.pro/embed.js"></script>
```

Die Script-Adresse muss auf die öffentliche Kalender-Instanz zeigen. Ohne `data-region` startet die normale Adressauswahl der Instanz, auch bei einer leeren Regionsliste. Für eine feste Region kann der Container beispielsweise `data-region="amt-bad-wilsnack-weisen"` angeben, sofern dieser Slug zur eingebundenen Instanz gehört. Zulässig sind eindeutige Regions-Slugs aus `GET /api/public-waste/regions` und Regions-UUIDs. Ein vorhandenes leeres, ungültiges oder unbekanntes Attribut zeigt eine zugängliche Fehlermeldung. Die URL der externen Website hat keinen Einfluss auf die Regionsbindung.

Der Moduleinstieg startet beim Laden alle bereits vorhandenen Container mit `data-public-waste-calendar`. Mehrere Container können unterschiedliche Regionen derselben Kalender-Instanz verwenden. Das Script einmal pro Seite einbinden; dynamisch später erzeugte Container gehören nicht zu dieser automatischen Initialisierung.

Jeder Container erhält ein offenes Shadow DOM mit den bestehenden Kalenderkomponenten und deren Styles. CSS und ARIA-IDs sind dadurch auf die jeweilige Instanz begrenzt. Die Host-Seite behält ihre Navigation und ihre globalen Styles. Der Kalender richtet sein Layout nach der verfügbaren Containerbreite. Bei bis zu 720 Pixeln wird die Jahresansicht einspaltig, auch in einer schmalen Spalte auf einer breiten Seite. Regionsauswahl, Kalenderansichten, PDF, iCal und konfigurierte E-Mail-Erinnerungen verwenden die vorhandenen öffentlichen Endpunkte der Script-Origin. Im Widget erfolgt keine Speicherung der Adresse in Host-Cookies; nach einem Neuladen wird sie erneut ausgewählt. Die Standalone-App behält ihren bisherigen Cookie-Restore.

Die Host-Seite benötigt eine passende Content Security Policy: `script-src` für die Kalender-Origin und die von dort importierten Module, `connect-src` für die Kalender-API sowie eine Freigabe des im Shadow DOM eingefügten Stylesheets über dessen Hash oder die entsprechende Inline-Style-Regel. Der Moduleinstieg und die importierten Chunks müssen aus demselben Release stammen. Bestehende Proxies dürfen deren CORS-Header nicht entfernen.

Die Runtime liefert CORS ohne Credential-Freigabe für die bekannten öffentlichen API-Endpunkte und JavaScript-/CSS-Assets. API-Fetches des Widgets senden keine Credentials an die Kalender-Origin. iCal-Links verwenden die normale Download-Navigation des Browsers. Der Server liefert `abfallkalender.ics` als Anhang mit UTF-8-Kodierung, `DTSTAMP` in UTC pro Termin und CRLF-Zeilenumbrüchen. Er faltet lange Zeilen bei höchstens 75 Bytes. Jeder Abfuhrtermin enthält den gewählten Abholort in `LOCATION` und ist mit `TRANSP:TRANSPARENT` als frei gekennzeichnet. PDF-Antworten geben `Content-Disposition` frei, damit der Download den serverseitigen Dateinamen erhält. OPTIONS erlaubt für die Read-Endpunkte GET/HEAD und für die bestehende Erinnerungsanmeldung POST mit Content-Type. Die serverseitig gerenderten Bestätigungs- und Abmeldeseiten verwenden mit `/assets/calendar.css` dasselbe Stylesheet wie der Web-Kalender: Schrift, begrenzte Inhaltsbreite, responsive Abstände und Kalender-Schaltflächen. Die Seiten benötigen dafür kein JavaScript; konfigurierte Überschriften, Texte und Rücklinks bleiben erhalten und HTML-escaped. Der Client-Build liefert dafür ein gemeinsames CSS-Asset mit stabilem Pfad. Bestätigungs- und Abmeldeseiten erhalten keine CORS-Freigabe; deren bestehende Validierung und die Limits der Erinnerungsanmeldung bleiben erhalten.

Der Kalender verwendet die vorhandenen semantischen Auswahl- und Kalenderkomponenten. Termin-Details verwenden einen nativen modalen Dialog, der auch den Host-Hintergrund sperrt und den Fokus an den auslösenden Button im Shadow DOM zurückgibt. Automatische Tests decken Tastaturbedienung, Fokus, Exporte und Axe-Prüfungen auf einer zweiten Origin ab. Eine manuelle Screenreader-Abnahme der konkreten Host-Seite wird dadurch nicht ersetzt.

## Weboberfläche an eine Region binden

Einbettende Seiten begrenzen die öffentliche Weboberfläche über einen lesbaren Regionspfad dauerhaft auf eine öffentlich auswählbare Region. Der Pfad wird aus dem Regionsnamen gebildet; Umlaute werden als `ae`, `oe` beziehungsweise `ue`, `ß` als `ss` und Worttrenner als Bindestriche geschrieben:

```text
https://abfallkalender.example/amt-bad-wilsnack-weisen
```

Die verfügbaren Namen und Slugs liefert `GET /api/public-waste/regions`. Der Katalog veröffentlicht nur nicht leere, eindeutig auflösbare Slugs. Die Auswahl beginnt direkt beim Ort. „Adresse ändern“, weitere Adresssuchen und die aus dem gewählten Standort abgeleiteten Kalender-, PDF-, iCal- und Erinnerungsaktionen behalten die URL-Region bei. Ohne Regionspfad bleibt die regionsübergreifende Auswahl unverändert. Formal ungültige, unbekannte oder nicht eindeutige Slugs werden mit einem Fehlerzustand abgelehnt; es erfolgt kein ungefilterter Fallback.

„Zurück“ führt während der Auswahl zum letzten selbst gewählten Schritt; automatisch übernommene Einzelauswahlen werden übersprungen und bieten keine wirkungslose Änderungsaktion. Der Fokus wechselt in das Suchfeld des Zielschritts. Am Anfang eines regionalen Einstiegs gibt es keinen Rücksprung zur regionsübergreifenden Auswahl. „Adresse ändern“ beginnt erneut innerhalb der URL-Region. Eine Rücknavigation zur vorgeschalteten Landkreis-Karte bleibt Aufgabe der einbettenden Website; die Kalenderoberfläche verwendet dafür weder Browser-History noch eine erfundene Zieladresse.

Der Slug folgt dem aktuellen Regionsnamen. Wird dieser Name in den Stammdaten geändert, muss die einbettende Seite den Link anhand des aktuellen Regionskatalogs aktualisieren. Der Pfad ist damit ein lesbarer Kundenlink, aber kein namensunabhänglicher Permalink.

Bestehende technische Einbindungen mit genau einem gültigen Suchparameter `regionId` bleiben kompatibel, sind aber nicht das Format für neue öffentliche Links.

## PDF-Legende und Landkreislogo pflegen

Die Weboberfläche zeigt unter „PDF / Druckversion“ einen Download-Button für jedes Jahr mit Abfuhrterminen an der gewählten Adresse und für die ausgewählten Abfallarten. Die Jahresauswahl berücksichtigt das Vorjahr, das laufende Jahr und das Folgejahr vollständig. Die Buttons bleiben unabhängig von der gerade angezeigten Kalenderansicht verfügbar. Im PDF sind Wochenenden und bundesweite Feiertage hellblau hinterlegt.

Das PDF wird im bestehenden Endpunkt `/api/public-waste/pdf` für Adresse, Jahr und gewählte Abfallarten erzeugt. Die Legende ist aus vorhandenen Fachdaten abgeleitet, kein separat bearbeitbares Textdokument:

| Inhalt                          | Bestehender Pflegeweg im Studio-Abfallkalender           |
| ------------------------------- | -------------------------------------------------------- |
| Fraktionsname, Kürzel und Farbe | Abfallarten → betreffende Abfallart bearbeiten           |
| Allgemeiner Tourhinweis         | Touren → betreffende Tour → Beschreibung                 |
| Hinweis zu einem Termin         | Termine der Tour → betreffenden Termin → Hinweis         |
| Logo und Kontaktblock           | Ausgabe → PDF-Inhalte → Branding-Grafik und Kontaktblock |

Unter dem Kalenderraster stehen die Fraktionslegende links und die Tour- und Terminhinweise daneben. Die Legende beansprucht etwa ein Viertel der Breite und zeigt Farbbox, Kürzel und Fraktionsname. Bei Ausweichterminen beginnt sie mit der Erklärung des Sternchens. Fraktionsbeschreibungen bleiben in der Webansicht verfügbar. Ein hinterlegter allgemeiner PDF-Infotext steht im rechten Viertel. Ohne diesen Text nutzen die Hinweise die verbleibenden drei Viertel.

Die Terminhinweise stehen bei ihrem jeweiligen Halbjahr und beginnen mit dem vollständigen Datum. Tournamen erscheinen ohne vorangestelltes „Tour:“. Ein sichtbarer Abstand trennt allgemeine Tourtexte von datierten Terminhinweisen. Mehrere unterschiedliche Haltepunkte am selben Tag erhalten jeweils einen eigenen Hinweis, auch wenn sie im Raster eine gemeinsame Tagesmarkierung haben. HTML wird in Klartext umgewandelt. Hinweise und Infotext werden umgebrochen. Bei Platzmangel erscheinen weitere Zeilen auf gekennzeichneten Folgeseiten.

Die führende Quelle für `pdfBrandingAssetUrl` und `pdfContactBlock` ist `waste_settings` der Waste-Datenbank; Legacy-/Umgebungs-Fallbacks beschreibt das [Release-Runbook](../operations/public-waste-web-release-runbook.md). Eine fehlende oder nicht ladbare Grafik führt zum vorhandenen Platzhalter, dessen Text innerhalb des Rahmens bleibt. Der Export lädt eine konfigurierte öffentliche HTTPS-Grafik über den bestehenden geschützten Ladepfad und bettet sie proportional ein. Die Anwendung enthält kein fest eingebautes Landkreislogo. Für dessen Verwendung müssen die konkret freigegebene Grafik und eine passende Asset-URL vorliegen; eine Test-URL oder eine allgemeine Landkreisgrafik belegt keine Freigabe.

## Abholorte laden

```http
GET /api/public-waste/locations
Accept: application/json
```

Die Antwort enthält alle aktiven Abholortkombinationen, die bereits über den öffentlichen Auswahlfluss erreichbar sind. Identische Auswahlpfade werden anhand ihres Standortschlüssels dedupliziert und deterministisch sortiert.

```json
{
  "items": [
    {
      "id": "11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222:all:~",
      "municipality": {
        "id": "11111111-1111-4111-8111-111111111111",
        "name": "Karstädt"
      },
      "district": {
        "id": "22222222-2222-4222-8222-222222222222",
        "name": "Birkholz"
      },
      "streetOrCollectionDistrict": {
        "id": "all",
        "name": "Alle Straßen"
      },
      "houseNumber": {
        "id": "all",
        "label": "Alle Hausnummern"
      },
      "mappingComplete": true,
      "missingFields": [],
      "calendarQuery": {
        "regionId": "11111111-1111-4111-8111-111111111111",
        "cityId": "22222222-2222-4222-8222-222222222222",
        "streetId": "all"
      }
    }
  ]
}
```

Das Mapping verwendet ausschließlich vorhandene Daten:

- `municipality` projiziert die vorhandene Region.
- `district` projiziert den vorhandenen Ort.
- Eine fehlende konkrete Straße verwendet die bestehende Auswahl-ID `all` mit `Alle Straßen`.
- Eine fehlende konkrete Hausnummer verwendet `all` mit `Alle Hausnummern`.

Fehlt die Region, bleibt die Gemeinde unbekannt:

```json
{
  "municipality": null,
  "mappingComplete": false,
  "missingFields": ["municipality"]
}
```

Der Endpunkt setzt weder den Ort als Ersatzgemeinde ein noch ergänzt er einen Defaultwert. Solche Einträge müssen beim externen Abgleich kontrolliert zugeordnet werden.

## Kalender für einen Abholort laden

Die Werte aus `calendarQuery` werden unverändert an den bestehenden Kalenderendpunkt übergeben. Zusätzlich benötigt dieser einen Referenztag im Format `YYYY-MM-DD`.

```http
GET /api/public-waste/calendar?regionId=11111111-1111-4111-8111-111111111111&cityId=22222222-2222-4222-8222-222222222222&streetId=all&referenceDate=2026-08-16
Accept: application/json
```

Fehlt `regionId` in `calendarQuery`, wird der Parameter ausgelassen. `cityId` und `streetId` sind immer vorhanden; `houseNumberId` wird nur bei einer konkreten Hausnummer übertragen.

Der Verbraucher verbindet jede Kalenderantwort mit dem zugehörigen Katalogeintrag. Der Kalender behält dabei unverändert seine bestehende Terminberechnung, Fraktionsbezeichnungen, Verschiebungen und Vererbung über übergeordnete Abholorte.

`pdfAvailability` enthält für das Jahr des Referenztags, sein Vorjahr und sein Folgejahr die Jahre mit PDF-Terminen und die jeweils verfügbaren `fractionOptions`. Für die Verfügbarkeit zählt das vollständige Kalenderjahr nach wirksamem Abholdatum. Die Terminlisten und die Monats- und Jahresgruppen in derselben Antwort verwenden weiterhin den rollierenden Kalenderzeitraum.

Die angebotenen E-Mail- und Kalendererinnerungen berücksichtigen Abfallarten aus direkten Tourverknüpfungen und aus datierten Tourzuweisungen für den ausgewählten Abholort. Eine Abfallart erscheint nur dann als Erinnerungsoption, wenn ihr jeweiliger Kanal aktiv ist und gültige Erinnerungszeitpunkte konfiguriert sind.

Die E-Mail-Anmeldung übermittelt je ausgewählter Abfallart alle verfügbaren E-Mail-Slots mit ihrer jeweiligen Slot-Referenz und optional `timing: { leadDays, time }`. Die Website zeigt je E-Mail-Slot seinen Standardvorlauf und 09:00 Uhr deutscher Ortszeit als Startwerte. Der Vorlauf lässt den Abholtag bis zum erlaubten Slot-Maximum zu. `time` verwendet `HH:MM`. Die Bestätigung aktiviert das Abo mitsamt den gespeicherten Werten. Die Versandplanung berechnet aus dem wirksamen Abholtermin den UTC-Zeitpunkt und bündelt Erinnerungen desselben Abos bei gleichem Abholtag und Zeitplan. Für Einträge ohne individuelle Werte gelten weiterhin der Standardvorlauf und 06:00 UTC. Der Worker prüft im Regelbetrieb etwa minütlich auf fällige Aufträge.

Der iCal-Export erzeugt stabile Termin-IDs aus den Abholtermin-IDs als hexadezimale SHA-256-Werte gemäß [RFC 7986 § 5.3](https://www.rfc-editor.org/rfc/rfc7986.html#section-5.3). Bei einem erneuten Import können Kalenderprogramme bereits importierte Termine mit den früheren IDs als separate Einträge behalten. Die Abholtermine sind ganztägig.

Für den Kalenderexport verwendet die Website je ausgewählter Abfallart den Standardvorlauf jedes verfügbaren Kalender-Slots und 09:00 Uhr deutscher Ortszeit als Startwerte. Die Nutzerinnen und Nutzer können den Vorlauf vom Abholtag bis zum erlaubten Maximum des Slots und die Uhrzeit je Erinnerung ändern. Der Download übergibt je ausgewählter Abfallart alle verfügbaren Slot-Referenzen und deren individuelle Zeiten als `reminderTiming=fractionId|slotId|Vorlauf|HH:MM`. Der Export erzeugt je angegebenem Slot einen Kalenderalarm. Ältere Links mit `reminderTiming=fractionId|Vorlauf|HH:MM` bleiben gültig und verwenden die Zeit für die erste angegebene Slot-Referenz der Abfallart. Der Server validiert Slot, Fraktionsauswahl, Vorlauf und Uhrzeit. Individuelle Zeiten werden je Abholung aus `Europe/Berlin` in UTC umgerechnet. Bei der Zeitumstellung gilt für doppelt auftretende Uhrzeiten die erste und für übersprungene Uhrzeiten die entsprechend um die Zeitlücke spätere Uhrzeit. Download-Links mit Slot-Referenz ohne individuelle Zeiten verwenden den jeweiligen Standardvorlauf mit dem bisherigen relativen Abendalarm. [RFC 5545 § 3.8.6.3](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.8.6.3)

In Bestätigungs- und Erinnerungsmails enthält der Vorlagenplatzhalter `{{locationLabel}}` den Ort und, falls ausgewählt, die konkrete Straße sowie die Hausnummer oder den Hausnummernbereich. Die Sammelangaben „Alle Straßen“ und „Alle Hausnummern“ entfallen in der E-Mail.

## Bewusste Nicht-Ziele

Dieser Ausbau führt keine Quellenversion, keinen neuen fachlichen Abfallartencode, keine neue Termin-ID, keine Pagination und keinen Sammelendpunkt für alle Termine ein. Rate Limiting und weitere Ingress-Regeln werden getrennt von diesem fachlichen API-Change behandelt.

## HTTP- und DOI-Sicherheitsvertrag

Der Node-Adapter akzeptiert höchstens 65.536 Body-Bytes pro Request (einschließlich unbekannter POST-Routen). Übergrößen werden anhand des angekündigten oder tatsächlichen Umfangs vor Runtime-/Signup-Aufruf mit HTTP 413 beantwortet, auch bei Chunked-Encoding und unvollständig sendenden Clients. GET/HEAD und credential-freies API-/Asset-CORS bleiben erhalten.

DOI-Parameter sind Rohsecrets und werden vor dem Lookup immer neu mit SHA-256 gehasht. Ein gespeicherter `sha256:`-Digest ist kein gültiger Aktivierungstoken; bestehende Rohsecret-Links brauchen keine Migration. Signierte Abmeldung, Statusseiten und Redirects behalten ihren Vertrag. HTTP-Antworten erhalten bei fehlendem Header `nosniff` und `no-referrer`; Öffentliches HTML erlaubt mit `frame-ancestors *` weiterhin die bestehende Cross-Origin-iframe-Einbettung und erhält zunächst eine Script-CSP als Report-Only. Ein pauschaler `X-Frame-Options: SAMEORIGIN`-Header wird dafür nicht ergänzt; explizite strengere Runtime-Policies bleiben erhalten. Die zusätzliche Shadow-DOM-Einbettung benötigt kein iframe und keine CORS-Credentials.
