# Change: Öffnungszeiten der Orte im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, wie die Smart Village App Öffnungszeiten in der Ortsansicht darstellt ([#2190](https://github.com/smart-village-solutions/sva-studio/issues/2190)). Laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180) ist „Öffnungszeiten bei Orten anzeigen“ die erste Prüfaufgabe für die App-Konfiguration: eine Einstellung im zuständigen Fachbereich selbstständig finden, verstehen und ändern.

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Orte** (`/app-configuration/modules/places`) hinter der Modul-Übersicht aus `add-app-weather-configuration`, gestaltet nach der Figma-Seite **„App · Orte“**.
- Abschnitt **Öffnungszeiten** mit zwei Schaltern, je mit Zustand „Nicht festgelegt“:
  - `globalSettings.settings.showOpeningTimes`: Status „Geöffnet / Geschlossen“ in der Ortsansicht
  - `globalSettings.settings.openingTimes.groupByWeekday`: gleiche Öffnungszeiten mehrerer Wochentage zusammenfassen
- Ohne Angabe zeigt die App beides an (im App-Code festgelegt). „Nicht festgelegt“ zeigt den Schalter deshalb eingeschaltet.
- Ein gemeinsames „Einstellungen speichern“; Konflikte über den bestehenden Abgleich mit Entscheidung je Feld.
- Rechte über das Plugin `poi` (`poi.appConfiguration.read` / `.update`).
- Versionswähler „App-Version“ aus `add-app-version-selection` mit grünem Hinweis bei der aktuellen und gelbem Hinweis samt „Diese Version bearbeiten“ bei älteren Versionen.
- Kachel „Orte“ in der Modul-Übersicht führt auf die Detailseite.

## Abhängigkeit

Baut auf `add-app-weather-configuration` auf (Modul-Übersicht, Routenmuster, Seitenaufbau, Speicherleiste, Konfliktdarstellung). Wird Orte vor Wetter umgesetzt, gehören Übersicht und Sidebar-Eintrag „Module“ (dort Aufgaben 2.1–2.5 und 3.1) in diesen Change.

## Nicht-Ziele

- Keine Pflege von Orten oder Öffnungszeiten selbst (Inhalte im Plugin `poi`).
- Keine Einstellung `settings.showDistanceDirection.poi` (Entfernung und Richtung); die App wertet sie aus, sie steht aber in keinem Ticket (offene Frage).
- Keine Karten- und Standorteinstellungen (gehören zu Allgemein, #2181), keine Suche (Suchen & Filtern, #2184).
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-places-configuration`
- Affected code: `packages/sva-mainserver` (Verträge, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Orte“; Konflikt und Smartphone wie Seite „App · Wetter“ (Frames 04 und 06)
- Referenzen: App `smart-village-app-app` (`src/components/screens/PointOfInterest.tsx`, `src/components/infoCard/InfoCard.tsx`, `src/components/screens/openingTimesSettings.js`, `src/components/screens/OpeningTimesCard.js`)
