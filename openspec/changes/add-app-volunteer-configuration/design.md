# Technischer Entwurf: Ehrenamt

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Mindest-App-Version per `git grep <schlüssel> <tag> -- src`, erster Tag mit Treffer.

Vor und nach der Anmeldung lädt die Ehrenamt-Startseite je eigene Kachel-Datei (`VolunteerHomeScreen.tsx` Z. 83–87), der persönliche Bereich `volunteerPersonalTiles` (`VolunteerPersonalScreen.tsx` Z. 61). Die App zeigt die Kacheln in Listenreihenfolge; ein Tipp öffnet `routeName` mit `params` (`ServiceTile.tsx` Z. 117).

| Datei / Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `globalSettings` `hdvt.events` | `EventWidget.tsx` Z. 23, `HomeScreen.js` Z. 260, `EventRecords.js` Z. 76 | HumHub-Termine im Widget, im Startseitenbereich und (ab 3.3.0) in der Veranstaltungsliste | aus (`= false`) | editierbar |
| Kacheln `[*]` (alle drei Dateien) | `ServiceTiles.js`, `Service.tsx` | eine Kachel je Eintrag, in Listenreihenfolge | keine Kacheln | Reihenfolge editierbar |
| `[*].accessibilityLabel` | `ServiceTile.tsx` Z. 190–193 | Screenreader-Text der Kachel | ohne Beschreibung | editierbar |
| `volunteerPersonalTiles` `[*].title` | `ServiceTile.tsx` Z. 254–275 | Text unter der Kachel | kein Text | editierbar |
| `[*].params.title` | `VolunteerIndexScreen.tsx` Z. 130 | Seitentitel der geöffneten Liste | leerer Titel | erhalten (Carsten, 14.12.2026) |
| `[*].routeName`, `[*].params.query` | `ServiceTile.tsx` Z. 117, `VolunteerIndexScreen.tsx` Z. 115 | Ziel der Kachel | – | erhalten, Kennung |
| übrige Schlüssel (`tile`, `params.queryVariables.name`, `params.rootRouteName`, `params.queryOptions.refetchInterval` u. a.) | – | – | – | erhalten |

## Feldregister Ehrenamt

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Alle Felder gehören dem Ehrenamt-Plugin.

| Feld | Dokument | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- | --- |
| `volunteerEvents` | `globalSettings` | `hdvt.events` | Schalter | 3.0.0 |
| `volunteerHomeTiles` | `volunteerHomeTiles` | `$` (Liste) | Liste: Reihenfolge, `accessibilityLabel` | 3.0.5 |
| `volunteerHomeTilesLoggedIn` | `volunteerHomeTiles-loggedIn` | `$` (Liste) | Liste: Reihenfolge, `accessibilityLabel` | 3.0.5 |
| `volunteerPersonalTiles` | `volunteerPersonalTiles` | `$` (Liste) | Liste: Reihenfolge, `title`, `accessibilityLabel` | 3.0.5 |

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-volunteer` (#2197 Z. 13). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht; Rechte und Feldzustände nach dem Vertrag.
2. **Leitdokument `globalSettings`**, Folgedokumente die drei Kachel-Dateien (Vertrag Entscheidung 11).
3. **Kacheln als Listen mit fester Struktur** (Vertrag Entscheidung 8). Kennung einer Kachel: `routeName` + `params.query` (Ziel, `ServiceTile.tsx` Z. 117). Kein Hinzufügen, kein Entfernen, Ziele unverändert (Carsten, 14.12.2026). Umsortieren ändert nur die Reihenfolge; jeder Eintrag behält alle nicht bearbeiteten Schlüssel.
4. **Schalter `hdvt.events`.** Beschriftung „Ehrenamts-Termine zeigen“. Fehlend und `null` ergeben aus (`EventWidget.tsx` Z. 23); Hilfetext nennt die Wirkung (Widget und Startseite ab 3.0.0, Veranstaltungsliste ab 3.3.0, `EventRecords.js` Z. 76) und „Ohne Angabe gilt: aus.“ (Carsten, 14.12.2026). Fehlt `hdvt`, legt der Abgleich ihn beim Einschalten an; Nachbarn in `hdvt` (z. B. `reporting`) bleiben.
5. **Fehlende Datei** nach Vertrag Entscheidung 9: Das Studio legt keine Kachel-Datei an.
6. **Leere Beschriftung.** Ein geleertes Feld entfernt seinen Schlüssel, wenn die Kachel durch `title` oder `accessibilityLabel` einen nicht leeren Namen behält. Client und Server prüfen das nach dem Abgleich bei geänderter Beschriftung. Umsortieren und Änderungen anderer Kacheln erhalten namenlosen Altbestand. Ohne `title` zeigt die App keinen Text unter der Kachel (`ServiceTile.tsx` Z. 254), ohne `accessibilityLabel` setzt sie kein eigenes Screenreader-Label für die Kachel (`ServiceTile.tsx` Z. 190–194).
7. **`params.title` bleibt erhalten** und gehört nicht zur Beschriftung (Carsten, 14.12.2026).

## Befund

Ist `settings.personalizedTiles` aktiv, sortiert die App nach der gespeicherten Reihenfolge des Nutzers unter der Kennung `title || accessibilityLabel` (`personalizedTiles.ts` Z. 15–16, Z. 42–51). Eine geänderte Beschriftung oder Reihenfolge wirkt dann für diesen Nutzer anders.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Ehrenamt“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=555-1563
