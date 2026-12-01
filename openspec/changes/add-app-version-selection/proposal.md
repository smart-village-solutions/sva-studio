# Change: Versionswähler für den Bereich App

## Why

Die Einstellungen in `globalSettings` können je App-Version verschieden sein. Die App fragt mit ihrer Versionsnummer ab, der Mainserver liefert die passende Variante. Heute sieht ein Redakteur nur Versionsnummern, aber nicht, für welche Apps eine Variante gilt. Er kann so versehentlich eine Variante ändern, die die aktuelle App gar nicht nutzt. Philipp hat am 30.11.2026 den Vorschlag freigegeben: ein Versionswähler für den ganzen Bereich App, automatisch auf der neuesten Version, ältere Versionen schreibgeschützt mit Hinweis ([#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180): „Die Oberfläche zeigt, für welche App und gegebenenfalls welche Variante die Änderung gilt.“).

## What Changes

- **Versionswähler „App-Version“** im Seitenkopf der Modul-Übersicht und aller Modul-Detailseiten unter **Anwendungen → App → Module**. Die Auswahl gilt für den ganzen Bereich und bleibt beim Seitenwechsel innerhalb des Bereichs erhalten.
- **Gültigkeit statt Nummer:** Jede Variante von `globalSettings` wird mit dem Bereich der App-Versionen benannt, für die der Mainserver sie ausliefert („App ab 3.0.0 (neueste)“, „App 2.1.0 bis vor 3.0.0“, „Ältere Apps (ohne Version)“).
- **Standard ist die neueste Variante.** Die Auswahl wird nicht gespeichert; nach Neuladen, neuer Anmeldung oder beim Verlassen des Bereichs steht wieder die neueste.
- **Schutz vor der falschen Version:**
  - ältere Varianten öffnen schreibgeschützt mit Hinweis „Ältere Version“ und der Aktion „Diese Version bearbeiten“
  - beim Bearbeiten Hinweis „Sie bearbeiten eine ältere Version“
  - Bestätigungsdialog vor dem Speichern in einer älteren Variante
  - Speicher-Rückmeldung nennt den Gültigkeitsbereich
  - mit ungespeicherten Änderungen ist der Wechsel gesperrt
- **Abweichungen zeigen:** Ein Feld, dessen Wert in anderen Varianten abweicht, bekommt den Hinweis „In N anderen Versionen abweichend“ mit den Werten je Variante.
- **Nicht auswertbare Versionsnummern** werden gekennzeichnet, nie vorausgewählt und nicht bearbeitet.

## Nicht-Ziele

- Keine Änderung an App oder Mainserver, keine neue Versionslogik: Der Studio-Wähler bildet die bestehende Mainserver-Regel nur ab.
- Kein Anlegen, Kopieren oder Löschen von Varianten im Wähler; das bleibt auf der Seite „App-Konfiguration“ (`-variants.tsx`, Recht `integration.manage`).
- Die Seite „App-Konfiguration“ (Datei- und Versionswahl für alle JSON-Dateien) bleibt unverändert.
- Keine Aktion „In andere Versionen übernehmen“.
- Andere JSON-Dateien als `globalSettings` (z. B. Startseite) sind nicht Teil dieses Change; sie folgen, sobald ein Modul sie bearbeitet.

## Abhängigkeit

Wird zusammen mit der ersten Modulseite geliefert (`add-app-weather-configuration` oder `add-app-places-configuration`). Die Figma-Frames beider Seiten zeigen den Wähler bereits im Seitenkopf.

## Impact

- Affected specs: neue Capability `app-version-selection`
- Affected code: `apps/sva-studio-react` (Bereichszustand, Seitenkopf, Formularrahmen der Modulseiten, Dialog, i18n), `packages/sva-mainserver` (reine Funktion für Versionsbereiche, keine Vertragsänderung am Mainserver)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Versionen“ (V1–V6)
- Referenzen: Mainserver `app/graphql/types/query_type.rb` (`find_static_content`), App `src/index.js` (Abfrage mit `appJson.expo.version`)
