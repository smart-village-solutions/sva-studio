# Plan 045 – Einheitliche Zugriffsrechte und Datenkonsistenz für Mainserver-Inhalte

**In Prüfung** · 30. Dezember 2026 · [main e9fd0b865](https://github.com/smart-village-solutions/sva-studio/tree/e9fd0b8655a0258b0a0a969536a0a5e9e14f7dcb) · [Auslöser #2516](https://github.com/smart-village-solutions/sva-studio/issues/2516) · [Erste Fassung](./archive/045-mainserver-plugin-content-lists.md)

Redakteure sollen denselben Inhalt über Übersicht, Fachliste, Direktlink und unterstützte Suchtreffer im selben Berechtigungskontext öffnen können. Während eines langsamen Abgleichs sollen sie verfügbare Daten weiter filtern und bearbeiten können. Jede Schreibaktion erfordert ihr eigenes Recht.

[Plan 044](./archive/044-content-list-visibility-and-mainserver-refresh.md) dokumentiert die Korrekturen an Standorten, Listenbedienung und Inhaberübertragung sowie die zuständigen Issues für die noch offenen Prüfungen. Plan 045 prüft die gemeinsamen Regeln für alle Typen und die Übergänge zu diesen Funktionen. Die [Entscheidung ADR-052](../docs/adr/ADR-052-create-policy-read-scope-und-bestandsprincipal.md) trennt Autorenregel, Leserecht und bestätigte Identität für Bestandsänderungen.

**Nächster Schritt.** Nach Auslieferung der lokalen Projektkorrektur den Vergleich in Teststadt wiederholen. Je Projekt muss in beiden Listen genau eine Zeile zum selben Editor führen. Inhaber, aktive Quelle und erlaubte Aktionen mit dem Detail vergleichen. Danach den unterbrochenen Jobs-Nachlauf prüfen.

Der lokale Arbeitsstand auf Basis von `e9fd0b865` bestand 259 Servertests in 15 Dateien, 74 Tests der Routenbindungen, 67 Tests des Jobs-Plugins und den App-Typecheck. Ein Haken gilt nur für den genannten Nachweis. Verlinkte Tests dokumentieren vorhandene Prüffälle. Nur ausdrücklich bezeichnete Läufe wurden für diesen Stand ausgeführt. Die fachliche Abnahme steht aus.

## 1. Welche Listen und Routen gibt es bereits?

- [x] Die 13 [registrierten Typen und Leseaktionen](../apps/sva-studio-react/src/lib/mainserver-content-bindings.ts) nach [PR #2612](https://github.com/smart-village-solutions/sva-studio/pull/2612) mit dem früheren Entwurf abgeglichen. Die [Host-Seite](../apps/sva-studio-react/src/routing/app-route-pages.tsx) und die [Routenbindungen](../apps/sva-studio-react/src/routing/app-route-bindings.tsx) nutzen die [IAM-Projektion](../apps/sva-studio-react/src/lib/iam-content-list-projection-read.server.ts). Vier Plugins deklarieren eine eigene Darstellung derselben Daten.

Die Tabelle benennt die Ansicht im Host und verlinkt je Typ den Mainserver-Handler für Detail- und Nebenwege. Ein verbleibender Collection-GET allein belegt keinen zweiten Listenabruf durch die Oberfläche.

| Typ und Handler | Leseaktion | Listenansicht | Fachlicher Gegenfall |
| --- | --- | --- | --- |
| [`news.article`](../packages/sva-mainserver/src/server/news-route.ts) | `news.read` | Standard | Entwurf, Veröffentlichung und Push |
| [`events.event-record`](../packages/sva-mainserver/src/server/events-route.ts) | `events.read` | Standard | Entwurf und veröffentlichter Termin |
| [`poi.point-of-interest`](../packages/sva-mainserver/src/server/poi-route.ts) | `poi.read` | Standard | Ortsauswahl im Editor und Einlöseort |
| [`tours.tour`](../packages/sva-mainserver/src/server/tours-route.ts) | `tours.read` | [Fachliste](../packages/plugin-tours/src/descriptor.ts) | Stationen, Editor, Status, Löschvorprüfung und Löschung |
| [`generic-items.generic-item`](../packages/sva-mainserver/src/server/generic-items-route.ts) | `generic-items.read` | Standard | Kein Zugriff auf spezialisierte Typen über den generischen Pfad |
| [`faq.faq`](../packages/sva-mainserver/src/server/generic-items-route.ts) | `faq.read` | Standard | Typzuordnung und Sprachfilter |
| [`cockpit-cards.cockpit-card`](../packages/sva-mainserver/src/server/generic-items-route.ts) | `cockpit-cards.read` | Standard | Fachrecht trotz gemeinsamem Datenmodell |
| [`construction-sites.construction-site`](../packages/sva-mainserver/src/server/construction-sites-route.ts) | `construction-sites.read` | [Fachliste](../packages/plugin-construction-sites/src/plugin.tsx) | Kategorie und zeitliche Überschneidung |
| [`jobs.job`](../packages/sva-mainserver/src/server/jobs-route.ts) | `jobs.read` | [Fachliste](../packages/plugin-jobs/src/plugin.tsx) | Titelsuche, Anstellungsart, Sichtbarkeit und Laufzeit |
| [`projects.project`](../packages/sva-mainserver/src/server/projects-route.ts) | `projects.read` | Standard | Fachtyp vor der Autorisierung bestimmen |
| [`vouchers.voucher`](../packages/sva-mainserver/src/server/vouchers-route.ts) | `vouchers.read` | Standard | Einlöseort und Laufzeit |
| [`surveys.survey`](../packages/sva-mainserver/src/server/surveys-route.ts) | `surveys.read` | Standard | Moderation, Ergebnisse und Export getrennt prüfen |
| [`static-pages.page`](../packages/sva-mainserver/src/server/static-pages-route.ts) | `static-pages.read` | [Fachliste](../packages/plugin-static-pages/src/descriptor.ts) | Inhaber je Variante, Gruppierung, Direktlink und Familienoperationen |

- [ ] Je Typ die tatsächlich erreichbaren Einstiege mit Aufrufer, Datenquelle und positivem sowie negativem Test belegen. Nicht unterstützte Einstiege begründen. Vor Abschluss erneut gegen die Registrierung prüfen.

eten Quellfehlern bleibt zu prüfen.

**Entscheidung nach der Bestandsaufnahme.** Für jeden Fall Soll, beobachtetes Ergebnis, reproduzierbaren Beleg und zuständigen Pfad festhalten. Bei fehlender Evidenz zuerst den Nachweis ergänzen. Bei unklarer Fachregel den zuständigen IAM-, Plugin- oder Mainserver-Vertrag klären. Nur bestätigte Abweichungen werden Implementierungsaufgaben im zuständigen Issue mit Akzeptanzkriterium und Regressionstest. Vor systemübergreifenden Vertragsänderungen das passende OpenSpec aktualisieren und zur Freigabe vorlegen.

## 2. Berechtigungen vergleichen

- [x] **Lokal ausgeführt** am oben genannten Commit. Alle 27 Tests der [Projektionssuite](../apps/sva-studio-react/src/lib/iam-content-list-projection-read-title-order.server.test.ts) bestanden. Der parametrisierte Fall vergleicht für jeden der 13 Typen im Modus `automatic` den Aufruf mit und ohne Typfilter. Beide Aufrufe begrenzen `visibleTypes` auf genau einen Typ.

| Testdaten innerhalb derselben Instanz | Erwartete IDs |
| --- | --- |
| `own` | A (eigener Inhalt) |
| `organization` bei aktiver Organisation | A und B (Inhalt der aktiven Organisation) |
| `all` | A, B sowie C (anderes Mitglied persönlich), D (andere Organisation) und E (ungeklärter Inhaber) |

- [x] **Gemischte Übersicht lokal.** Nachrichten mit `own`, Veranstaltungen mit `organization` und gesperrte FAQ gemeinsam geprüft. Auf zwei Seiten entsprechen die drei sichtbaren Paare aus Typ und ID den beiden Typfiltern. Der Test umfasst identische IDs unter verschiedenen Typen und Instanzen sowie doppelte Quellen. Die [Testdatenbank](../apps/sva-studio-react/src/lib/iam-content-list-projection.test-database.ts) wertet die SQL-Bedingungen jetzt je Typ aus. Zuvor übertrug sie das Organisationsrecht auf Nachrichten.
- [x] **Ohne aktive Organisation.** Der [Autorisierungstest](../apps/sva-studio-react/src/lib/iam-content-list-projection-authorization.server.test.ts) unterscheidet den Datensatzumfang `organization` von der Bindung des Rechts an eine konkrete Organisation. Ein ungebundenes Recht umfasst weiterhin den bestätigten eigenen Inhalt. Ein ausschließlich an A gebundenes Recht greift ohne aktiven Kontext nicht.
- [ ] **Bestandsaktionen.** Unter `org_only` persönliche Neuanlage ablehnen und berechtigten Zugriff auf persönliche Bestandsinhalte erhalten. Nach Rechteentzug zwischen Anzeige und Ausführung oder veralteter Zugangsversion darf kein Schreibzugriff erfolgen. Vor dem Schreiben aktuellen Inhaber und gebundenen Zugang prüfen.
- [ ] Fehlendes Fachrecht, deaktiviertes Modul, Mandantenwechsel und Organisationswechsel prüfen. Weder Zeilen noch Zähler, Suchfacetten oder Direktlinks dürfen gesperrte Daten verraten. Historie, Inhaberwechsel, Veröffentlichung, Bearbeitung und Löschung jeweils gesondert serverseitig prüfen.
- [ ] **Offene Vertragsfrage zu Einzelrechten.** Die [Sichtbarkeitsregel](../apps/sva-studio-react/src/lib/iam-content-list-visibility.ts) schließt Grants mit `resourceId` aus. Zuerst ermitteln, ob solche Grants oder weitere Objektbedingungen bei diesen Fachaktionen wirksam vergeben werden. Mit genau einem freigegebenen und einem gesperrten Objekt Liste, Zählung, Suche und Detail vergleichen. Die erwartete Semantik vor einer Änderung mit IAM klären.

## 3. Quellen und Inhaber prüfen

- [x] Vorhandene Teilnachweise zugeordnet. Die [Quellenauswahl](../packages/sva-mainserver/src/server/mutation-principal-resource-access.ts) berücksichtigt erlaubte Treffer und priorisiert Fehler, wenn keine Quelle erfolgreich ist. Die [Suchtests](../apps/sva-studio-react/src/lib/search-mainserver.server.test.ts) unterscheiden Ablehnung und ungeklärten Zugriff. Die [Routentests der App](../apps/sva-studio-react/src/routing/app-route-bindings.test.tsx) prüfen unter anderem, dass eine ausdrücklich gewählte, verweigerte Jobs-Quelle nicht durch die Projektion ersetzt wird.

- [x] Den Umfang von [PR #2634](https://github.com/smart-village-solutions/sva-studio/pull/2634) mit dem [Transfervertrag](../docs/reference/content-ownership-transfer.md) abgeglichen. Der Abgleich übernimmt bestätigte externe Providerwechsel bei unterstützten Inhalten. Ein unbekannter Provider begründet keine lokalen Inhaberrechte. Statische Seiten, Einlöseorte und Gutscheine sind vom automatischen Nachzug ausgenommen.
- [ ] Den [offenen Dev-Nachweis](../openspec/changes/reconcile-external-content-ownership/tasks.md) erbringen. Nach einem externen Wechsel erneut abgleichen und mit dem bisherigen und dem neuen Konto prüfen, wer den Inhalt lesen und bearbeiten darf. Einen externen Inhaber ohne lokale Bindung separat prüfen.
- [ ] Je Typ die tatsächlich gelieferten persönlichen und organisatorischen Mengen mit der Projektion vergleichen. Dieselbe ID aus beiden Quellen einmal zählen. Bei fehlender, widersprüchlicher oder veralteter Bindung keinen Inhaber aus Autorenregel, URL oder Listenzeile ableiten.
- [ ] Einen erlaubten Treffer, 403, 404 und technischen Ausfall je Quelle einzeln und kombiniert prüfen. Explizit gewählte Quellen getrennt testen. Teilbestände und vorläufige Zähler kennzeichnen. Fehler der Zugangswahl von einer fachlichen Ablehnung unterscheiden.
- [ ] Während einer laufenden Anfrage die Organisation von A nach B und zurück wechseln. Die alte Antwort erst nach dem Wechsel freigeben. Zeilen, Zähler und Schreibrechte müssen zum aktuellen Kontext gehören. Mit Kontowechsel und erneuerten Zugangsdaten wiederholen.

## 4. Liste, Suche und Detail abgleichen

- [x] Rückweg aus dem Editor für statische Seiten in [PR #2641](https://github.com/smart-village-solutions/sva-studio/pull/2641) geprüft. Die [Editortests](../packages/plugin-static-pages/tests/editor.test.tsx) prüfen Listenherkunft, Suchparameter und Fokus. Der [AppShell-Test](../apps/sva-studio-react/src/components/AppShell.test.tsx) prüft den Breadcrumb. Die lokale Chromium-Prüfung mit synthetischen Daten deckte zehn Kombinationen aus Einstieg und Rückweg ab. Die Prüfung der Zugriffsrechte je Variante bleibt offen.

- [ ] Pro Typ dieselben Kandidaten mit identischer Instanz, Konto, Organisation und Rechten vergleichen. Den [Suchvertrag](../openspec/changes/enable-mainserver-search-plugin/specs/mainserver-search/spec.md) berücksichtigen. Indexumfang, Entwurfsstatus und Fachfilter getrennt von der Leseentscheidung ausweisen.
- [ ] Mit mindestens zwei Seiten Treffer vor und nach Filterwechsel prüfen. Autorisierung, Deduplizierung und Fachfilter müssen vor Zählung und Seitenschnitt greifen. Fehlende Projektionszeilen und explizit verweigerte Quellen separat über Direktlinks prüfen.

## 5. Abgleich und bestätigte Änderungen absichern

### Was bereits funktioniert

- [x] Die Projektionssuite aus Abschnitt 2 liefert bei offenem Mainserver-Abruf in `automatic` und `compatibility` autorisierte Stellenanzeigen aus dem gespeicherten Stand. Beim Suchwort „Planung“ zählt ein reiner Arbeitgebertreffer nicht. Nach Anstellungsart, Sichtbarkeit und Laufzeit bleiben zwei Treffer, auf Seite zwei bei Seitengröße eins genau der zweite. Bei fehlenden Listendaten bleibt die Gesamtzahl vorläufig.
- [x] Die lokal ausgeführten [Jobs-Servicetests](../packages/sva-mainserver/src/server/service-internals/service-jobs.test.ts) akzeptieren die geprüften Darstellungen desselben Veröffentlichungstags. Ein abweichender Tag führt weiterhin zu `job_readback_mismatch`.
- [x] Bestehende Tests für [aufgeschobenen Nachlauf und Wiederholung mit derselben Vorgangs-ID](../apps/sva-studio-react/src/lib/mainserver-projection-refresh.server.test.ts), [verspätete Seiten nach Inhaberwechsel](../apps/sva-studio-react/src/lib/iam-content-list-projection-mutation-targeted.server.test.ts) und [Neustart eines abgebrochenen Abgleichs](../apps/sva-studio-react/src/lib/iam-content-list-projection-reconciliation-paging.server.test.ts) identifiziert. Der vollständige Ablauf vom Editor bis zur Liste bleibt zu belegen.

### Welche Abläufe noch zu belegen sind

- [x] **Speichern und Rücklesen auf Dev.** B02 hat genau einmal abgesendet. Der Editor bestätigte die Speicherung und meldete den laufenden Listenabgleich. Der ausgeblendete Eintrag erschien einmal in der Liste. Nach Öffnen und Neuladen stimmten Titel, persönlicher Inhaber und Sichtbarkeit. Der Browserlauf belegt keinen internen Zähler der Provider-Schreibvorgänge.
- [ ] **Unterbrechung und Wiederanlauf.** Nach bestätigtem Schreiben den Nachlauf gezielt unterbrechen und mit derselben Vorgangs-ID und Identität fortsetzen. Genau einen Provider-Schreibvorgang und schließlich eine aktuelle Zeile nachweisen. [Wiederherstellung im Handler](../packages/sva-mainserver/src/server/jobs-route.test.ts) und [Projektionsnachlauf](../apps/sva-studio-react/src/lib/iam-content-list-projection-mutation-generic-item.server.test.ts) sind separat getestet.
- [x] **Verzögerte Antwort lokal.** Bei offenem Abruf nach 27 simulierten Sekunden die erste Seite mit geänderter Sortierung aus dem gespeicherten Stand gelesen. Beide Betriebsarten liefern den erwarteten Treffer ohne weiteren Quellenabruf. Auf Dev separat geprüft, dass die Rückkehr aus dem Editor Suchbegriff, Treffer und Linkfokus erhält.
- [ ] **Durchgängige Bedienprüfung.** Suche, Filter, Sortierung, Seitenwechsel und Editoröffnung während desselben künstlich verzögerten Abrufs prüfen. [Jobs-UI-Tests](../packages/plugin-jobs/tests/pages.test.tsx)
- [ ] **Erstabgleich.** Ladezustand vor der ersten Seite prüfen, dann eine Seite liefern und die nächste scheitern lassen. Erlaubte Zeilen bleiben nutzbar, Fehler und Wiederholung sind sichtbar. Eine Einzeländerung oder ein Altbestand ohne Fachfelder darf keine endgültige Vollständigkeit oder falsche Nulltreffer melden.
- [ ] **Konkurrierende Änderungen.** Eine Seite des Vollabgleichs zurückhalten, eine Zeile ändern und eine zweite löschen. Nach Freigabe der alten Seite und erneutem Laden bleiben die Änderung und die Löschung erhalten.
- [ ] **Feldgleichheit.** Arbeitgeber, Anstellungsart, Veröffentlichung, Ablauf und Sichtbarkeit zwischen Seitenabruf, Einzelabruf und gespeicherter Änderung vergleichen. Am Tageswechsel in `Europe/Berlin` denselben Stichtag für Anzeige und Filter prüfen.

## 6. Verbleibende Zugriffswege bewerten

- [x] **Lokal ausgeführt** am oben genannten Commit. 205 Tests in sechs Dateien einschließlich des Jobs-Service aus Abschnitt 5 bestanden. Sieben frühere Collection-GETs liefern HTTP 405 gemäß den Routentests für [generische Inhalte, FAQ und Cockpit-Karten](../packages/sva-mainserver/src/server/generic-items-route.test.ts), [Touren](../packages/sva-mainserver/src/server/tours-route.test.ts), [Baustellen](../packages/sva-mainserver/src/server/construction-sites-route.test.ts), [Stellenanzeigen](../packages/sva-mainserver/src/server/jobs-route.test.ts) und [Projekte](../packages/sva-mainserver/src/server/projects-route.test.ts).
- [x] **Verbraucher im Repository.** [Touren](../packages/plugin-tours/src/tour-station-places.tsx) laden Orte zur Stationsauswahl. [Statische Seiten](../packages/plugin-static-pages/src/create-actions.ts) suchen die vorhandene Variante nach Name und Version. [Gutscheine](../packages/plugin-vouchers/src/vouchers.api.ts) laden Einlöseorte über die Unterroute `locations`. Bei Nachrichten, Veranstaltungen, Umfragen und Gutscheinen fand sich kein regulärer Plugin-Listenaufruf des jeweiligen Collection-GET. Der [SDK-Client](../packages/plugin-sdk/src/mainserver-client.ts) unterstützt allgemeine Listenaufrufe.
- [ ] Vor Entfernung eines GETs dynamische und externe Verbraucher sowie den jeweiligen API-Vertrag abgleichen. Auswahlfelder und Familienzugriffe erhalten. Erlaubte Methoden im selben Dispatcher positiv absichern.
- [x] Die [Registrierungstests](../apps/sva-studio-react/src/lib/mainserver-content-registry.server.test.ts) prüfen den installierten Katalog und weisen fehlende oder abweichende Leseaktionen und fehlende Host-Bindungen zurück.
- [x] Die [Tests der Routenbindungen](../apps/sva-studio-react/src/routing/app-route-bindings.test.tsx) prüfen für Stellenanzeigen, FAQ und Baustellen die Übergabe der gefilterten Daten ohne zusätzlichen Aufruf von `requestMainserverJson`. Die Tests verwenden simulierte Ansichten. Direkte Abrufe im Code eines künftigen Plugins müssen beim Review gegen den [Plugin-Vertrag](../docs/development/plugin-development.md) geprüft werden.
- [ ] Vor Entfernung von `shadow`, `compatibility` oder Schema-Fallbacks tatsächliche Nutzung, Bindungsbereitschaft und Wiederanlauf je Umgebung und Distribution prüfen. Für nötige Übergänge Endbedingung und Entfernung festhalten.
- [ ] Gemeinsame Auswirkungen auf Core, Medien, Kategorien, Abfall, SSF, Tenant-IAM und Root einordnen. Eigenständige Befunde dem jeweiligen Fachvertrag zuordnen. Bei bestätigten Änderungen Plugin-Anleitung, IAM-Referenz und betroffene Architekturabschnitte angleichen.

## 7. Abnahme und Abschluss

### Teststadt Dev am 30. Dezember 2026 vor der lokalen Korrektur

Sieben isolierte Playwright-Sitzungen, sichtbare Oberfläche, ausgeliefertes Einstiegsskript `index-A5rcOBV5.js`. Die genaue Commit-Zuordnung des Dev-Builds ist offen. Die konfigurierte Mainserver-Schnittstelle zeigte auf die Teststadt-Sandbox. Einziger neu angelegter Inhalt war die ausgeblendete Stellenanzeige `QA261230-045-Jobs-B02` (1000).

| Profil | Gesamtzeilen | Stellenanzeigen | Neuer Entwurf |
| --- | ---: | ---: | --- |
| B01 Systemadministrator | 216 | 17 | sichtbar |
| B02 eigene | 30 | 3 | sichtbar, persönlich |
| B03 Organisation A | 47 | 3 | nicht in der Liste, Direktlink verweigert |
| B04 reguläres all | 216 | 17 | sichtbar |
| B05 nach Rückkehr zu A | 46 | 3 | nicht in der Liste |
| B06 gemischte Rechte | 216 | 17 | sichtbar |
| B07 ohne Inhaltsrechte | kein Einstieg | kein Einstieg | Direktlink verweigert |

Die IDs der Gesamtübersicht über alle Seiten stimmten je Profil B01 bis B06 bei allen 13 Typen mit den jeweiligen Listen überein, einschließlich derselben Dubletten. Bei B05 wechselten die Organisationsstellen von A nach B und zurück. Die persönliche Anzeige blieb erhalten. B02 konnte außerdem die eigenen Testeinträge für Nachrichten und Veranstaltungen öffnen. B03 öffnete die Nachricht der Organisation A.

**Offener Dev-Befund bei Projekten.** B01, B04 und B06 sahen jeweils 20 Zeilen für zehn verschiedene Editorziele. Bei einem Paar unterschieden sich die Inhaberbezeichnungen. Die [lokale Korrektur](../apps/sva-studio-react/src/lib/iam-content-list-projection-model.server.ts) führt die autorisierte Mainserver-Zeile und ihren lokalen Kern anhand der gebundenen Projekt-ID vor der Seiteneinteilung zusammen. Der Regressionstest reproduzierte drei statt zwei Treffer und prüft beide Eingangsreihenfolgen. Die tatsächliche Datenherkunft auf Dev wurde nicht per Datenbank geprüft.

### Offene Abnahme

- [ ] Technisch je registriertem Typ erlaubte und verweigerte Zugriffe in den bestehenden Registrierungs-, Sichtbarkeits-, Such- und Routentests nachweisen. Ergebnisse der zuständigen CI-Prüfungen mit dem exakten geprüften Commit festhalten.
- [ ] Nach der Projektkorrektur den unten beschriebenen Vergleich wiederholen. Für die vollständige [Browserabnahme](../docs/development/inhalte-browserabnahme.md) bleiben insbesondere weitere Einzelaktionen, Inhaberwechsel und die Sonderfälle B08 und B09 offen.
- [ ] Bei Nachrichten die [Konfliktfälle beim Inhaberwechsel](../docs/development/inhalte-browserabnahme.md#konflikte-beim-inhaberwechsel) mit den Mainserver-Issues #446 und #447 abgleichen. Ursache, Ergebnis je Datensatz und erneute Prüfung getrennt festhalten.
- [ ] Nach gesondert freigegebenem [Rollout](../docs/guides/studio-rollout-process.md) in Bad Belzig vereinbarte Stellenanzeigen mit Redaktion und Administration prüfen. Erste bedienbare Liste, Filterung, Öffnen, freigegebene Speicherung und Sichtbarkeit der Änderung zeitlich dokumentieren. Keine personenbezogenen Daten in Prüfberichte aufnehmen.

Abgeschlossen ist der Plan, wenn für alle erreichbaren Einstiege die erwarteten Entscheidungen belegt, Abweichungen behoben und verbleibende Sonderwege begründet sind. Technische Prüfung, Auslieferung und fachliche Abnahme getrennt ausweisen. Ausstehende Betriebsnachweise im zuständigen Issue oder OpenSpec verlinken.
