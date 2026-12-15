# Change: Standortwahl und Standard-Intro der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, ob die Smart Village App Standortfunktionen anbietet und welches Intro sie beim ersten Start zeigt ([#2181](https://github.com/smart-village-solutions/sva-studio/issues/2181), Reihenfolge 6/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Mit der Standortwahl beginnen. Danach das Standard-Intro ausarbeiten und Sondervarianten getrennt erfassen.“

Dabei fällt ein Fehler im bestehenden Studio auf: Das vorhandene Feld „Alternative Standortwahl“ legt beim Speichern ein fehlendes `settings.locationService` an und schaltet damit die Standortfunktionen der App für alle Nutzer ein (siehe `design.md`, „Befunde“).

## What Changes

- Neue Seite **Anwendungen → App → Allgemein** (`/app-configuration/general`) nach der Figma-Seite **„App · Allgemein“**, mit zwei Reitern:
  - **Standort** (`globalSettings`): Schalter „Standortfunktionen der App“ (`settings.locationService`), „Alternative Standortwahl anbieten“ und Ersatzstandort (Breiten- und Längengrad).
  - **Intro**: Schalter „Intro beim ersten Start zeigen“ (`settings.onboarding`) und die Folien aus der Datei `appIntroSlides` (Titel, Text, Bild, Aktion beim Weiterblättern, bei Datenschutz die Datenschutz-Datei).
- **Fehlerbehebung im Abgleich:** Der Abgleich legt `settings.locationService` nie mehr nebenbei an. Unterwerte werden nur geschrieben, wenn die Standortfunktionen an sind.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht (#2181 Z. 13: „Eigenes Plugin gemäß Bedienzuschnitt.“; #2180: „namespaced Actions“). Planungskennung `app-general`, technische ID vor Umsetzung festlegen.
- „Alternative Standortwahl“ zieht aus dem Formular „App-Konfiguration“ in dieses Plugin (#2180: „Keine doppelte Persistenz desselben Felds in zwei Plugins“).
- Ein „Einstellungen speichern“ für beide Reiter und beide Dateien (Figma).
- Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei, mehrere Dateien in einem Speichern) und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`. Der gemeinsame Abgleich aus #2180 muss eine zweite Datei (`appIntroSlides`, Liste als Wurzel) lesen und schreiben, wie `voucherHome` in `add-app-vouchers-configuration`.

## Nicht-Ziele

- Weitere Bereiche aus dem Ticket (spätere Schritte): Karte (`mapSettings` u. a.), Barrierefreiheit, allgemeines Verhalten, Feedback, `floorPlan`, `infoModal`, `loginModal` und die `*Content`-Dateien. Sie werden nicht verändert.
- „Nach Entfernung sortieren“ (`settings.locationService.sortByDistance`): wird nicht bearbeitbar, der Wert bleibt erhalten (Carsten, 09.12.2026).
- Sondervarianten des Intros (`video`, `videoAspectRatio`, `button`, `primaryAction`, `secondaryAction`, `layout`, `claim`, `darkModeFill`, `privacyContentName`, `termsContentName`): kein Verbraucher in der App; sie bleiben erhalten.
- `settings.locationService.tours.initialMapMinZoom`: kein Aufruf im App-Code; bleibt erhalten.
- Beschriftungen in den App-Einstellungen (`settingsScreenListItemTitles.onboarding`, `.termsAndConditions`): im Ticket nur [CODE], in keiner Kommune im Bestand.
- Kein Anlegen fehlender Dateien. Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-general-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-general`), `packages/sva-mainserver` (Registereinträge, Dokumenttyp `appIntroSlides`, Abgleich inkl. Fehlerbehebung), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Allgemein), `docs/architecture/08-cross-cutting-concepts.md` (Fehlerbehebung `locationService`, zwei Dateien in einem Speichern)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Allgemein“
- Referenzen: App `smart-village-app-app` @`4adebd72`
