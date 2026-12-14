# Change: Meldeablauf und Abschluss des Mängelmelders (SUE) im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, welche Texte Nutzerinnen und Nutzer beim Melden eines Mangels in der Smart Village App sehen ([#2193](https://github.com/smart-village-solutions/sva-studio/issues/2193), Reihenfolge 21/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Standardablauf, Fortschrittsanzeige und bestehende SUE-Varianten abgleichen.“

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Mängelmelder / SUE** (`/app-configuration/modules/defect-reports`) in einem eigenen Plugin (#2193: „Eigenes Plugin gemäß Bedienzuschnitt.“), mit zwei Reitern (Carsten, 14.12.2026):
  - **Meldeablauf**: Titel und Untertitel der Schritte der Fortschrittsanzeige (Datei `sueReportProgress`); Ortsname und Fehlermeldung der Gebietsprüfung (`settings.sue.limitOfArea.city`, `.errorMessage`).
  - **Abschluss**: Texte beim und nach dem Absenden (`settings.sue.sueReportScreen.reportSendLoading.*`, `.reportSendDone.*`), Status „Unbearbeitet“ (`settings.sue.showInternalPendingStatus`), Feedback (`sueReportScreen.showFeedbackSection`, `.defaultRating`, `.feedbackFormTexts.*`).
- Ein „Einstellungen speichern“ für beide Reiter und beide Dateien.
- Versionswähler „App-Version“ aus `add-app-version-selection`.
- Kachel „Mängelmelder“ in der Modul-Übersicht führt auf die Seite.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei, mehrere Dateien in einem Speichern) und `add-app-version-selection` voraus. Seitenaufbau und Modul-Übersicht wie `add-app-weather-configuration`.

## Nicht-Ziele

- Die Schnittstelle zu SUE pflegt das SVS-Team (Carsten, 14.12.2026). `settings.sue.apiConfig.*` (Verbindungen, `whichApi`, Server-Adressen, API-Schlüssel, Gebietsdienst, `jurisdictionId`) bleibt erhalten und wird nicht angezeigt.
- Kein GenericItem `DefectReport` und keine Fallverwaltung (#2193 Z. 17); `settings.defectReports.*` bleibt erhalten.
- Schritte anlegen, entfernen oder umsortieren; `content`, `inputs`, `requiredInputs`, `subtitleAlt` bleiben erhalten.
- `limitOfArea.postalCodes`, `.zipCodes`, `sueReportScreen.reportTerms.*`, `appDesignSystem.sueStatus.*`, `.sueListItem.*`, `.sueReportScreen.*`, `sections.*Sue*`, `sueHomeCarousel`: bleiben erhalten.
- Kein Anlegen fehlender Dateien. Keine Änderung an App, Mainserver oder SUE-Server.

## Impact

- Affected specs: neue Capability `app-defect-reports-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-sue`), `packages/sva-mainserver` (Feldregister, Dokumenttyp `sueReportProgress`, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Modul-Kachel, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Mängelmelder / SUE)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Mängelmelder / SUE“
- Referenzen: App `smart-village-app-app` @`4adebd72`
