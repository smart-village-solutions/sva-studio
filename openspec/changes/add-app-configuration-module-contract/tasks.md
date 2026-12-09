## 1. Vertrag und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Feldregister mit `field`, `document`, `path`, `kind`, `plugin`, `readAction`, `updateAction`, `minAppVersion` anlegen; `alternativeLocation` und `tileTitleLines` zunächst als Einträge von `application-workspace` (Umzug mit Allgemein bzw. Design, Entscheidung 1); Werte einer Auswahl mit eigener `minAppVersion`.
- [ ] 1.2 Lese-, Save- und Choices-Schema aus dem Register erzeugen: alle Felder optional, unbekannte Namen abgelehnt; Feldzustände `missing` / `null` / `unsupported` / `value`, für Geheimnisse `set` ohne Wert; Leseschema ohne Grenzen; Änderungen als `{ set }` oder `{ remove: true }`, nie `null`; Registereinträge für Unterschlüssel von Listeneinträgen (Korrektur Review, Carsten, 08.12.2026).
- [ ] 1.3 Ergebnistyp um `rejected` (`reason`) und `invalid` (`errors`) erweitern.
- [ ] 1.4 Abgleich: Prüfung des zusammengeführten Ergebnisses nach den Konfliktentscheidungen (→ `invalid`); Listenvergleich tief und reihenfolgesensitiv; Listenkonflikt nur `mainserver`; `origin` eindeutig und mit gleicher Kennung; Ausnahme je Eintrag nur bei eindeutiger Kennung im geladenen Stand und im Rohtext; Feldgruppen mit `groupChoiceMismatch`; Verstöße gegen das Save-Schema → `invalid` (Korrektur Review, Carsten, 08.12.2026).
- [ ] 1.5 Tests: je Feldzustand; Grenze nur bei Änderung; unveränderter Wert außerhalb der Grenzen sperrt nicht; `invalid` nach Konfliktentscheidung; Liste ohne Unterschied schreibt nicht; fremdes Einfügen + `studio` → `rejected`; doppelter oder falscher `origin` → `rejected`; Ausnahme je Eintrag mit doppelter Kennung → Listenregel; geänderter Wert außerhalb der Grenzen → `invalid`; `null` als Änderung abgelehnt; geteilte `choices` in einer Feldgruppe → `rejected`.
- [ ] 1.6 Gemeinsame Projektionstypen erweitern: `unavailableField` in `src/app-configuration.ts` Z. 3–6 kennt heute nur `missing` und `unsupported`; Zustand `null` ergänzen, damit `booleanField`, `numberField`, `stringField` und neue Feldarten (z. B. Events `readonlyListField`) ihn projizieren können. Tests: `null` im Rohtext → Zustand `null`, nicht `missing` (Korrektur Review, Carsten, 08.12.2026).
- [ ] 1.7 Abgeleitete Lesefelder (z. B. News `newsHomeOverride`): nicht im Register, als einfacher Wert in der Projektion, nur mit Leserecht eines Felds desselben Plugins; im Save- und Choices-Schema unbekannt. Tests: Feld in `changes` → abgelehnt; ohne Leserecht nicht in der Antwort (Korrektur Review, Carsten, 08.12.2026).
- [ ] 1.8 `origin` prüfen: ungültig (außerhalb der Liste, doppelt, andere Kennung) → `rejected` (`invalidOrigin`); Eindeutigkeit nur für `origin` ≠ `null`, mehrere neue Einträge mit `origin: null` erlaubt. Tests dazu (Korrektur Review, Carsten, 08.12.2026).
- [ ] 1.9 Mehrere Dokumente (Entscheidung 11): Variante je Folgedokument serverseitig bestimmen, sonst `rejected` (`documentRangeMismatch`); Konfliktprüfung aller Dokumente vor dem ersten Write; feste Reihenfolge; `expectedRevision` und Readback je Write; Ergebnis je Dokument; Leitdokument fehlt → Hinweis für die ganze Seite. Tests je Fall.
- [ ] 1.9a Leitdokument ohne lesbares Feld (Entscheidung 11): nur Versionsbereiche ohne IDs und Inhalt, wenn der Nutzer ein Feld der Seite lesen darf; Client sendet den `rangeKey`, Server bestimmt alle IDs, doppelte Nummern mit eigenem Schlüssel; abgeleitete Werte aus dem Leitdokument ohne Rohinhalt. Tests: Rolle nur mit Navigationsrechten erhält Bereiche und Navigationsart, aber keine ID; Request mit `globalSettings`-ID → `rejected` (`foreignDocument`); Rolle ohne Feld der Seite → keine Bereiche.
- [ ] 1.10 Objekt-Schalter (Entscheidung 12): Lesen `false` / `null` / fehlend / Objekt / `true` / `unsupported`; Einschalten schreibt Objekt oder `{}`; `true` plus Unterfeld → Objekt; Ausschalten schreibt `false`, mit Schlüsseln außerhalb des Registers → `invalid` (`switchOffUnknownContent`); Aus und Unterfelder zugleich → `invalid` (`switchOffWithValues`); Unterfelder bei aus → `invalid` (`requiresEnabled`), kein `modify` am Objekt; Gruppenkonflikt bei fremder Änderung am Objekt. Tests je Fall.

## 2. Autorisierung (`apps/sva-studio-react`)

- [ ] 2.1 `run()` in `app-configuration-sync.server.ts` auf Rechte je Feld umstellen: erlaubte Felder aus Register, Plugin-Aktivierung und Actions; Projektion, Konflikt und Ergebnis filtern; fremde Felder → `rejected`.
- [ ] 2.2 Variantenliste und Lesen nach ID der Modulseiten an den Dokumentnamen binden; ID einer fremden Datei → `rejected`. Die Seite „App-Konfiguration“ listet mit `integration.manage` weiter alle JSON-Dateien; Test dazu.
- [ ] 2.3 Änderungen an Feldern unterhalb `minAppVersion` der gewählten Variante → `rejected`; ebenso Änderungen eines Unterschlüssels mit eigener `minAppVersion` innerhalb eines Listenfelds.
- [ ] 2.3a Wert einer Auswahl vor seiner `minAppVersion` → `rejected`; nicht angebotener Wert → `invalid`; Bestandswert bleibt. Tests.
- [ ] 2.4 Tests je Plugin: Rolle nur mit Modul-Leserecht (Antwort nur Modulfelder), mit Schreibrecht, mit fremdem Modulrecht, nur mit `application-workspace.settings.*`, Plugin inaktiv, gemischter Request, fremde Datei-ID, Direktaufruf ohne Seite.

## 3. Navigation

- [ ] 3.1 `buildAppConfigurationItems` und Route `/app-configuration/modules`: sichtbar mit dem Leserecht irgendeines aktiven Moduls (`anyOf`); `appModules.requiredAnyPermissions` aus dem Register; `UiRouteDefinition` um `requiredAnyPermissions` erweitern.
- [ ] 3.2 Übersicht: nur erlaubte Kacheln; Versionswähler nur mit Leserecht für ein Feld von `globalSettings`.
- [ ] 3.3 Tests: Rolle nur mit einem Modul-Leserecht sieht „Module“ und nur dessen Kachel; ohne Modulrecht kein Eintrag.

## 4. Oberfläche (gemeinsame Bausteine)

- [ ] 4.1 Feldzeile: Zustand „Wirkt erst ab App {{Version}}.“ schreibgeschützt, bei teilweise wirksamer Variante bearbeitbar mit demselben Hinweis und ohne falschen Hilfetext zum App-Standard; `unsupported` schreibgeschützt mit Hinweis.
- [ ] 4.2 Ergebnis `rejected` als Fehlermeldung, `invalid` als Feldfehler mit Reitermarkierung; Listenkonflikt nur mit „Stand im Mainserver übernehmen“.
- [ ] 4.3 Fehlende oder nicht lesbare Datei: Hinweis ohne Felder, Speicherleiste „Keine Änderungen“.
- [ ] 4.3a Folgedokumente: Hinweise „Gilt für alle App-Versionen.“ und bei fehlender passender Variante; Teilerfolg je Dokument; „Ausgang ungeklärt“.
- [ ] 4.3b Objekt-Schalter: Unterfelder bei „aus“ ausgeblendet; gesperrter Schalter mit Hinweis bei unbekannten Angaben; Dialog nennt verlorene bekannte Unterwerte.
- [ ] 4.4 Texte unter `interfaces.appConfiguration.common.*` in DE und EN; Komponententests für 4.1–4.3.

## 5. Dokumentation

- [ ] 5.1 ADR `docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md` übernehmen (liegt diesem Change bei) und um die Regel „Leitdokument ohne lesbares Feld“ ergänzen.
- [ ] 5.2 arc42: `05-building-block-view.md` (Feldregister, Dokumenttypen) und `08-cross-cutting-concepts.md` (Rechte je Feld, Feldzustände, Listenfelder, Leitdokument ohne lesbares Feld) ergänzen.
- [ ] 5.3 `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement` grün.
