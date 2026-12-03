# Change: Kacheln der Gutschein-Startseite im Studio pflegen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, welche Kacheln die Gutschein-Startseite der Smart Village App zeigt und was sie öffnen ([#2191](https://github.com/smart-village-solutions/sva-studio/issues/2191), Reihenfolge 4/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: die bestätigten Felder für die Gutschein-Startseite.

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Gutschein** (`/app-configuration/modules/vouchers`), gestaltet nach der Figma-Seite **„App · Gutschein“**.
- Bearbeitet wird die eigene Datei **`voucherHome`** (Wurzel ist eine Liste), nicht `globalSettings`.
- Je Kachel ein Reiter; im Reiter die Felder der Kachel: Kachelbild (`tile`), Text für Screenreader (`accessibilityLabel`), Titel der Liste (`params.title`), Kopfbild (`params.headerImage`), Kategorie-Auswahl anzeigen (`params.showFilter`), Gutscheine pro Ladevorgang (`params.queryVariables.limit`), Sortierung (`params.queryVariables.order`). Kacheln anlegen, entfernen und umsortieren ist im Studio nicht vorgesehen.
- `routeName`, `params.query`, `params.queryVariables.categoryIds`, `params.skipResourceFilters` und unbekannte Schlüssel werden angezeigt bzw. erhalten, nicht bearbeitet.
- Kacheln, die nicht auf die Gutscheinliste (`VoucherIndex`) führen, sind nur sichtbar.
- Rechte über das Plugin `vouchers` (`vouchers.appConfiguration.read` / `.update`).
- Versionswähler „App-Version“ aus `add-app-version-selection` mit grünem Hinweis bei der aktuellen und gelbem Hinweis samt „Diese Version bearbeiten“ bei älteren Versionen.

## Abhängigkeit

Baut auf `add-app-weather-configuration` und dem Reiter-Aufbau aus `add-app-news-configuration` auf. Neu: Der gemeinsame Abgleich aus #2180 muss ein zweites Dokument (`voucherHome`) mit Liste als Wurzel lesen und schreiben.

## Nicht-Ziele

- Keine Pflege von Gutscheinen (Plugin `vouchers`, #1431).
- Kein Text oben auf der Gutschein-Startseite (`voucherHomeText`, HTML-Datei; gehört zu den App-Texten).
- Kein Anlegen, Entfernen und Umsortieren von Kacheln (bleibt beim SVS-Team).
- Keine Bearbeitung von `categoryIds` (Wirkung in der App ungeklärt, siehe offene Fragen).
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-vouchers-configuration`
- Affected code: `packages/sva-mainserver` (Dokumenttyp `voucherHome`, Verträge, Abgleich), `packages/routing`, `apps/sva-studio-react`
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Gutschein“
- Referenzen: App `smart-village-app-app` (`src/screens/Voucher/VoucherHomeScreen.tsx`, `src/screens/Voucher/VoucherIndexScreen.tsx`, `src/components/screens/ServiceTile.tsx`, `src/queries/vouchers.ts`); Mainserver `app/graphql/resolvers/generic_item_search.rb`
