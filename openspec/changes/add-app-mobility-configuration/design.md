# Technischer Entwurf: ÖPNV und Mobilität

Umfang freigegeben von Carsten am 14.12.2026. Jede Regel hat eine Quelle: Ticket, App-Code, Vertrag oder eine Entscheidung von Carsten.

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Pfade laut #2195 Z. 25–46.

| Pfad | Verbraucher | Wirkung | Ohne Angabe / `null` | Einstufung |
| --- | --- | --- | --- | --- |
| `settings.bbnavi` | `AddressSection.tsx` Z. 43–57, 66, 131–144 | Link „Routenplaner bbnavi“ unter Adressen mit Koordinaten; öffnet `<bbnavi><Start>/<Ziel>/` | kein Link; `null` und `""` ebenso (Z. 131 `bbNaviBaseUrl?.length`) | editierbar |
| `settings.bus.uri` | `hooks/bus.ts` Z. 101, 131, 164, 188, 240, 299, 319 | Adresse des BUS-Dienstes | BUS lädt nichts; `null` ebenso (`!!bus.uri`) | editierbar |
| `settings.bus.apiKey` | `queries/bus.js` Z. 19–30 | Header `x-api-key`, nur wenn gesetzt | kein Header; `null` ebenso | editierbar (Geheimnis) |
| `settings.bus.areaId` | `BUS/IndexScreen.js` Z. 199; `BUS/DetailScreen.js` Z. 70 | voreingestelltes Gebiet | kein Gebiet vorausgewählt; `null` ebenso | editierbar |
| `settings.bus.initialFilter[*]` | `BUS/IndexScreen.js` Z. 51–56, 74–91, 204 | Ansichten oben auf der BUS-Startseite in dieser Reihenfolge, die erste vorausgewählt; Werte `top10`, `lifeSituations`, `search`, `aToZ`, Unbekanntes und Doppeltes verwirft die App | Lebenslagen, Suche, A–Z (Z. 34–40); `null` siehe Befund 2 | editierbar |
| `settings.bus.federalState` | `config/bus.ts` Z. 22–35; `queries/bus.js` Z. 27 | Header `x-federal-state` | jede BUS-Anfrage schlägt fehl (Befund 3) | erhalten (Carsten, 14.12.2026) |
| `settings.bus.lifeSituationsRootSearchWord` | `hooks/bus.ts` Z. 89 | Suchwort der Lebenslagen | Standard-Suchwort | erhalten (nicht im Ticket) |
| `settings.busBb.*` inkl. `busBb.v2`, `isMultiCity`, Städte-Kennungen | ab App 5.0.0 kein Leser (`docs/MIGRATION_V4.3.0_TO_V5.0.0.md` Z. 50–51) | – | – | erhalten (Carsten, 14.12.2026) |
| `bb-bus-top10` `$[*]` | ab App 5.0.0 kein Leser (Befund 1) | – | – | erhalten (Carsten, 14.12.2026) |

## Feldregister ÖPNV und Mobilität

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1; alle im Dokument `globalSettings`, Besitzer ist das Plugin dieser Seite. Mindest-App-Version per `git grep <schlüssel> <tag> -- src`, erster Tag mit Treffer.

| Feld | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- |
| `mobilityRoutePlanner` | `settings.bbnavi` | `httpsUrl` | 2.1.3 |
| `mobilityBusUri` | `settings.bus.uri` | `httpsUrl` | 5.0.0 |
| `mobilityBusApiKey` | `settings.bus.apiKey` | Geheimnis | 5.0.0 |
| `mobilityBusAreaId` | `settings.bus.areaId` | Zahl (#2195 Z. 34: integer) | 5.0.0 |
| `mobilityBusInitialFilter` | `settings.bus.initialFilter` | geordnete Mehrfachauswahl | 5.0.0 |

Alle übrigen Pfade stehen nicht im Register und bleiben erhalten.

## Befunde

1. **Busliste umbenannt.** App 5.0.0 lädt `bus-top10` (`hooks/bus.ts` Z. 362), nicht `bb-bus-top10` (#2195 Z. 23).
2. **`initialFilter: null` bricht die BUS-Startseite ab.** Der Standardwert greift nur bei fehlendem Schlüssel; bei `null` ruft `getEffectiveInitialFilter` `null.map` auf (`IndexScreen.js` Z. 74–76).
3. **Adresse ohne Bundesland.** Fehlt `federalState` oder ist es unbekannt, wirft jede BUS-Anfrage einen Fehler (`config/bus.ts` Z. 22–33).

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-transport` (#2195 Z. 13). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht; Rechte je Feld nach Vertrag Entscheidung 2.
2. **Seitenkopf mit Versionswähler** aus `add-app-version-selection`. Wirkung je App-Version nach Vertrag Entscheidung 7 mit den Mindest-Versionen aus dem Feldregister.
3. **Adressen** (`bbnavi`, `bus.uri`) als Textfelder mit der vorhandenen Feldart `httpsUrl` aus Wetter. Änderungen werden im Client und serverseitig nach dem Abgleich geprüft. Die Hilfe am Routenplaner benennt, dass die App Adresskoordinaten an das konfigurierte Ziel übergibt. Ein geleertes Feld entfernt den Schlüssel; dann gilt der App-Standard. Gesetzte Werte entfernt „Festlegung entfernen“ (Wetter, Entscheidung 14).
4. **Zugangsschlüssel** `bus.apiKey` nur in der Feldart Geheimnis (`add-app-weather-configuration` Entscheidung 8, Vertrag Entscheidung 6): Zustand `set` ohne Wert; der Wert erscheint nie in Antwort, Konflikt, Fehlermeldung oder Log. `globalSettings` wird an die App ausgeliefert. Deshalb sind hier ausschließlich dafür freigegebene Client-Schlüssel zulässig. Die Oberfläche nennt diesen Zweck bei der Eingabe. Bei Wechsel der normalisierten BUS-Origin muss der Save einen vorhandenen Schlüssel ausdrücklich entfernen oder durch einen für das neue Ziel freigegebenen Schlüssel ersetzen. Beim Entfernen der Adresse ist ein vorhandener Schlüssel zu entfernen. Die Prüfung gilt für den Zustand nach dem Konfliktabgleich. Weicht das Ziel vom bei der Schlüsseleingabe bestätigten Stand ab, ist eine neue Bestätigung erforderlich.
5. **Gebiet** `bus.areaId` als Zahlenfeld, „Festlegung entfernen“ bei gesetztem Wert. Fehlt für BUS ein gültiges Bundesland gemäß `config/bus.ts`, bleibt seine Einrichtung gesperrt. Die Seite verweist auf die Mainserver-Pflege. Adresse und Schlüssel können weiterhin gemeinsam entfernt werden. Die Routenplaner-Einstellungen bleiben bearbeitbar.
6. **Startansicht** `bus.initialFilter` als geordnete Mehrfachauswahl aus `lifeSituations`, `search`, `aToZ`, `top10` (`IndexScreen.js` Z. 51–56); Liste nach Vertrag Entscheidung 8. Die Seite zeigt den Zustand `null` (Vertrag Entscheidung 6); „Festlegung entfernen“ entfernt dann den Schlüssel. Alle Ansichten abwählen entfernt den Schlüssel; dann gilt der App-Standard. Das Studio schreibt nie `null` und nie `[]` (Befund 2). Der Hilfetext nennt „Ohne Angabe gilt: Lebenslagen, Suche, A–Z.“
7. **Ein Speichern** für die ganze Seite wie `add-app-weather-configuration`; fehlende Datei nach Vertrag Entscheidung 9.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · ÖPNV und Mobilität“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=526-1212
