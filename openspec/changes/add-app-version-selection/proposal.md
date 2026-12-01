# Change: Versionswähler für versionsabhängige App-Bereiche

## Why

Die Einstellungen in `globalSettings` können je App-Version verschieden sein. Die App fragt mit ihrer Versionsnummer ab, der Mainserver liefert die passende Variante. Heute sieht ein Redakteur nur Versionsnummern, aber nicht, für welche Apps eine Variante gilt. Er kann so versehentlich eine Variante ändern, die die aktuelle App gar nicht nutzt. Philipp hat am 30.11.2026 den Vorschlag freigegeben: ein Versionswähler für den ganzen Bereich App, automatisch auf der neuesten Version, ältere Versionen schreibgeschützt mit Hinweis ([#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180): „Die Oberfläche zeigt, für welche App und gegebenenfalls welche Variante die Änderung gilt.“).

Im Review (#2423, Daniel, 01.12.2026) wurde der Einsatz eingegrenzt: Moduleinstellungen gelten für die ganze App und haben keinen Versionswähler, sie schreiben in alle Varianten (`add-app-weather-configuration`, Entscheidung 4). Den Wähler brauchen nur Bereiche, deren Aufbau sich mit der App-Version ändert, zuerst Startseite (#2187) und Navigation (#2183).

## What Changes

- **Versionswähler „App-Version“** als wiederverwendbarer Baustein im Seitenkopf von Seiten, die je App-Version unterschiedlich sein müssen (zuerst Startseite und Navigation). Nicht auf den Modulseiten.
- **Versionsregel wie im Mainserver:** Eine reine Funktion berechnet die Bereiche genau nach `Gem::Version`, einschließlich Vorabversionen wie `2.1.0-beta`. Die Modulseiten nutzen sie, um nicht lesbare Versionsnummern zu erkennen.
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
- Kein Anlegen, Kopieren oder Löschen von Varianten im Wähler; das bleibt auf der Seite „App-Konfiguration“ (`-variants.tsx`, Recht `integration.manage`).
- Die Seite „App-Konfiguration“ (Datei- und Versionswahl für alle JSON-Dateien) bleibt unverändert.
- Keine Aktion „In andere Versionen übernehmen“.
- Kein Versionswähler auf den Modulseiten unter App › Module.

## Abhängigkeit

Die Funktion `resolveAppVersionRanges` wird mit der ersten Modulseite geliefert (Fehlererkennung beim Schreiben in alle Varianten). Wähler und Rahmen für ältere Varianten werden mit der ersten versionsabhängigen Seite geliefert (Startseite oder Navigation).

## Impact

- Affected specs: neue Capability `app-version-selection`
- Affected code: `apps/sva-studio-react` (Auswahlzustand je Seite, Seitenkopf, Formularrahmen, Dialog, i18n), `packages/sva-mainserver` (reine Funktion für Versionsbereiche, keine Vertragsänderung am Mainserver)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Versionen“ (V1–V6; die Frames zeigen eine Modulseite nur als Beispiel für den Aufbau)
- Referenzen: Mainserver `app/graphql/types/query_type.rb` (`find_static_content`), App `src/index.js` (Abfrage mit `appJson.expo.version`)
