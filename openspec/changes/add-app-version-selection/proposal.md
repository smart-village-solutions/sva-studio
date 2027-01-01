# Change: Versionswähler für die Modulseiten und weitere App-Bereiche

## Why

Die Einstellungen in `globalSettings` können je App-Version verschieden sein. Die App fragt mit ihrer Versionsnummer ab, der Mainserver liefert die passende Variante. Heute sieht ein Redakteur nur Versionsnummern, aber nicht, für welche Apps eine Variante gilt. Er kann so versehentlich eine Variante ändern, die die aktuelle App gar nicht nutzt. Philipp hat am 30.11.2026 den Vorschlag freigegeben: ein Versionswähler für den ganzen Bereich App, automatisch auf der neuesten Version, ältere Versionen schreibgeschützt mit Hinweis ([#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180): „Die Oberfläche zeigt, für welche App und gegebenenfalls welche Variante die Änderung gilt.“).

Im Review (#2423, 01.12.2026) wurde vorgeschlagen, den Wähler auf den Modulseiten wegzulassen. Philipp hat im Call am 03.12.2026 entschieden, dass er auf jeder Modulseite bleibt. Startseite (#2187) und Navigation (#2183) nutzen denselben Baustein.

## What Changes

- **Versionswähler „App-Version“** im Seitenkopf der Modul-Übersicht und aller Modul-Detailseiten unter **Anwendungen → App → Module**; die Auswahl bleibt im Bereich je Konfigurationsdatei erhalten. In „Seiten & Navigation“ gilt für alle drei Reiter eine gemeinsame Vorschauversion. Vorgabe ist die bestätigte aktuelle App-Version des Mandanten, sonst eine ausdrückliche Auswahl. Die folgenden Vorgaben zur neuesten Dateivariante beziehen sich auf die Modulseiten.
- **Hinweis zur gewählten Version:** grün „Aktuelle Version“ bei der neuesten, gelb „Ältere Version“ bei älteren Varianten, mit den Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Hinweiskasten.
- **Versionsregel wie im Mainserver:** Eine reine Funktion berechnet die Bereiche genau nach `Gem::Version`, einschließlich Vorabversionen wie `2.1.0-beta`. 
- **Gültigkeit statt Nummer:** Jede Variante von `globalSettings` wird mit dem Bereich der App-Versionen benannt, für die der Mainserver sie ausliefert („App ab 3.0.0 (neueste)“, „App 2.1.0 bis vor 3.0.0“, „Ältere Apps (ohne Version)“).
- **Standard ist die neueste Variante.** Die Auswahl wird nicht gespeichert; nach Neuladen, neuer Anmeldung oder beim Verlassen des Bereichs steht wieder die neueste.
- **Schutz vor der falschen Version:**
  - ältere Varianten öffnen schreibgeschützt mit Hinweis „Ältere Version“ und der Aktion „Diese Version bearbeiten“
  - beim Bearbeiten Hinweis „Sie bearbeiten eine ältere Version“
  - Bestätigungsdialog vor dem Speichern in einer älteren Variante
  - Speicher-Rückmeldung nennt den Gültigkeitsbereich
  - mit ungespeicherten Änderungen ist der Wechsel gesperrt, über den Wähler und über „Zur neuesten Version wechseln“
- **Abweichungen zeigen:** Ein Feld, dessen Wert in anderen Varianten abweicht, bekommt den Hinweis „In N anderen Versionen abweichend“ mit den Werten je Variante.
- **Nicht lesbare Versionsnummern** (z. B. `v3`) führen zu einem Fehlerzustand der ganzen Auswahl, weil der Mainserver dann keiner App Einstellungen ausliefert. Speichern ist gesperrt, bis die Nummer korrigiert ist.

## Nicht-Ziele

- Keine Änderung an App oder Mainserver, keine neue Versionslogik: Der Studio-Wähler bildet die bestehende Mainserver-Regel nur ab.
- Kein Anlegen, Kopieren oder Löschen im Versionswähler. Für bestehende Variantenaktionen auf „App-Konfiguration“ und die gesonderten Seitenaktionen in 1d gilt das Variantenrecht.
- Die Seite „App-Konfiguration“ (Datei- und Versionswahl für alle JSON-Dateien) bleibt unverändert.
- Keine Aktion „In andere Versionen übernehmen“.

## Abhängigkeit

Wird zusammen mit der ersten Modulseite geliefert (`add-app-weather-configuration` oder `add-app-places-configuration`).

## Impact

- Affected specs: neue Capability `app-version-selection`
- Affected code: `apps/sva-studio-react` (Bereichszustand, Seitenkopf, Formularrahmen der Modulseiten, Hinweise, Dialog, i18n), `packages/sva-mainserver` (reine Funktion für Versionsbereiche, keine Vertragsänderung am Mainserver)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Versionen“ (V1–V6); Hinweis mit Aktionen als lokaler Vorschlag `SVA Studio/Alert mit Aktionen (Vorschlag)` auf derselben Seite
- Referenzen: Mainserver `app/graphql/types/query_type.rb` (`find_static_content`), App `src/index.js` (Abfrage mit `appJson.expo.version`)
