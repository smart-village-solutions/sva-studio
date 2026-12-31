# Technischer Entwurf: Mängelmelder / SUE

Umfang nach Carsten (14.12.2026): Reiter „Meldeablauf“ und „Abschluss“. Jede Regel ist belegt im App-Code (`smart-village-app-app` `4adebd72`, Mindestversion per `git grep` über alle Tags) oder in Philipps Issues #2193 und #2180; sonst ist sie als Entscheidung von Carsten markiert.

## Wie die App die Werte liest

Alles hängt an `settings.sue`: Fehlt es oder ist es leer (`Object.keys(sue).length`, `src/ConfigurationsProvider.tsx` Z. 73–74), lädt die App weder die SUE-Konfiguration noch `sueReportProgress` (Z. 89–100). Die App führt ihren Standard (`src/config/sue/default.ts`) tief mit `settings.sue` und `sueReportProgress` zusammen (`ConfigurationsProvider.tsx` Z. 46–56, 120–124). Der SUE-Server liefert nur `geoMap`, `limitation` und `requiredFields` (`src/queries/SUE/configurations.tsx` Z. 44–48) und überdeckt keines der Felder unten.

## Felder

| Feld | Dokument / Pfad | Wirkung in der App | Ohne Angabe | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- |
| Titel eines Schritts | `sueReportProgress` `[*].title` | Überschrift des Schritts in der Fortschrittsanzeige, auch im Vorlesetext | kein Text | 4.0.0 | `SueReportProgress.tsx` Z. 61–69; #2193 Z. 217 |
| Untertitel eines Schritts | `sueReportProgress` `[*].subtitle` | Text unter der Überschrift | kein Text | 4.0.0 | `SueReportProgress.tsx` Z. 70–72; #2193 Z. 215 |
| Ortsname | `globalSettings` `settings.sue.limitOfArea.city` | Ort der Gebietsprüfung; schaltet die Prüfung über den Gebietsdienst ein; steht in der Standard-Fehlermeldung | ab 5.0.0: Gebietsname vom SUE-Server ohne Klammerzusatz; davor keine Gebietsprüfung | 4.0.0 | `SueReportScreen.tsx` Z. 284–298, 380–383; `sueHelper.ts` Z. 64–76; v4.3.0 `SueReportScreen.tsx` Z. 335; #2193 Z. 136 |
| Fehlermeldung | `globalSettings` `settings.sue.limitOfArea.errorMessage` | Meldung, wenn der Ort außerhalb liegt | „Bitte geben Sie nur Standorte für {Ort} ein.“ | 4.0.0 | `SueReportScreen.tsx` Z. 297–298, 449, 460; `texts.js` Z. 1743; #2193 Z. 137 |
| Titel / Untertitel beim Senden | `globalSettings` `settings.sue.sueReportScreen.reportSendLoading.title`, `.subtitle` | Text, während die Meldung gesendet wird | kein Text | 4.0.0 | `SueReportSend.tsx` Z. 45, 48, 65–66; #2193 Z. 148–149 |
| Titel / Untertitel nach dem Senden | `globalSettings` `settings.sue.sueReportScreen.reportSendDone.title`, `.subtitle` | Text nach erfolgreichem Senden | kein Text | 4.0.0 | `SueReportSend.tsx` Z. 44, 49, 65–66; #2193 Z. 146–147 |
| Status „Unbearbeitet“ anzeigen | `globalSettings` `settings.sue.showInternalPendingStatus` | Neue Meldungen zeigen „Unbearbeitet“, bis der SUE-Server einen Status liefert; nur `false` schaltet aus | an | 5.0.0 | `sueHelper.ts` Z. 10, 41–47; `constants.ts` Z. 3; `default.ts` Z. 83; #2193 Z. 140 |
| Feedback abfragen | `globalSettings` `settings.sue.sueReportScreen.showFeedbackSection` | Feedback-Formular nach dem Senden | aus | 4.0.0 | `SueReportSend.tsx` Z. 46, 51; `default.ts` Z. 52; #2193 Z. 154 |
| Vorbelegte Sterne | `globalSettings` `settings.sue.sueReportScreen.defaultRating` | Sterne, mit denen die Bewertung startet; bei 0 ist „Absenden“ gesperrt | 0 | 4.1.0 | `SueReportSend.tsx` Z. 42, 52, 147–157, 184; #2193 Z. 141 |
| Texte des Feedback-Formulars | `globalSettings` `settings.sue.sueReportScreen.feedbackFormTexts.feedbackHeader`, `.ratingTitle`, `.messageTitle`, `.messagePlaceholder` | Überschrift, Titel Bewertung, Titel Nachricht, Platzhalter Nachricht; das Objekt ersetzt die App-Texte als Ganzes | App-Texte (`texts.js` Z. 1775–1779) | 4.1.2 | `SueReportSend.tsx` Z. 43, 50; #2193 Z. 142–145 |

## Feldregister

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1; Plugin Mängelmelder / SUE, Dokument, Pfad und Mindest-App-Version aus „Felder“. Pfade außer `sueReportProgress` liegen unter `settings.sue` in `globalSettings`.

| Feld | Reiter | Feldart |
| --- | --- | --- |
| `sueReportProgress` mit `[].title`, `[].subtitle` | Meldeablauf | Liste mit fester Struktur (Vertrag Entscheidung 8; Entscheidung 4), Unterschlüssel Text |
| `limitOfArea.city`, `limitOfArea.errorMessage` | Meldeablauf | Text |
| `sueReportScreen.reportSendLoading.title`, `.subtitle`, `sueReportScreen.reportSendDone.title`, `.subtitle` | Abschluss | Text |
| `showInternalPendingStatus`, `sueReportScreen.showFeedbackSection` | Abschluss | Schalter |
| `sueReportScreen.defaultRating` | Abschluss | Zahl |
| `sueReportScreen.feedbackFormTexts.feedbackHeader`, `.ratingTitle`, `.messageTitle`, `.messagePlaceholder` | Abschluss | Text, Feldgruppe (Entscheidung 8) |

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-sue` (#2193 Z. 13; #2180 Z. 131 „namespaced Actions“). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht; alles Weitere nach `add-app-configuration-module-contract`. Seite unter „Anwendungen → App → Module“ (#2180 Z. 31), Kachel „Mängelmelder“ in der Modul-Übersicht (`add-app-weather-configuration`, Umsetzungsentscheidung 14).
2. **Zwei Reiter, ein Speichern** (Carsten, 14.12.2026). Leitdokument `globalSettings`, Folgedokument `sueReportProgress` nach Vertrag Entscheidung 11.
3. **Versionswähler** aus `add-app-version-selection` (Philipp, Call 03.12.2026).
4. **Schritte** als Liste mit fester Struktur nach Vertrag Entscheidung 8, Kennung je Eintrag `content` (`category`, `description`, `location`, `user`; `SueReportScreen.tsx` Z. 140, 180), ohne Hinzufügen, Entfernen und Umsortieren: Die App prüft die Eingaben nach der Position des Schritts, nicht nach `content` (`SueReportScreen.tsx` Z. 393–468). Geändert werden nur `title` und `subtitle`; alle anderen Schlüssel eines Schritts bleiben erhalten (#2193 Z. 222).
5. **Ohne Angabe** zeigt jedes Feld das Verhalten der App aus der Tabelle, der Hilfetext nennt es („Ohne Angabe gilt: …“). Ein geleertes Textfeld entfernt den Schlüssel; dann gilt der App-Standard (Carsten, 14.12.2026). Ausgenommen sind die Feedback-Texte (Entscheidung 8). Textfelder und „Vorbelegte Sterne“ mit gesetztem Wert haben „Festlegung entfernen“, das den Schlüssel löscht; Schalter nicht (`add-app-weather-configuration` Entscheidung 14). Beim Laden schreibt das Studio nichts.
6. **`null`** wirkt bei Texten und Ortsname wie ohne Angabe, bei „Status ‚Unbearbeitet‘ anzeigen“ wie „an“ (`value !== false`, `sueHelper.ts` Z. 10), bei „Feedback abfragen“ wie „aus“. Bei „Vorbelegte Sterne“ wirkt `null` nicht wie 0: Der Standard 0 gilt nur bei fehlendem Wert, die Bewertung startet ohne Wert, und „Absenden“ ist aktiv, weil `null !== 0` (`SueReportSend.tsx` Z. 42, 52, 184). Die Seite zeigt diese Wirkung.
7. **Vorbelegte Sterne.** Bei geänderten Werten sind im Client und Server nur ganze Zahlen von 0 bis 5 zulässig, entsprechend der Bewertungsoberfläche (`SueReportSend.tsx` Z. 147–157). Unveränderte Bestandswerte bleiben bei anderen Änderungen erhalten.
8. **Feedback-Texte nur gemeinsam:** Die App nutzt das Objekt nur als Ganzes: Die App-Texte gelten nur, wenn `feedbackFormTexts` fehlt (`SueReportSend.tsx` Z. 43); vorhandene Schlüssel werden ohne Standard je Schlüssel gelesen (Z. 50), und der App-Standard `default.ts` (Z. 51–65) enthält kein `feedbackFormTexts`, das die Zusammenführung (`ConfigurationsProvider.tsx` Z. 46–56) je Schlüssel ergänzen könnte. Fehlt einer, bleibt die Stelle in der App leer. Ist einer gefüllt, sind alle vier Pflicht; ein einzeln geleerter Text ergibt `invalid`. „Festlegung entfernen“ löscht `feedbackFormTexts` ganz, sofern nur die vier registrierten Schlüssel vorliegen. Weitere Schlüssel sperren den Reset. Der Server prüft das Objekt nach dem Abgleich und lehnt den Reset in diesem Fall mit `invalid` ab. Im Konflikt eine Feldgruppe nach Vertrag Entscheidung 10.
9. **Wirkung je App-Version** nach Vertrag Entscheidung 7 mit den Mindestversionen aus der Tabelle (#2180 Z. 135).
10. **Fehlende Datei** nach Vertrag Entscheidung 9: Das Studio legt `sueReportProgress` nicht an. Ohne Datei bleibt das Meldeformular der App leer (`SueReportScreen.tsx` Z. 765).
11. **Alle übrigen Schlüssel bleiben erhalten**, auch `settings.sue.apiConfig.*` (Carsten, 14.12.2026) (#2193 Z. 222).
12. **Ohne `settings.sue`** (fehlt oder ist leer, `Object.keys(sue).length`, `ConfigurationsProvider.tsx` Z. 73–74) zeigt die Seite in der gewählten Variante nur einen Hinweis ohne Felder; der Server weist Änderungen mit `rejected` (`sueNotConfigured`) ab (Carsten, 14.12.2026) (ein nicht leeres `settings.sue` schaltet den Mängelmelder in der App ein: `ConfigurationsProvider.tsx` Z. 73–74, 89–100).

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Mängelmelder / SUE“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=555-10901

| Frame | Inhalt |
| --- | --- |
| 02 · Meldeablauf | Schritte, Ortsname, Fehlermeldung |
| 03 · Abschluss | Texte beim und nach dem Senden, Status „Unbearbeitet“, Feedback |
| 05 · Ältere Version | ältere Variante gewählt |
| 06 · Smartphone | Auswahlfeld statt Reitern |

## Befunde

1. **Die Prüfung der Schritte hängt an der Position** (`SueReportScreen.tsx` Z. 393–468): Umsortieren oder Entfernen bricht die Prüfung.
2. **Feedback-Texte ersetzen den App-Standard als Ganzes** (`SueReportSend.tsx` Z. 43): Ist nur ein Text gesetzt, fehlen die anderen drei.
