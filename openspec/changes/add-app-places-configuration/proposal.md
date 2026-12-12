# Change: Öffnungszeiten der Orte im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, wie die Smart Village App Öffnungszeiten in der Ortsansicht darstellt ([#2190](https://github.com/smart-village-solutions/sva-studio/issues/2190)). Laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180) ist „Öffnungszeiten bei Orten anzeigen“ die erste Prüfaufgabe für die App-Konfiguration: eine Einstellung im zuständigen Fachbereich selbstständig finden, verstehen und ändern.

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Orte** (`/app-configuration/modules/places`) hinter der Modul-Übersicht aus `add-app-weather-configuration`, gestaltet nach der Figma-Seite **„App · Orte“**.
- Abschnitt **Öffnungszeiten** mit zwei Schaltern in der Datei `globalSettings`:
  - `settings.showOpeningTimes` (Feld `placesOpenStatus`): Status „Geöffnet / Geschlossen“ in der Ortsansicht, wirkt ab App 4.0.1
  - `settings.openingTimes.groupByWeekday` (Feld `placesGroupOpeningTimes`): gleiche Öffnungszeiten mehrerer Wochentage zusammenfassen, wirkt ab App 5.0.0
- Ohne Angabe zeigt die App ab der jeweiligen Mindest-Version beides an (im App-Code festgelegt). „Nicht festgelegt“ zeigt den Schalter deshalb eingeschaltet.
- Rechte, Feldzustände, Mindest-App-Versionen, Ergebnisstatus und Navigation nach dem gemeinsamen Vertrag `add-app-configuration-module-contract` (ADR-073). Modulspezifisch: Plugin `poi` mit `poi.appConfiguration.read` / `.update`; diese Actions öffnen nur die beiden Orte-Felder (Korrektur Review, Carsten, 08.12.2026).
- Das Plugin `poi` ist ein Standard-Content-Plugin; das Plugin-SDK erzeugt dort nur `poi.read/create/update/delete`. Der Change ergänzt die zusätzlichen Permissions im Plugin selbst, indem es `permissions` und `moduleIam` überschreibt, wie `news` und `vouchers`; das SDK bleibt unverändert (Korrektur Review, Carsten, 08.12.2026).
- Ein gemeinsames „Einstellungen speichern“; Konflikte über den bestehenden Abgleich mit Entscheidung je Feld.
- Versionswähler „App-Version“ für die Datei `globalSettings` nach `add-app-version-selection`.
- Kachel „Orte“ in der Modul-Übersicht führt auf die Detailseite; sichtbar nur mit `poi.appConfiguration.read` und aktivem Plugin.

## Abhängigkeit

- `add-app-configuration-module-contract`: Feldregister, Rechte je Feld, Feldzustände, Mindest-App-Version, `rejected` / `invalid`, fehlende Datei. Muss vorher oder gemeinsam umgesetzt werden.
- `add-app-weather-configuration`: Modul-Übersicht, Routenmuster, Seitenaufbau, Speicherleiste, Konfliktdarstellung. Wird Orte vor Wetter umgesetzt, gehören Übersicht und Sidebar-Eintrag „Module“ (dort Aufgaben 2.1–2.6 und 3.1) in diesen Change.
- `add-app-version-selection`: Versionswähler und Hinweise zur gewählten Version.

## Nicht-Ziele

- Keine Pflege von Orten oder Öffnungszeiten selbst (Inhalte im Plugin `poi`).
- Keine Einstellung `settings.showDistanceDirection.poi` (Entfernung und Richtung); die App wertet sie aus, sie steht aber in keinem Ticket (offene Frage).
- Keine Karten- und Standorteinstellungen (gehören zu Allgemein, #2181), keine Suche (Suchen & Filtern, #2184).
- Keine Änderung an App oder Mainserver. Das Studio legt eine fehlende `globalSettings` nicht an.

## Impact

- Affected specs: neue Capability `app-places-configuration`
- Affected code: `packages/plugin-poi` (Contribution mit zusätzlichen Permissions, Übersetzungen), `packages/sva-mainserver` (Feldregister, Abgleich), `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` (Rechte je Feld), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Orte-Felder im Feldregister, Plugin `poi` mit Konfigurationsrechten), `docs/architecture/08-cross-cutting-concepts.md` (Rechte je Feld am Beispiel `poi`)
- ADR: `docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md` (keine neue ADR)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Orte“; Konflikt und Smartphone wie Seite „App · Wetter“ (Frames 04 und 06)
- Referenzen: App `smart-village-app-app` (`src/components/screens/PointOfInterest.tsx`, `src/components/infoCard/InfoCard.tsx`, `src/components/screens/openingTimesSettings.js`, `src/components/screens/OpeningTimesCard.js`)
