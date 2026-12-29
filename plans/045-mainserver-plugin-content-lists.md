# Plan 045 – Einheitliche Zugriffsrechte und Datenkonsistenz für Mainserver-Inhalte

**Bestandsaufnahme seit dem 29. Dezember 2026** · Abgleich am 30. Dezember mit [b9e42ce90](https://github.com/smart-village-solutions/sva-studio/tree/b9e42ce9097bfad202e202b876dc7b57ed2a1224) · [Auslöser #2516](https://github.com/smart-village-solutions/sva-studio/issues/2516) · [Erste Fassung](./archive/045-mainserver-plugin-content-lists.md)

Redakteure sollen denselben Inhalt über Übersicht, Fachliste, Direktlink und unterstützte Suchtreffer im selben Berechtigungskontext öffnen können. Während eines langsamen Abgleichs sollen sie verfügbare Daten weiter filtern und bearbeiten können. Jede Schreibaktion erfordert ihr eigenes Recht.

[Plan 044](./044-content-list-visibility-and-mainserver-refresh.md) führt die dort beschriebenen Korrekturen am Standort, der Listenbedienung und der Inhaberübertragung weiter. Plan 045 prüft die gemeinsamen Regeln für alle Typen und die Übergänge zu diesen Funktionen. Die [Entscheidung ADR-052](../docs/adr/ADR-052-create-policy-read-scope-und-bestandsprincipal.md) trennt Autorenregel, Leserecht und bestätigte Identität für Bestandsänderungen.

## 1. Bestand und erreichbare Zugriffe erfassen

- [x] Die 13 Typen der [Registrierung](../apps/sva-studio-react/src/lib/mainserver-content-bindings.ts) erfassen und den Stand nach [PR #2612](https://github.com/smart-village-solutions/sva-studio/pull/2612) mit dem früheren Entwurf vergleichen.
- [ ] Für jede Tabellenzeile je Typ den tatsächlichen Aufrufer, Serverhandler, die Leseaktion, Datenquelle und vorhandene positive und negative Tests verlinken. Nicht unterstützte Einstiege begründen. Vor Abschluss erneut gegen die Registrierung prüfen.

| Typen | Zusätzlich zu Übersicht, Typfilter, Detail und unterstützter Suche prüfen |
| --- | --- |
| Nachrichten, Veranstaltungen, Orte | Entwürfe und veröffentlichte Inhalte, Ortsauswahl im Editor |
| Touren | Stationsauswahl, Editor, Status, Löschvorprüfung und Löschung |
| Generische Inhalte, FAQ, Cockpit-Karten, Projekte | Fachtyp vor der Autorisierung bestimmen und Zugriff über einen generischen Ersatzpfad ausschließen |
| Baustellen, Stellenanzeigen, Gutscheine | Fachfilter, Sichtbarkeit, Laufzeiten, Einlöseorte und direkte Fachzugriffe |
| Umfragen | Moderation, Ergebnisse und Export getrennt autorisieren |
| Statische Seiten | Gruppierte Varianten, Direktlinks, Inhaber jeder Variante und Familienoperationen |

**Belegter Stand im Code.** Die [Listenabfrage](../apps/sva-studio-react/src/lib/iam-content-list-projection-read.server.ts) verarbeitet Fachfilter vor der Seiteneinteilung. Die [Listenautorisierung](../apps/sva-studio-react/src/lib/iam-content-list-projection-authorization.server.ts) prüft konfigurierte Modulbindungen. Das [Jobs-Detail](../packages/sva-mainserver/src/server/jobs-route.ts) verwendet die [gemeinsame Quellenauswahl](../packages/sva-mainserver/src/server/mutation-principal-resource-access.ts). Das Verhalten bei konkreten Quellfehlern bleibt zu prüfen.

**Entscheidung nach der Bestandsaufnahme.** Für jeden Fall Soll, beobachtetes Ergebnis, reproduzierbaren Beleg und zuständigen Pfad festhalten. Bei fehlender Evidenz zuerst den Nachweis ergänzen. Bei unklarer Fachregel den zuständigen IAM-, Plugin- oder Mainserver-Vertrag klären. Nur bestätigte Abweichungen werden Implementierungsaufgaben im zuständigen Issue mit Akzeptanzkriterium und Regressionstest. Vor systemübergreifenden Vertragsänderungen das passende OpenSpec aktualisieren und zur Freigabe vorlegen.

## 2. Berechtigungen vergleichen

- [ ] Für denselben Typ eigene Datensätze, Inhalte der aktiven und einer fremden Organisation, persönliche Inhalte anderer Mitglieder und ungeklärte Inhaber vergleichen. Bei `own` zählt der bestätigte persönliche Inhaber. Bei `organization` kommen Inhalte der aktiven Organisation hinzu. Ohne aktive Organisation bleibt der persönliche Umfang. Bei `all` alle gelieferten Inhalte des Typs innerhalb der Instanz prüfen, auch ohne lokale Zuordnung.
- [ ] Fehlendes Fachrecht, deaktiviertes Modul, Mandantenwechsel und Organisationswechsel prüfen. Weder Zeilen noch Zähler, Suchfacetten oder Direktlinks dürfen gesperrte Daten verraten. Historie, Inhaberwechsel, Veröffentlichung, Bearbeitung und Löschung jeweils gesondert serverseitig prüfen.
- [ ] **Offene Vertragsfrage zu Einzelrechten.** Die [Sichtbarkeitsregel](../apps/sva-studio-react/src/lib/iam-content-list-visibility.ts) schließt Grants mit `resourceId` aus. Zuerst ermitteln, ob solche Grants oder weitere Objektbedingungen bei diesen Fachaktionen wirksam vergeben werden. Mit genau einem freigegebenen und einem gesperrten Objekt Liste, Zählung, Suche und Detail vergleichen. Die erwartete Semantik vor einer Änderung mit IAM klären.

## 3. Quellen und Inhaber prüfen

- [x] Den Umfang von [PR #2634](https://github.com/smart-village-solutions/sva-studio/pull/2634) mit dem [Transfervertrag](../docs/reference/content-ownership-transfer.md) abgeglichen. Der Abgleich übernimmt bestätigte externe Providerwechsel bei unterstützten Inhalten. Ein unbekannter Provider begründet keine lokalen Inhaberrechte. Statische Seiten, Einlöseorte und Gutscheine sind vom automatischen Nachzug ausgenommen.
- [ ] Den [offenen Dev-Nachweis](../openspec/changes/reconcile-external-content-ownership/tasks.md) erbringen. Nach einem externen Wechsel erneut abgleichen und mit dem bisherigen und dem neuen Konto prüfen, wer den Inhalt lesen und bearbeiten darf. Einen externen Inhaber ohne lokale Bindung separat prüfen.

- [ ] Je Typ die tatsächlich gelieferten persönlichen und organisatorischen Mengen mit der Projektion vergleichen. Dieselbe ID aus beiden Quellen einmal zählen. Bei fehlender, widersprüchlicher oder veralteter Bindung keinen Inhaber aus Autorenregel, URL oder Listenzeile ableiten.
- [ ] Einen erlaubten Treffer, 403, 404 und technischen Ausfall je Quelle einzeln und kombiniert prüfen. Explizit gewählte Quellen getrennt testen. Teilbestände und vorläufige Zähler kennzeichnen. Fehler der Zugangswahl von einer fachlichen Ablehnung unterscheiden.
- [ ] Bei Kontowechsel, Organisationswechsel und erneuerten Zugangsdaten prüfen, dass alte Projektionen und laufende Wiederaufnahmen keine fremden Daten oder Schreibrechte übernehmen.

## 4. Liste, Suche und Detail abgleichen

- [x] Rückweg aus dem Editor für statische Seiten in [PR #2641](https://github.com/smart-village-solutions/sva-studio/pull/2641) geprüft. Die [Editortests](../packages/plugin-static-pages/tests/editor.test.tsx) prüfen Listenherkunft, Suchparameter und Fokus. Der [AppShell-Test](../apps/sva-studio-react/src/components/AppShell.test.tsx) prüft den Breadcrumb. Die lokale Chromium-Prüfung mit synthetischen Daten deckte zehn Kombinationen aus Einstieg und Rückweg ab. Die Prüfung der Zugriffsrechte je Variante bleibt offen.

- [ ] Pro Typ dieselben Kandidaten mit identischer Instanz, Konto, Organisation und Rechten vergleichen. Den [Suchvertrag](../openspec/changes/enable-mainserver-search-plugin/specs/mainserver-search/spec.md) berücksichtigen. Indexumfang, Entwurfsstatus und Fachfilter getrennt von der Leseentscheidung ausweisen.
- [ ] Mit mindestens zwei Seiten Treffer vor und nach Filterwechsel prüfen. Autorisierung, Deduplizierung und Fachfilter müssen vor Zählung und Seitenschnitt greifen. Fehlende Projektionszeilen und explizit verweigerte Quellen separat über Direktlinks prüfen.

## 5. Abgleich und bestätigte Änderungen absichern

- [ ] Bei Stellenanzeigen Arbeitgeber, Anstellungsart, Veröffentlichung, Ablauf und Sichtbarkeit zwischen Seitenabruf, Einzelabruf und gespeicherter Änderung vergleichen. Suche, Sortierung, URL-Filter und Seitennavigation während eines verzögerten Abrufs bedienen.
- [ ] Ersten unvollständigen Bestand und Aktualisierung eines vollständigen Bestands getrennt prüfen. Eine einzelne bestätigte Änderung darf den ersten Bestand nicht vollständig markieren. Eine ältere Abgleichseite darf neuere Änderungen oder Löschungen nicht zurücksetzen.
- [ ] Nach erfolgreichem Mainserver-Schreiben den Projektionsnachlauf gezielt unterbrechen und wiederaufnehmen. Genau einen fachlichen Schreibvorgang, sichtbare Bestätigung und spätere Übereinstimmung prüfen. Die [bestehenden Mutationstests](../apps/sva-studio-react/src/lib/iam-content-list-projection-mutation-generic-item.server.test.ts) als Ausgangspunkt verwenden.

## 6. Verbleibende Zugriffswege bewerten

- [x] Der [Tourenhandler](../packages/sva-mainserver/src/server/tours-route.ts) akzeptiert auf der Collection nur POST. Der [Regressionstest](../packages/sva-mainserver/src/server/tours-route.test.ts) erwartet für den früheren GET-Zugriff HTTP 405.

- [ ] Für direkte Collections und Nebenrouten Verbraucher einschließlich Auswahlfeldern belegen. Ersetzte Methoden im Dispatcher negativ testen. Vor Entfernung von `shadow`, `compatibility` oder Schema-Fallbacks tatsächliche Nutzung, Bindungsbereitschaft und Wiederanlauf je Umgebung und Distribution prüfen. Für nötige Übergänge Endbedingung und Entfernung festhalten.
- [ ] Gemeinsame Auswirkungen auf Core, Medien, Kategorien, Abfall, SSF, Tenant-IAM und Root einordnen. Eigenständige Befunde dem jeweiligen Fachvertrag zuordnen. Bei bestätigten Änderungen Plugin-Anleitung, IAM-Referenz und betroffene Architekturabschnitte angleichen.

## 7. Abnahme und Abschluss

- [ ] Technisch je registriertem Typ erlaubte und verweigerte Zugriffe in den bestehenden Registrierungs-, Sichtbarkeits-, Such- und Routentests nachweisen. Ergebnisse der zuständigen CI-Prüfungen mit dem exakten geprüften Commit festhalten.
- [ ] In Teststadt die [Profile B01 bis B07](../docs/development/inhalte-browserabnahme.md) vorab prüfen und in isolierten Sitzungen einsetzen. B01 als Systemadministrator und B04 mit regulären `all`-Fachrechten getrennt auswerten. B02 prüft eigene Inhalte, B03 die Organisation, B05 den Wechsel, B06 gemischte Rechte und B07 den Zugriff ohne Inhaltsrechte. B08 und B09 dienen nur als Testobjekte.
- [ ] Bei Nachrichten die [Konfliktfälle beim Inhaberwechsel](../docs/development/inhalte-browserabnahme.md#konflikte-beim-inhaberwechsel) mit den Mainserver-Issues #446 und #447 abgleichen. Ursache, Ergebnis je Datensatz und erneute Prüfung getrennt festhalten.
- [ ] Nach gesondert freigegebenem [Rollout](../docs/guides/studio-rollout-process.md) in Bad Belzig vereinbarte Stellenanzeigen mit Redaktion und Administration prüfen. Erste bedienbare Liste, Filterung, Öffnen, freigegebene Speicherung und Sichtbarkeit der Änderung zeitlich dokumentieren. Keine personenbezogenen Daten in Prüfberichte aufnehmen.

Abgeschlossen ist der Plan, wenn für alle erreichbaren Einstiege die erwarteten Entscheidungen belegt, Abweichungen behoben und verbleibende Sonderwege begründet sind. Technische Prüfung, Auslieferung und fachliche Abnahme getrennt ausweisen. Ausstehende Betriebsnachweise im zuständigen Issue oder OpenSpec verlinken.
