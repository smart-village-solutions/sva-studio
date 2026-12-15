# Technischer Entwurf: Ratsinformation

Jede Regel ist belegt im App-Code (`smart-village-app-app` `4adebd72`, Mindestversion per `git grep` über alle Tags), in #2201, #2180 oder im Vertrag `add-app-configuration-module-contract`.

## Felder

| Feld | Pfad | Wirkung in der App | Ohne Angabe und bei `null` | Mindest-App-Version | Einstufung | Beleg |
| --- | --- | --- | --- | --- | --- | --- |
| GraphQL-Endpunkt des Ratsinformations-Dienstes | `settings.oParl.uri` | Einzige Datenquelle aller Ratsinfo-Seiten (Sitzungskalender, Personen, Gremien); eigener GraphQL-Client, ohne Cache | Abfragen schlagen fehl; die Seiten zeigen „Bitte überprüfen Sie Ihre Internetverbindung.“ | 3.0.0 | editierbar | `hooks/apollo.ts` Z. 8–13, `OParlClient.tsx` Z. 5–9, `OParlCalendarScreen.tsx` Z. 120–124, `OParlDetailScreen.tsx` Z. 44–48, `config/texts.js` Z. 567; #2201 Z. 25 [BESTAND] |
| – | `settings.oParl.KarlsruheUri`, `.MannheimUri`, `.StuttgartUri` | kein Leser in `src/`, auch nicht in der Git-Historie | – | – | erhalten | #2201 Z. 22–24 [PRÜFEN], Z. 30 |

`null` wirkt wie fehlend: `hooks/apollo.ts` Z. 10 übergibt den Wert unverändert, eine Dienst-Adresse fehlt in beiden Fällen. Vor 3.0.0 kam die Adresse aus den App-Secrets (`OParlClient.tsx` Z. 9 in `v2.6.1`).

## Entscheidungen

1. **Eigenes Plugin**; technische ID vor Umsetzung festlegen (#2201 Z. 11). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht (#2180 Z. 131). Rechte, Feldzustände, Ergebnisstatus und Navigation nach `add-app-configuration-module-contract`.
2. **Seite** unter Anwendungen → App → Module → Ratsinformation / OParl (#2201 Z. 11), Route unter App › Module, Kachel in der Modul-Übersicht. Ein Bereich mit einem Feld.
3. **Versionswähler** aus `add-app-version-selection` für `globalSettings` (Philipp, Call 03.12.2026, `add-app-weather-configuration` Entscheidung 4). Wirkung je App-Version nach Vertrag Entscheidung 7 mit Mindestversion 3.0.0.
4. **GraphQL-Endpunkt** als optionales Textfeld mit der vorhandenen `httpsUrl`-Prüfung aus Wetter. Client und Server prüfen Änderungen. Ein unveränderter Bestandswert bleibt erhalten. Der Hilfetext benennt ausdrücklich die erwartete GraphQL-Adresse. Ohne Angabe nennt der Hilfetext das Verhalten der App aus der Tabelle. Ein geleertes Feld und „Festlegung entfernen“ entfernen den Schlüssel (`add-app-weather-configuration` Entscheidung 14). Kein Prüfabruf vor dem Speichern (Carsten, 14.12.2026). Die Seite schreibt nie `null` (Vertrag Entscheidung 6).
5. **Städte-Adressen und alle anderen Schlüssel** unter `settings.oParl` und `settings` bleiben erhalten und werden nicht angezeigt (#2201 Z. 30–31; #2180 Z. 117).
6. **Nur `globalSettings`**, nur über den gemeinsamen Abgleich (#2201 Z. 33).

## Befunde

1. **GraphQL statt OParl-REST.** Die App schickt GraphQL-Abfragen (`oParlMeetings`, `oParlAgendaItems`, `oParlKeywordList`; `queries/OParl/meeting.ts`, `queries/OParl/keyword.ts`) an `settings.oParl.uri`. Die OParl-Adresse eines Ratsinformationssystems funktioniert dort nicht.
2. **Kein Modulschalter.** Die App prüft nicht, ob `oParl.uri` gesetzt ist; ob die Ratsinformation erscheint, hängt an Navigation und Startseite.
3. **Neue Adresse wirkt verzögert.** Der Client entsteht beim Öffnen einer Seite (`hooks/apollo.ts` Z. 10); eine neue Adresse wirkt nach neu geladenen `globalSettings` und neu geöffneter Seite.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Ratsinformation“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=526-2934

| Frame | Inhalt |
| --- | --- |
| 01 · Dienst | Adresse gesetzt |
| 02 · Ohne Angabe | Adresse fehlt, Hilfetext zum Verhalten der App |
| 03 · Ältere Version | ältere Variante gewählt, Feld schreibgeschützt |
| 04 · Smartphone | Smartphone-Ansicht |
