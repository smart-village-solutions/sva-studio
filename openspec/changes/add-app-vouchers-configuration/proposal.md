# Change: Kacheln der Gutschein-Startseite im Studio pflegen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, welche Kacheln die Gutschein-Startseite der Smart Village App zeigt und was sie öffnen ([#2191](https://github.com/smart-village-solutions/sva-studio/issues/2191), Reihenfolge 4/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: die bestätigten Felder für die Gutschein-Startseite.

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Gutscheine** (`/app-configuration/modules/vouchers`), gestaltet nach der Figma-Seite **„App · Gutschein“**.
- Bearbeitet wird die eigene Datei **`voucherHome`** (Wurzel ist eine Liste), nicht `globalSettings`. Gutschein ist das erste Modul mit eigenem Dokumenttyp: `voucherHome` wird neu als Dokumenttyp mit Liste als Wurzel eingeführt, mit eigenen Lese-, Save- und Konfliktschemas über das Feldregister aus `add-app-configuration-module-contract`.
- Je Kachel ein Reiter; im Reiter die Felder der Kachel: Kachelbild (`tile`), Text für Screenreader (`accessibilityLabel`), Titel der Gutscheinliste (`params.title`), Bild der Gutschein-Startseite nach Anmeldung (`params.headerImage`), Kategorie-Auswahl anzeigen (`params.showFilter`), Höchstzahl angezeigter Gutscheine (`params.queryVariables.limit`), Sortierung (`params.queryVariables.order`). Kacheln anlegen, entfernen und umsortieren ist im Studio nicht vorgesehen.
- `routeName`, `params.query`, `params.queryVariables.categoryId`, `params.queryVariables.categoryIds`, `params.skipResourceFilters` und unbekannte Schlüssel werden angezeigt bzw. erhalten, nicht bearbeitet.
- Kacheln, die nicht auf die Gutscheinliste (`VoucherIndex`) führen, sind nur sichtbar.
- Rechte, Feldzustände, Mindest-App-Version, Listenkonflikte und fehlende Datei nach `add-app-configuration-module-contract`; modulspezifisch: Plugin `vouchers` mit `vouchers.appConfiguration.read` / `.update`, Dokumenttyp `voucherHome` (Name ohne Unterscheidung von Groß- und Kleinschreibung, wie im Mainserver).
- Versionswähler „App-Version“ aus `add-app-version-selection` für die Varianten von `voucherHome`, mit grünem Hinweis bei der aktuellen und gelbem Hinweis samt „Diese Version bearbeiten“ bei älteren Versionen.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister mit `document`, Rechte je Feld, Ergebnisstatus `rejected`/`invalid`, Listenfelder) und ADR-073 voraus. Baut auf `add-app-weather-configuration` und dem Reiter-Aufbau aus `add-app-news-configuration` auf. Neu und modulspezifisch: Dokumenttyp `voucherHome` mit Liste als Wurzel; der heutige Abgleich projiziert nur `globalSettings` und erwartet eine Objekt-Wurzel.

## Nicht-Ziele

- Keine Pflege von Gutscheinen (Plugin `vouchers`, #1431).
- Kein Text oben auf der Gutschein-Startseite (`voucherHomeText`, HTML-Datei; gehört zu den App-Texten).
- Kein Anlegen, Entfernen und Umsortieren von Kacheln (bleibt beim SVS-Team).
- Kein Anlegen der Datei `voucherHome` (Entscheidung Carsten, 08.12.2026).
- Keine Bearbeitung von `categoryId` und `categoryIds` (`categoryIds` nur lesbar, bestätigt durch Daniel, 16.12.2026).
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-vouchers-configuration`
- Affected code: `packages/sva-mainserver` (neuer Dokumenttyp `voucherHome`, Registereinträge, Lese-/Save-/Konfliktschemas, Abgleich für Listenwurzel), `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` (Rechte je Feld, Bindung an `voucherHome`), `packages/plugin-vouchers/src/plugin.tsx` (Actions), `packages/routing` (Route, `appModules.requiredAnyPermissions`), `apps/sva-studio-react`
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Dokumenttyp `voucherHome`, Registereinträge Plugin `vouchers`), `docs/architecture/08-cross-cutting-concepts.md` (Listenwurzel, Abgleich je Kachel und Schlüssel)
- ADR: `docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md`
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Gutschein“
- Referenzen: App `smart-village-app-app` @`4adebd72` (`src/screens/Voucher/VoucherHomeScreen.tsx`, `src/screens/Voucher/VoucherIndexScreen.tsx`, `src/screens/Voucher/VoucherLoginScreen.tsx`, `src/components/screens/ServiceTile.tsx`, `src/navigation/screenOptions.tsx`, `src/hooks/personalizedTiles.ts`, `src/queries/vouchers.ts`); Mainserver `app/graphql/resolvers/generic_item_search.rb`
