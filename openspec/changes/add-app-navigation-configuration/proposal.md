# Change: Tableiste und Menü der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse die Beschriftungen der Tabs und die Einträge des Menüs der Smart Village App pflegen können ([#2183](https://github.com/smart-village-solutions/sva-studio/issues/2183), Reihenfolge 8/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Zuerst Standard-Tabs und Hauptmenü gestalten. Frei benannte Ziele, verschachtelte Menüs und Sonder-Queries später bearbeiten.“ #2180 nennt „einen Menüpunkt umsortieren“ als Prüfaufgabe der fachlichen Abnahme.

## What Changes

- **1a · Bestehende Navigation.** Unter **Anwendungen → App → Seiten & Navigation → Hauptnavigation** individuelle Tabs bearbeiten und Menüeinträge sortieren. Seitenmenü und Informationslisten getrennt behandeln. Auch bei inaktiver Navigation die öffentliche Wirkung für andere App-Versionen zeigen.
- **1b · Navigationsseiten.** Im gleichnamigen Reiter den Baum aus den wirksamen Quellen ableiten. Kacheln, Listen, Ziele und Grafiken an ihren vorhandenen Quellen pflegen.
- **1d · Strukturänderungen.** Eine Auswahl zwischen Tableiste und Seitenmenü anbieten. Wechsel des Modus, Änderungen der Tabstruktur sowie Anlage und Löschung von Seiten jeweils erst nach dem zugehörigen Nachweis freigeben.
- Alle Abschnitte verwenden dieselbe Vorschauversion, eigenständige Plugin-Rechte, Formular und berechtigtes JSON sowie die Einzelspeicherung über den Host. Die [Startseite in 1c](../add-app-home-configuration/proposal.md) bleibt ein eigener Beitrag. Die Abnahmekriterien stehen im [Fachkonzept](../../../docs/reference/app-seiten-und-navigation.md#10-fachliche-abnahme).

## Abhängigkeit

Vorausgesetzt sind `add-app-configuration-module-contract`, `add-app-version-selection` und die Erweiterung von `add-shared-app-configuration` für bestätigte Teilbäume. Die Navigation darf nur den zugeordneten Modus in `globalSettings` schreiben. Die Pflege der Bibliotheksreihenfolge bleibt bei Design.

## Nicht-Ziele der zentralen Pflege

- Gemeindedelegation, private Entwürfe und Einzelveröffentlichung folgen separat. Die zentrale Verwaltung bearbeitet öffentliche Konfigurationen direkt.
- Keine automatische Konvertierung von Listen und Kacheln, keine ungeprüfte Anlage fehlender Dokumente und keine stillen Änderungen an abhängigen Quellen.
- Keine getrennte Plattformauswahl, gleichzeitige Hauptnavigation oder Drawer-Icons ohne App-Unterstützung. Kein zweiter gespeicherter Seitenbaum und keine vollständige Simulation aller App-Builds.

## Impact

- Affected specs: neue Capability `app-navigation-configuration`; Ergänzung `app-configuration-module-contract`
- Affected code: neues Plugin-Paket (Planungskennung `app-navigation`), `packages/sva-mainserver` (Quellen, Feldregister, Varianten, Strukturprüfung und abgeleitete Werte), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Navigation)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Navigation“
- Referenzen: App `smart-village-app-app` @`4adebd72`
