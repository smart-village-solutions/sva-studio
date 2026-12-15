# ADR-073: Modulrechte im gemeinsamen App-Konfigurationsabgleich

- Status: Proposed
- Datum: 2026-12-08
- Bezug: [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180), OpenSpec `add-app-configuration-module-contract`
- Verwandt: [ADR-049](./ADR-049-kanonischer-permission-katalog-und-additiver-reconcile.md), [ADR-072](./ADR-072-host-injizierte-lese-actions-fuer-mainserver-inhaltstypen.md)

## Kontext

Die App-Konfiguration liegt in wenigen öffentlichen JSON-Dateien des Mainservers, vor allem `globalSettings`. In derselben Datei stehen Einstellungen vieler App-Module (Wetter, Orte, Nachrichten, Events …). Redakteure sollen einzelne Module pflegen dürfen, ohne alle App-Einstellungen zu sehen oder zu ändern.

Der gemeinsame Abgleich in `@sva/sva-mainserver` kennt heute ein festes Feldobjekt, das immer alle Felder enthält, und der Server prüft pauschal `application-workspace.settings.read` / `.update`. Rechte je Modul sind damit nicht abbildbar.

## Entscheidung

1. Jedes Modul bekommt ein eigenes Studio-Plugin mit den Actions `<plugin>.appConfiguration.read` und `<plugin>.appConfiguration.update`. Sie werden über die bestehende Rollenverwaltung vergeben und sind von Inhaltsrechten (`<plugin>.read` usw.) getrennt.
2. Ein Feldregister im Host ordnet jedes bearbeitbare Feld genau einem Plugin, Dokumenttyp und Pfad zu. Container werden nicht pauschal einem Plugin zugeordnet.
3. Der Host bestimmt je Request die erlaubten Felder (Plugin aktiv, Action vorhanden) und filtert Projektion, Konfliktantwort und Ergebnis darauf. Ein nicht erlaubtes Feld im Request lehnt den ganzen Request ab.
4. Variantenliste und Lesen nach ID der Modulseiten sind an den Namen des Dokumenttyps gebunden. Bearbeitet eine Seite mehrere Dokumente, bestimmt der Host die Variante jedes Folgedokuments selbst. Die Seite „App-Konfiguration“ zeigt mit `application-workspace.settings.read` weiter alle JSON-Dateien des Mandanten.
5. Anlegen und Löschen ganzer Varianten bleibt bei `integration.manage`. Das Studio legt fehlende Dateien nicht an.

## Folgen

- Vertrag und Schemas werden aus dem Register erzeugt statt fest geschrieben. Jedes neue Modul ergänzt nur Registereinträge und sein Plugin.
- Die bisherigen Felder ziehen in ihre Modul-Plugins um: `alternativeLocation` zur Seite Allgemein, `tileTitleLines` zur Seite Design.
- Der Abgleich nach ADR-049 ergänzt den Berechtigungskatalog und die verwalteten Grants. Vor dem Umzug eines Felds werden betroffene Bestandsrollen je Mandant ermittelt und die gewünschten Lese- und Schreibrechte einzeln bestätigt, in der bestehenden Rollenverwaltung zugewiesen und geprüft. Bis zur Klärung bleibt das Feld beim bisherigen Plugin. Aus `application-workspace.settings.*` werden keine neuen Modulrechte abgeleitet. Nach dem Umzug gelten die Rechte des Zielplugins.
- Tests müssen je Plugin die Fälle „nur dieses Recht“, „fremdes Modulrecht“ und „Plugin inaktiv“ abdecken.
- Die Seitenleiste zeigt „Module“ mit dem Leserecht irgendeines Moduls.

## Verworfene Alternativen

- **Ein Recht für alle App-Einstellungen.** Einfach, aber Kommunen können die Pflege einzelner Module nicht gezielt freigeben.
- **Rechte je Datei statt je Feld.** Die meisten Module teilen sich `globalSettings`; Rechte je Datei würden wieder alles freigeben.
- **Filtern nur in der Oberfläche.** Direkte API-Aufrufe könnten fremde Felder lesen oder schreiben.
