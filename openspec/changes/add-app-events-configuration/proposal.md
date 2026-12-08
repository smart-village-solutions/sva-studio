# Change: Liste, Kalender, Detailansicht und „Veranstaltung melden“ für Events im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, wie die Smart Village App Veranstaltungen in Liste, Kalender und Detailansicht zeigt ([#2189](https://github.com/smart-village-solutions/sva-studio/issues/2189), Reihenfolge 3/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: Kalender- und Detailoptionen.

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Events** (`/app-configuration/modules/events`), gestaltet nach der Figma-Seite **„App · Events“**, mit drei Tabs:
  - **Liste und Kalender**: `settings.calendarToggle`, `settings.eventCalendar.subList`, `settings.eventCalendar.dotCount`, `sections.limitEvents`
  - **Detailansicht**: `settings.eventDetail.numToRender`, `settings.eventDetail.appointmentsShowMoreButton`
  - **Veranstaltung melden**: `sections.eventListIntro.introText`, `.buttonType`, `.buttonTitle`, `.url`, `.formIntroText`
- `settings.eventCalendar.genericItemEventSources` (weitere Inhalte in Liste, Kalender, Startseitenblock und Widget) wird angezeigt, nicht bearbeitet, und bleibt erhalten.
- Ein gemeinsames „Einstellungen speichern“ über alle Tabs; Konflikte über den bestehenden Abgleich.
- Rechte über das Plugin `events` (`events.appConfiguration.read` / `.update`), Feldregister mit Mindest-App-Version, Ergebnisstatus `rejected` / `invalid` und Feldzustände nach `add-app-configuration-module-contract` (ADR-073).
- Kombinationsprüfung „Veranstaltung melden“ gegen das zusammengeführte Ergebnis, gemeinsame Konfliktentscheidung für die Gruppe, sichere `formIntroText`-Erzeugung und URL-Regel (Korrektur Review, Carsten, 08.12.2026).
- Versionswähler „App-Version“ aus `add-app-version-selection` mit grünem Hinweis bei der aktuellen und gelbem Hinweis samt „Diese Version bearbeiten“ bei älteren Versionen.
- Kachel „Events“ in der Modul-Übersicht führt auf die Detailseite.

## Abhängigkeit

Baut auf `add-app-configuration-module-contract` (gemeinsamer Vertrag, ADR-073), `add-app-weather-configuration` (Modul-Übersicht, Seitenaufbau, `stringField`) und dem Tab-Aufbau aus `add-app-news-configuration` auf.

## Nicht-Ziele

- Keine Pflege von Veranstaltungen (Plugin `events`).
- `sections.showEvents`, `headlineEvents`, `buttonEvents` gehören zur Startseite; sie werden erhalten, nicht bearbeitet.
- `sections.eventDetailTitle`: kein Verbraucher im App-Code; wird erhalten.
- `genericItemEventSources` bearbeiten (offene Frage).
- Keine Änderung an der App und am Rails-Mainserver (`smart-village-app-mainserver`). Die Vertragsänderungen betreffen nur das Studio-Paket `@sva/sva-mainserver` (Korrektur Review, Carsten, 08.12.2026).

## Impact

- Affected specs: neue Capability `app-events-configuration`
- Affected code: Studio-Paket `packages/sva-mainserver` (`@sva/sva-mainserver`: Verträge, Abgleich), `packages/routing` (Route, `appModules.requiredAnyPermissions`), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n, `app-configuration-sync.server.ts`), Plugin `events` (Actions)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Feldregister Events, Dokument `globalSettings`), `docs/architecture/08-cross-cutting-concepts.md` (Rechte je Feld für Plugin `events`, HTML-Text-Feldart)
- ADR: `docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md`
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Events“
- Referenzen: App `smart-village-app-app` (`src/components/screens/EventRecords.js`, `src/components/Calendar.tsx`, `src/components/screens/EventRecord.js`, `src/components/screens/OpeningTimesCard.js`, `src/screens/EventSuggestionScreen.tsx`, `src/screens/HomeScreen.js`, `src/components/HomeSection.tsx`, `src/components/widgets/EventWidget.tsx`)
