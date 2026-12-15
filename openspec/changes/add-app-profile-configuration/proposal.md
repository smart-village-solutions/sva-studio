# Change: Profilseite und Profilfunktionen der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, was die Profilseite der Smart Village App zeigt und welche Profilfunktionen die App anbietet ([#2185](https://github.com/smart-village-solutions/sva-studio/issues/2185), Reihenfolge 11/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Mit dem Standardprofil beginnen.“

## What Changes

- Neue Seite **Anwendungen → App → Profile** (`/app-configuration/profile`) nach der Figma-Seite **„App · Profile“**, mit zwei Reitern (Umfang: Carsten, 14.12.2026):
  - **Profilseite** (Datei `profile`): Kopfbild (`picture.uri`), Dachzeile (`headline`), Titel (`title`), Beschreibung (`description`), je Button Beschriftung (`subQuery.buttons[*].buttonTitle`) und „Hervorgehoben“ (`subQuery.buttons[*].invert`).
  - **Funktionen** (`globalSettings`): `settings.pushNotifications`, `settings.settingsScreenListItemTitles.pushNotifications`, `settings.conversations`.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht, Planungskennung `app-profiles` (#2185 Z. 13). Die Push-Felder gehören zum vorhandenen Plugin `notifications` (#2185 Z. 17).
- Ein „Einstellungen speichern“ für beide Dateien nach `add-app-configuration-module-contract`, Entscheidung 11.
- Versionswähler „App-Version“ aus `add-app-version-selection` für `globalSettings`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`. Der gemeinsame Abgleich aus #2180 muss die Datei `profile` (Objekt als Wurzel) lesen und schreiben, wie `voucherHome` in `add-app-vouchers-configuration`.

## Nicht-Ziele

- Übrige Pfade aus #2185 (spätere Schritte oder ohne Leser): `settings.profile.*`, `settings.bookmarkIcon.*`, `settings.personalizedPush.*`, `profileService`, `profileCreateContentServiceTop` / `…Bottom`, `profileLoginIntro`. Sie bleiben erhalten.
- In `profile`: `webUrl`, `rootRouteName`, `picture.aspectRatio`, `subQuery` außerhalb von `buttons` sowie Ziel und Symbol der Buttons. Sie bleiben bei Änderungen erhalten. Nur die bestätigte Aktion „Bild entfernen“ darf die bekannte Bildmetadaten-Eigenschaft `picture.aspectRatio` mit dem Bild entfernen. Buttons bleiben in ihrer vorhandenen Struktur und Reihenfolge.
- Kein Anlegen der Datei `profile` (Carsten, 08.12.2026). Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-profile-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-profiles`), `packages/plugin-notifications` (Rechte für die Push-Felder), `packages/sva-mainserver` (Registereinträge, Dokumenttyp `profile`), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Profile, Dokumenttyp `profile`)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Profile“
- Referenzen: App `smart-village-app-app` @`4adebd72`
