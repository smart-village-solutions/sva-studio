# Change: Nachrichten-Anzeige und Nachrichtenbereiche im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, wie die Smart Village App Nachrichten darstellt und in welche Bereiche sie gegliedert sind ([#2188](https://github.com/smart-village-solutions/sva-studio/issues/2188), Reihenfolge 2/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Heute geht das nur über die JSON-Datei `globalSettings` im Mainserver.

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Nachrichten** (`/app-configuration/modules/news`) hinter der Modul-Übersicht aus `add-app-weather-configuration`, gestaltet nach der Figma-Seite **„App · Nachrichten“**.
- Abschnitt **Anzeige**:
  - `settings.news.listDateFormat`: Datum in Nachrichtenlisten (Auswahl)
  - `settings.news.detailDateFormat`: Datum in der Nachricht (Auswahl)
  - `sections.limitNews`: Nachrichten pro Ladevorgang in der Übersicht (Zahl)
- Abschnitt **Nachrichtenbereiche** (`sections.categoriesNews`): Liste mit Reihenfolge; je Bereich Überschrift, Titel in der Nachricht, Button-Text, Kategorie und optional weitere Kategorien für die Übersicht. Kategorien kommen aus den Nachrichtenkategorien des Mainservers.
- Unbekannte Schlüssel in einem Bereich (z. B. `rootRouteName`, `parentCategoryId`) bleiben beim Speichern erhalten.
- Ein gemeinsames „Einstellungen speichern“; Konflikte über den bestehenden Abgleich.
- Rechte über das Plugin `news` (`news.appConfiguration.read` / `.update`).
- Versionswähler „App-Version“ aus `add-app-version-selection` mit grünem Hinweis bei der aktuellen und gelbem Hinweis samt „Diese Version bearbeiten“ bei älteren Versionen.
- Kachel „Nachrichten“ in der Modul-Übersicht führt auf die Detailseite.

## Abhängigkeit

Baut auf `add-app-weather-configuration` auf (Modul-Übersicht, Seitenaufbau, Speicherleiste, Konfliktdarstellung, Feldart `stringField`).

## Nicht-Ziele

- Keine Pflege von Nachrichten oder Kategorien selbst (Plugin `news`).
- `sections.showNews` (Nachrichten auf der Startseite ein/aus) gehört zur Startseite, wie beim Wetter-Widget.
- `rootRouteName` (aktiver Menüpunkt) gehört zur Navigation; er wird erhalten, nicht bearbeitet.
- `sections.headlineNews` und `sections.buttonNews`: kein Verbraucher im App-Code; werden erhalten, nicht bearbeitet.
- Kein freies moment-Format als Eingabe; vorhandene eigene Formate bleiben erhalten.
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-news-configuration`
- Affected code: `packages/sva-mainserver` (Verträge, Abgleich, neue Feldart Liste), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Nachrichten“; Konflikt wie Seite „App · Wetter“ (Frame 04)
- Referenzen: App `smart-village-app-app` (`src/screens/HomeScreen.js`, `src/components/screens/NewsItem.js`, `src/components/screens/Overviews.js`, `src/helpers/parser/listItemParser.js`, `src/screens/BookmarkScreen.js`, `src/screens/DetailScreen.js`)
