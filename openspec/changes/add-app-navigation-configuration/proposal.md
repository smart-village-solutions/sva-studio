# Change: Tableiste und Menü der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse die Beschriftungen der Tabs und die Einträge des Menüs der Smart Village App pflegen können ([#2183](https://github.com/smart-village-solutions/sva-studio/issues/2183), Reihenfolge 8/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Zuerst Standard-Tabs und Hauptmenü gestalten. Frei benannte Ziele, verschachtelte Menüs und Sonder-Queries später bearbeiten.“ #2180 nennt „einen Menüpunkt umsortieren“ als Prüfaufgabe der fachlichen Abnahme.

## What Changes

- Neue Seite **Anwendungen → App → Navigation** (`/app-configuration/navigation`) nach der Figma-Seite **„App · Navigation“**, mit zwei Reitern:
  - **Tableiste** (Datei `tabNavigation`, ab App 4.1.0): Tabs in der Reihenfolge der Datei. Bei eigenen Tabs Beschriftung, Text für Screenreader und Icons aus dem Icon-Set der App (ab App 5.0.0); Standard-Tabs nur angezeigt.
  - **Menü** (Datei `about`, ab App 4.1.0): Reihenfolge, Titel und Text für Screenreader (ab App 5.0.0).
- Die Navigationsart (`globalSettings.navigation`) wird nur angezeigt. Nutzt die App das Seitenmenü, zeigt der Reiter „Tableiste“ nur einen Hinweis, weil die App dann keine Tableiste baut; das Menü bleibt bearbeitbar.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht (#2183 Z. 13: „Eigenes Plugin gemäß Bedienzuschnitt.“). Planungskennung `app-navigation`, technische ID vor Umsetzung festlegen.
- Ein „Einstellungen speichern“ für beide Reiter und beide Dateien.
- Versionswähler „App-Version“ aus `add-app-version-selection` mit `globalSettings` als Leitdokument, ohne dass der Client diese Datei erhält.
- Ergänzung am Vertrag `add-app-configuration-module-contract`, Entscheidung 11: „Leitdokument ohne lesbares Feld“ und „Abgeleitete Werte aus dem Leitdokument“.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei, mehrere Dateien in einem Speichern, abgeleitete Lesefelder) und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`. Der gemeinsame Abgleich muss die Dokumenttypen `tabNavigation` und `about` lesen und schreiben, wie `voucherHome` in `add-app-vouchers-configuration`.

## Nicht-Ziele

- Seitenmenü (Datei `navigation`): später, zusammen mit der Vertragsregel für Objekte mit Schlüsselfolge (Carsten, 09.12.2026).
- Navigationsart umschalten.
- Tabs umsortieren, Tabs oder Menüeinträge hinzufügen oder entfernen (Carsten, 09.12.2026).
- Ziele anzeigen oder bearbeiten, frei benannte Ziele, Sonder-Queries, verschachtelte Menüs (`children`, `tiles`, `widgets`).
- Icon-Set je Tab (`iconSet`), Bild-Icons, hervorgehobener Tab, Füllung der Icons, Farben und Feinlayout der Tableiste: bleiben erhalten. Das Icon-Set der App stellt `add-app-design-configuration` ein.
- Icons im Menü: Die App zeigt sie dort nicht (`About.js`, `TextListItem.tsx`, `CardListItem.js`).
- Kachel-Settings in `globalSettings` (`appDesignSystem.serviceTiles.*`, `personalizedTiles`, `citySelection` u. a.).
- Kein Anlegen fehlender Dateien. Keine Änderung an der App und am Mainserver selbst; das Studio-Paket `packages/sva-mainserver` wird erweitert.

## Impact

- Affected specs: neue Capability `app-navigation-configuration`; Ergänzung `app-configuration-module-contract`
- Affected code: neues Plugin-Paket (Planungskennung `app-navigation`), `packages/sva-mainserver` (Dokumenttypen `tabNavigation` und `about`, Registereinträge, Bereiche ohne IDs, abgeleitete Lesefelder `navigationMode` und `iconFamily`), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Navigation)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Navigation“
- Referenzen: App `smart-village-app-app` @`4adebd72`
