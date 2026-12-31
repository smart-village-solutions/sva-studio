# @sva/plugin-poi

`@sva/plugin-poi` ist ein Studio-Plugin für die Pflege von Points of Interest (POI) im Mainserver. Das Paket bündelt Plugin-Definition, CRUD-Anbindung, Formularvalidierung und React-Seiten für Erstell- und Bearbeitungsansichten.

## Architektur-Rolle

Das Paket ist eine fachliche Plugin-Bibliothek im Scope `scope:plugin`. Es hängt auf `@sva/plugin-sdk` für den standardisierten Plugin-Vertrag, Berechtigungen, Admin-Ressourcen und Medienbibliothekszugriffe sowie auf `@sva/studio-ui-react` für die Studio-Oberflächen auf.

Innerhalb der Architektur übernimmt `@sva/plugin-poi` die POI-spezifische Ausprägung eines Standard-Content-Plugins:

- Plugin-ID und Content-Type sind auf `poi` beziehungsweise `poi.point-of-interest` festgelegt.
- Navigation, Actions, Permissions und Admin-Resource-Bindings werden über den gemeinsamen Standard-Content-Mechanismus erzeugt.
- Die Datenanbindung erfolgt gegen den Mainserver-Endpunkt `/api/v1/mainserver/poi`.
- POI-Bilder werden im Mainserver-GraphQL-Modell über `mediaContents` gepflegt. Die Host-Medienbibliothek dient nur als Quelle für Upload und Auswahl.

## Öffentliche API

Der [Paketeinstieg](./src/index.ts) exportiert folgende Bausteine.

- `pluginPoi`, `POI_CONTENT_TYPE`, `pluginViewBindings` sowie `PoiCreatePage`, `PoiEditPage` und `PoiDetailPage`.
- `getPoi` für den Datensatz und `getPoiDetail` für das Detailergebnis einschließlich Feldabweichungen, außerdem `createPoi`, `updatePoi`, `deletePoi` und `setPoiVisibility`.
- `PoiContentItem`, `PoiFormInput`, `PoiListQuery` und `PoiListResult`. Die Validierung bleibt paketintern.

## Orte bearbeiten und verknüpfen

Die zentrale Inhaltsübersicht liefert die paginierte Liste aus der Studio-Projektion. Der Host öffnet über `poiEditor` die Neuanlage und über `poiDetail` die Bearbeitung. Der Studio-Server prüft die Berechtigung und überträgt Name, Beschreibungen, Kategorien, Adressen (`addresses`), Kontakte, Öffnungszeiten und Medien per GraphQL zum Mainserver.

Im [Ortsbereich](./src/poi.detail-location-section.tsx) lassen sich Breiten- und Längengrad direkt eingeben oder über die Karte setzen. Bei aktivierter Geokodierung kann die Redaktion einen Treffer zur Adresse übernehmen. Die Rückwärtssuche schlägt zu Koordinaten eine Adresse vor. Vor dem Speichern die Zuordnung prüfen, besonders nach manuellen Änderungen.

Der [Medienadapter](./src/poi.content-media-adapter.ts) überführt die geordneten Verwendungen mit dauerhafter URL und Begleitangaben in `mediaContents`. Die Studio-Referenz ordnet die Nutzung dem Asset zu. Das Entfernen aus dem Ort löscht die Datei nicht.

Der [Veranstaltungseditor im Stand von PR #2644](../plugin-events/README.md#erweiterungen-für-ap-24) speichert die POI-ID und kopiert die erste Adresse samt Koordinaten. Ein Wechsel ersetzt diese Kopie. Nach dem Lösen bleiben die Felder erhalten. Spätere Änderungen am Ort werden nicht automatisch nachgeführt.

## Nutzung und Integration

Die Integration erfolgt über die Registrierung von `pluginPoi` im Plugin-Host. Das Plugin bringt dabei bereits die standardisierten Beiträge für Navigation, Actions, Permissions, IAM-Metadaten, Admin-Ressourcen und Übersetzungen mit.

Für den Betrieb sind insbesondere diese Rahmenbedingungen relevant:

- React und `@tanstack/react-router` werden als Peer Dependencies vom Host bereitgestellt.
- Die Detailaufrufe und Schreibzugriffe erwarten den Mainserver-CRUD-Endpunkt unter `/api/v1/mainserver/poi`.
- Für die Medienauswahl nutzt das Plugin Host-Media-Assets, übernimmt ausgewählte Bilder aber als `mediaContents` in den POI-Write-Pfad.
- Die Bearbeitungsseiten sind auf Admin-Routen im Muster `/admin/poi`, `/admin/poi/new` und `/admin/poi/$id` ausgelegt.
- Die Formularvalidierung erzwingt mindestens einen Namen, akzeptiert nur `https://`-Web-URLs und begrenzt `categoryName` auf 128 Zeichen.

## Projektstruktur

```text
packages/plugin-poi/
├── src/
│   ├── index.ts              # Öffentliche Exporte
│   ├── plugin.tsx            # Plugin-Definition, Actions, Permissions, Übersetzungen
│   ├── poi.pages.tsx         # Neuanlage und Bearbeitung
│   ├── poi.api.ts            # CRUD-Client für den Mainserver
│   ├── poi.validation.ts     # Formularvalidierung
│   ├── poi.types.ts          # Fachliche Datentypen für POI
│   └── poi.constants.ts      # Content-Type-Konstante
├── tests/
│   ├── plugin.test.ts        # Vertrag des Plugin-Beitrags
│   ├── poi.api.test.ts       # CRUD-Client-Verhalten
│   ├── poi.pages.test.tsx    # UI- und Media-Integrationsflüsse
│   └── poi.validation.test.ts
├── package.json
├── project.json
├── tsconfig.json
├── tsconfig.lib.json
└── vitest.config.ts
```

## Nx-Konfiguration

Die Nx-Definition steht in [`project.json`](./project.json) und beschreibt `plugin-poi` als Library mit den Tags `scope:plugin` und `type:lib`.

Konfigurierte Targets:

- `build`: kompiliert das Paket mit `tsc -p packages/plugin-poi/tsconfig.lib.json`.
- `lint`: prüft Quellcode und Tests mit ESLint.
- `test:unit`: führt die Vitest-Unit-Tests im Paketkontext aus.
- `test:coverage`: startet die Tests mit V8-Coverage.

Die lokale Testkonfiguration in [`vitest.config.ts`](./vitest.config.ts) verwendet `jsdom` und Alias-Auflösungen auf Workspace-Quellpakete, damit die Paket-Tests ohne gebaute Artefakte laufen.

## Verwandte Dokumentation

- [`package.json`](./package.json): Paketname, Exportfläche sowie Runtime- und Peer-Abhängigkeiten.
- [`project.json`](./project.json): Nx-Targets und Projekt-Metadaten.
- [`src/plugin.tsx`](./src/plugin.tsx): maßgebliche Quelle für Plugin-Vertrag, Übersetzungen und Media-Picker.
- [`src/poi.pages.tsx`](./src/poi.pages.tsx): Referenz für Admin-Routen, Formularfluss und Host-Integration.
- [`tests/`](./tests): lebende Dokumentation für Vertrags-, API- und UI-Verhalten.
