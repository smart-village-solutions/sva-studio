# Change: Bestehende App-Seiten und Navigation im Studio pflegen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse die Beschriftungen der Tabs und die Einträge des Menüs der Smart Village App pflegen können ([#2183](https://github.com/smart-village-solutions/sva-studio/issues/2183), Reihenfolge 8/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Zuerst Standard-Tabs und Hauptmenü gestalten. Frei benannte Ziele, verschachtelte Menüs und Sonder-Queries später bearbeiten.“ #2180 nennt „einen Menüpunkt umsortieren“ als Prüfaufgabe der fachlichen Abnahme.

## What Changes

- **0 · Bestand lesen.** Die vorhandenen JSON-Dokumente des jeweiligen Mandanten laden und die Einstiege, Seiten und Verwendungen für eine Vorschauversion ohne Schreibzugriff ableiten. Fehlende Ziele und Rückverweise sind sichtbar.
- **1a · Bestehende Navigation.** Unter **Anwendungen → App → Seiten & Navigation → Hauptnavigation** individuelle Tabs bearbeiten und Menüeinträge sortieren. Seitenmenü und Informationslisten getrennt behandeln. Auch bei inaktiver Navigation die öffentliche Wirkung für andere App-Versionen zeigen.
- **1b · Navigationsseiten.** Im bereits lesbaren Baum den Seiteneditor öffnen. Kacheln, Listen, Ziele und Grafiken an ihren vorhandenen Quellen pflegen.
- **1d · Strukturänderungen.** Eine Auswahl zwischen Tableiste und Seitenmenü anbieten. Wechsel des Modus, Änderungen der Tabstruktur sowie Anlage und Löschung von Seiten jeweils erst nach dem zugehörigen Nachweis freigeben.
- **2 · Dezentrale Pflege.** Identitäten, private Entwürfe und Einzelveröffentlichung nach bestätigter Organisationszuordnung ergänzen. Die offenen fachlichen Entscheidungen sind in [2.1 des Umsetzungsplans](tasks.md#2-dezentrale-pflege) begrenzt.
- Alle Abschnitte verwenden dieselbe Vorschauversion und eigene Plugin-Rechte. Ab 1a gelten Formular und berechtigtes JSON sowie die Einzelspeicherung über den Host. Die [Startseite in 1c](../add-app-home-configuration/proposal.md) bleibt ein eigener Beitrag. Die Abnahmekriterien stehen im [Fachkonzept](../../../docs/reference/app-seiten-und-navigation.md#10-fachliche-abnahme).

## Abhängigkeit

Vorausgesetzt sind `add-app-configuration-module-contract`, `add-app-version-selection` und die Erweiterung von `add-shared-app-configuration` für bestätigte Teilbäume. Die Navigation darf nur den zugeordneten Modus in `globalSettings` schreiben. Die Pflege der Bibliotheksreihenfolge bleibt bei Design.

## Nicht-Ziele der zentralen Pflege

- Gemeindedelegation, private Entwürfe und Einzelveröffentlichung folgen in Abschnitt 2. Die zentrale Verwaltung bearbeitet öffentliche Konfigurationen direkt.
- Keine automatische Konvertierung von Listen und Kacheln, keine ungeprüfte Anlage fehlender Dokumente und keine stillen Änderungen an abhängigen Quellen.
- Keine getrennte Plattformauswahl, gleichzeitige Hauptnavigation oder Drawer-Icons ohne App-Unterstützung. Kein zweiter gespeicherter Seitenbaum und keine vollständige Simulation aller App-Builds.

## Impact

- Affected specs: neue Capability `app-navigation-configuration`; Ergänzung `app-configuration-module-contract`
- Affected code: neues Plugin-Paket (Planungskennung `app-navigation`), `packages/sva-mainserver` (Quellen, Feldregister, Varianten, Strukturprüfung und abgeleitete Werte), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` und `08-cross-cutting-concepts.md`. In Abschnitt 2 zusätzlich Studio-Datenschema und IAM. Für die Seitenlöschung den erforderlichen Mainserver-Schutz nachweisen.
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Navigation“
- Referenzen: App `smart-village-app-app` `4adebd72` und `3bfea584`, SaaS-Mainserver `8c91fb93`
