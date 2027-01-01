# Change: Tableiste und Menü der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse die Beschriftungen der Tabs und die Einträge des Menüs der Smart Village App pflegen können ([#2183](https://github.com/smart-village-solutions/sva-studio/issues/2183), Reihenfolge 8/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Zuerst Standard-Tabs und Hauptmenü gestalten. Frei benannte Ziele, verschachtelte Menüs und Sonder-Queries später bearbeiten.“ #2180 nennt „einen Menüpunkt umsortieren“ als Prüfaufgabe der fachlichen Abnahme.

## What Changes

- Unter **Anwendungen → App → Seiten & Navigation** liefert das Navigationsplugin die Reiter **Hauptnavigation** und **Navigationsseiten**. Die Startseite bleibt ein eigener Beitrag. Den Einstieg vor Umsetzung mit #2183 und dem gemeinsamen Navigationsvertrag abgleichen.
- Die zentrale Redaktion kann Tabbar und Drawer vorbereiten und nach Prüfung umschalten. Vor Strukturänderungen Verwendungen und Versionsgrenzen prüfen. Informationslisten und Drawer getrennt behandeln.
- Kachel- und Listenseiten im Baum zeigen. Ziele, Abfragen und Grafiken im visuellen Editor sowie über berechtigtes JSON pflegen. Die Einzelheiten stehen im [Fachkonzept](../../../docs/reference/app-seiten-und-navigation.md).
- Gemeinsamer Versionswähler, eigenständige Plugin-Rechte und hostgeführter Abgleich mit Rückmeldung je Quelle.

## Abhängigkeit

Vorausgesetzt sind `add-app-configuration-module-contract`, `add-app-version-selection` und die Erweiterung von `add-shared-app-configuration` für bestätigte Teilbäume. Die Navigation darf nur den zugeordneten Modus in `globalSettings` schreiben. Die Pflege der Bibliotheksreihenfolge bleibt bei Design.

## Nicht-Ziele des ersten Lieferabschnitts

- Gemeindedelegation, private Entwürfe und Einzelveröffentlichung folgen separat. Die zentrale Verwaltung bearbeitet öffentliche Konfigurationen direkt.
- Keine automatische Konvertierung von Listen und Kacheln, keine ungeprüfte Anlage fehlender Dokumente und keine stillen Änderungen an abhängigen Quellen.
- Keine getrennte Plattformauswahl, gleichzeitige Hauptnavigation oder Drawer-Icons ohne App-Unterstützung.

## Impact

- Affected specs: neue Capability `app-navigation-configuration`; Ergänzung `app-configuration-module-contract`
- Affected code: neues Plugin-Paket (Planungskennung `app-navigation`), `packages/sva-mainserver` (Quellen, Feldregister, Varianten, Strukturprüfung und abgeleitete Werte), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Navigation)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Navigation“
- Referenzen: App `smart-village-app-app` @`4adebd72`
