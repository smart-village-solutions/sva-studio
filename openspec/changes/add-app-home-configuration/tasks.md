[Tracking in GitHub Issue #2187](https://github.com/smart-village-solutions/sva-studio/issues/2187)

# 1c. Startseite

**Einstieg.** Fortsetzung des [Umsetzungsplans](../add-app-navigation-configuration/tasks.md). Übernimm die Bestandsauflösung aus 0 und die gemeinsamen Rechte-, Versions- und Speicherpfade aus 1a. 1b ist keine Voraussetzung. Die App wertet Standardaufbau und eigene Liste bereits aus. Der Editor in Studio fehlt.

**Ziel.** Einen Standardblock ausblenden, anschließend den Aufbau bewusst übernehmen und zwei unterschiedlich gefilterte Veranstaltungslisten anlegen. Verlinkte Inhalte bleiben beim jeweiligen Beitrag. Keine zweite Navigation und keine eigene Speicherlogik.

## 0. Vorbereitung

- [ ] 0.1 Den [Standardaufbau mit zehn Einträgen](design.md#abbildung-des-standardaufbaus) als synthetischen Testfall im bestehenden Projekt nachbilden. Für fehlende, leere und `null`-Liste, eigene Liste, Tableiste und Drawer vergleichen. Vorschauversionen 4.2.0, 4.3.0 und 5.0.0 abdecken.
- [ ] 0.2 Einstieg in #2187 mit dem gemeinsamen Navigationsvertrag abgleichen. Für die Bedienung gilt das Fachkonzept vor der früheren Figma-Seite „App · Startseite“.
- [ ] 0.3 Den Startseitenbeitrag (Planungskennung `app-home`) mit eigenen Lese- und Schreibrechten, Aktivierung je Mandant und Rollenverwaltung registrieren.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Feldregister Startseite“.
- [ ] 1.2 Projektion: Standardaufbau bei fehlendem, `null` oder leerem `homeScreenConfig`; `sections.show*: null` als aus; `homeScreenConfig[].show: null` als an.
- [ ] 1.3 Abschnitte und Zusatzfelder verlustfrei abgleichen. Neue Einträge und Wiederholungen nach Typ, Quelle und Version prüfen.
- [ ] 1.4 Tests in `app-configuration-reconciliation.test.ts`:
  - Standardaufbau bearbeiten und unveränderte Form der fehlenden, leeren oder `null`-Liste prüfen. Die ausdrückliche Umstellung ab 4.3.0 mit `showEvents: null`, Drawer-Abschnitten, Abbruch, unklarer Quelle und verweigertem Direktaufruf ohne Bestätigung testen.
  - Umsortieren erhält `publicJsonFile`, `categoriesNews`, `skipLastDivider`, unbekannte Schlüssel und Einträge
  - Anzahl ändert nur `queryVariables.limit`; 0 → `invalid`
  - Zwei Veranstaltungsblöcke mit geerbten Werten ändern. Lokale Überschrift und Button einzeln setzen und zurücksetzen. Gemeinsame Texte nur bei ausdrücklicher Änderung des Standards schreiben. Vor 4.3.0 nur `sections` bearbeiten.
  - Variante bis vor 4.3.0: `homeSections` → `rejected` (`belowMinAppVersion`); `homeShow*` speicherbar
  - `publicJsonFile` einer zweiten Quelle im selben Mandanten wechseln. Die wirksame ID der neuen Quelle ist sichtbar. Gespeichert wird nur der Verweis im gewählten Abschnitt. Die Inhalte der beiden Dateien ändern sich nicht.
  - `queryVariables.limit` und den Ladeumfang des weiterführenden Ziels unterscheiden. Je Listenart die tatsächlich übergebenen Variablen am Ziel prüfen. Ungeprüfte Filterübernahme kennzeichnen.
  - Rechte: nur `application-workspace.settings.*` → `rejected`; Plugin inaktiv → abgewiesen

## 2. Server und Route

- [ ] 2.1 Startseiten-Felder in `app-configuration-sync.server.ts` nach dem Vertrag autorisieren.
- [ ] 2.2 Reiter „Startseite“ mit eigenem Leserecht unter „Seiten & Navigation“ integrieren.
- [ ] 2.3 Einstieg, Breadcrumbs und direkte Zugriffe bei deaktiviertem Geschwisterplugin testen.

## 3. Oberfläche

- [ ] 3.1 Dreispaltigen Editor und JSON-Modus nach Fachkonzept Abschnitt 8 mit Studio-Komponenten umsetzen.
- [ ] 3.2 Abschnitte, Reihenfolge, „Abschnitt anzeigen“, Anzahl, Überschrift und Button nach `design.md`, Entscheidungen 2–7; Hilfetexte „Ohne Angabe gilt: …“.
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests: Hinweis ab 4.3.0 und unveränderte `sections.show*` beim Ausblenden eines Abschnitts in einer gemischten Variante, mit und ohne `homeScreenConfig`, Variante vor 4.3.0, Schreibschutz ohne Schreibrecht.
- [ ] 3.5 Übernahme des Standards, Wirkungsvergleich, Abbruch, Bestätigung beim letzten Abschnitt, Wiederholungen und Widget-Grenzen prüfen. Beim Wechsel der Hauptnavigation in 1d bleiben Quellen erhalten.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade kennzeichnen; Wirkung von `homeScreenConfig` auf `sections.show*`.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Startseite, Registereinträge.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Startseite.

## 5. Nachweise

- [ ] 5.1 [Abschluss je Abschnitt](../add-app-navigation-configuration/tasks.md#abschluss-je-abschnitt) einschließlich `pnpm exec openspec validate add-app-home-configuration --strict` durchführen.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Auf Dev den oben beschriebenen Ablauf durchführen. Vor und nach Übernahme die wirksame Reihenfolge und Sichtbarkeit, die Quellen sowie `globalSettings` per ID vergleichen. Beide Veranstaltungslisten und ihre weiterführenden Ziele in der Test-App prüfen. Ältere Apps vor 4.3.0 müssen den Standard behalten.
