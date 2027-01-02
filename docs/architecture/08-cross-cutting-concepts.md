# 08 Querschnittliche Konzepte

## Plugin-Auth-Composition

Der Auth-Runtime-Snapshot transportiert einen optionalen, typisierten Account-Create-Beitrag statt einer statischen Abhängigkeit auf `@sva/plugin-ssf`. Die Buildprofile bestimmen an der App-Composition-Root, ob der Beitrag und SSF-OIDC-Anforderungen vorhanden sind. Die Plugin-Fachlogik darf weder den Host-Account persistieren noch dessen Keycloak-Fehler- und Kompensationsvertrag ersetzen; sie liefert ausschließlich tenantgebundene Claims innerhalb der bestehenden Create-Operation. Das SSF-Profil scheitert beim Bootstrap, wenn sein Plugin im Katalog fehlt. Die allgemeine Installationsauswahl bleibt eine separate Plattformaufgabe.

## Zweck

Dieser Abschnitt sammelt übergreifende Konzepte, die mehrere Bausteine
gleichzeitig beeinflussen.

## Kartenabfragen für Inhalte

Die Karte verwendet denselben Zugriffskontext und dieselben Filter wie die Inhaltsliste. Die Serverantwort wird mit `no-store` ausgeliefert. Im Studio unterscheiden die Abfrageschlüssel zusätzlich Ausschnitt und Detailseite. Ein Kontextwechsel verwirft den Kartenstand. Bei einer Zugriffsverweigerung werden auch Summen und Gruppen ausgeblendet. An den Kartendienst gehen keine Inhaltsdaten.

## Zwischenspeicher für Tabellen

Migrierte Tabellen verwenden TanStack Query im Arbeitsspeicher des Browsers. Die Abfragekennung enthält den bestätigten Zugriffskontext, die Ressource und ihre Abfrageparameter. Nach 30 Sekunden Inaktivität werden Ergebnisse verworfen. Konto-, Organisations- und Berechtigungswechsel verwerfen die Abfragen des vorherigen Kontexts. Autorisierungsfehler verwerfen das betroffene Ergebnis. Der Zwischenspeicher wird weder im initialen HTML noch in Web Storage abgelegt und ersetzt keine serverseitige Berechtigungsprüfung.

Nach einer bestätigten Löschung verwirft der Tabellen-Cache die betroffenen aktiven und inaktiven Ergebnisse und bricht ältere Abrufe ab. Abfragen zur gelöschten Ressource werden aus dem aktuellen Zugriffskontext entfernt oder neu geladen. Der Cache berücksichtigt bei Änderungen an Mainserver-Inhalten auch die generische Inhaltsliste, die Inhaltshistorie und die Suche. Schnittstellen, Medien und Abfalltabellen invalidieren jeweils ihren eigenen Bereich. Eine Tourenzusammenführung invalidiert Abfalltabellen ebenfalls, da dabei die Quelltouren entfallen.

## Gemeinsamer Abgleich der App-Konfiguration

Bestätigte Zielentscheidung vom 15. November 2026 zu [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180). Der Gesamtabgleich ist noch nicht vollständig implementiert; der vorhandene Waste-Writer erfüllt diesen Zielvertrag noch nicht vollständig.

Im vorhandenen Static-Content-Writer sind automatische Transportwiederholungen für die Mutation deaktiviert: Ein Transportfehler schließt einen bereits erfolgten Write nicht aus. Fehler ab Beginn der Mutation einschließlich fehlender Antwort-ID tragen den bestehenden terminalen Job-Fehlergrund (`cause.retry.kind`), damit auch der aufrufende Waste-Job den Write nicht automatisch wiederholt. Der vorausgehende Lookup bleibt davon ausgenommen und behält seine Retry-Regel. Ein unabhängiger Readback und die Ergebnis-Reconciliation sind noch nicht implementiert.

Unter **Anwendungen → App → App-Konfiguration** befindet sich der gemeinsame, hostgeführte JSON-Abgleich. Der Host prüft Modulzugang, Session und die bestehenden Rechte `application-workspace.settings.read` und `application-workspace.settings.update`. Die Dateiliste und ausgewählte Feldwerte werden im geöffneten Arbeitsbereich kontextgebunden bis zu 24 Stunden vorgehalten. Beim Speichern liest der zentrale Mainserver-Service die Variante frisch nach ID, vergleicht die beiden freigegebenen Felder und zeigt bei abweichender Revision den aktuellen Stand. Inhaltsupdates verwenden die frische Revision und übermitteln keinen Namen oder Versionswert. Eine erneute unabhängige Leseabfrage verifiziert Name, Version und Rohinhalt. Unbekannte Konfiguration und Rohinhalt bleiben auf dem Server. Der bestehende Editor-Guard schützt Navigation, Sitzung und Organisationswechsel.

Für dokumentweite Aktionen prüft der Host zusätzlich `integration.manage`. Alle Studio-Schreiboperationen der App-Konfiguration verwenden dieselbe instanzgebundene Mutationssperre. Der gemeinsame Service liest die Vorlage beziehungsweise das Löschziel frisch nach ID und verwirft überholte Bestätigungen. Kopien übertragen den vollständigen Rohtext und werden nach der Mutation separat per ID geprüft. Die Funktion steht für Namen zur Verfügung, die der Mainserver beim Anlegen unverändert übernimmt. Löschungen werden erst nach einem separaten Abruf bestätigt, der die Abwesenheit der gewählten ID belegt. Der Mainserver bietet für Kopien keine atomare Eindeutigkeitsprüfung in der Datenbank und für Löschungen keine Revisionsvorbedingung. Direkte Mainserver-Schreiber sind von der Studio-Sperre unabhängig.

Der [OpenSpec-Change](../../openspec/changes/add-shared-app-configuration/proposal.md) führt den weiteren Umfang. Die aktive Integration nutzt die geprüften GraphQL-Operationen aus SVA-1787, SVA-1788, SVA-1789 und SVA-1792.

Die aktuelle Mainserver-Revision schützt das Inhaltsupdate zwischen Fresh Read und Write. Andere Schreibpfade ohne Revisionsprüfung können später weiterhin Änderungen überschreiben. Die App-Konfiguration nutzt ausschließlich den vorhandenen OAuth-/GraphQL-Pfad.

Der serverseitige JSON-Abgleich gehört in das bestehende Package `@sva/sva-mainserver`. Dessen Static-Content-Pfad wird erweitert; es entsteht weder ein eigener Sync-Dienst noch ein paralleler Konfigurationsbestand. Veröffentlichte App-Konfiguration bleibt im Mainserver führend.

| Verantwortlicher Baustein | Zuständigkeit                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fachplugin                | Formular, fachliche Validierung und ausdrückliche Änderungen der ihm zugeordneten JSON-Pfade; Übergabe der gelesenen Bearbeitungsgrundlage                                                           |
| Studio-Host               | Session, Plugin-Aktivierung, namespaced Action, Tenant-/Principal-Bindung, CSRF-Schutz für Browsermutationen und serverseitige Prüfung der erlaubten Pfade                                           |
| `@sva/sva-mainserver`     | Exaktes Lesen des Datensatzes und der Versionsvariante, verlustfreies Anwenden zulässiger Änderungen, Konfliktbehandlung, Schreiben, Ergebnisabgleich bei unklarem Ausgang und unabhängiger Readback |
| Mainserver                | Speicherung über die bestehende GraphQL-API; Inhaltsupdates prüfen die erwartete Revision atomar, Löschungen verwenden die gewählte ID                                            |

### Rechte je Feld und Modulseiten

Seit [ADR-073](../adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md) gilt ein Feldregister in `@sva/sva-mainserver`. Der Host leitet daraus je Feld Lese- und Änderungsrecht und die Plugin-Aktivierung ab. Antworten enthalten nur lesbare Felder, auch in Konflikt- und Ergebnisdokumenten. Eine Änderung, Konfliktentscheidung oder Baseline mit einem fremden Feld lehnt der Host vollständig ab (`rejected` mit `forbiddenField` oder `pluginInactive`). Lesen nach ID, Speichern und Variantenaktionen sind an lesbare Dokumenttypen gebunden (`foreignDocument`); Dateinamen werden wie im Mainserver ohne Groß- und Kleinschreibung verglichen.

Feldzustände sind `missing`, `null`, `unsupported` und `value`, bei Geheimnissen `set` ohne Wert. Änderungen lauten `{ set }` oder `{ remove: true }`. Die Save-Regel prüft nur geänderte Felder; Verstöße und Kombinationsregeln ergeben `invalid` mit Feldfehlern. Felder mit Mindest-App-Version sind in Varianten, die davor enden, schreibgeschützt; der Server lehnt Änderungen daran mit `belowMinAppVersion` ab. Ein Feld mit `removable: false` lässt sich nicht entfernen; `{ remove: true }` ergibt `invalid` mit `invalidValue` (Beispiele: Unwetterwarnungen und beide Orte-Schalter). `null` ist ein eigener Zustand: Wo die App `null` anders behandelt als einen fehlenden Wert (Orte), zeigt die Modulseite ihn mit eigenem Hinweis. Einen fehlenden Wert kennzeichnet keine Plakette: Das Feld zeigt das App-Verhalten, der Hilfetext nennt es („Ohne Angabe gilt: …“), Konflikt und Versionsvergleich sagen „ohne Angabe“ (#2554).

Geheimnisse (erstes Beispiel: Zugangsschlüssel der Wassertemperatur) erscheinen nie in Antwort, Konfliktanzeige, Fehlermeldung oder Log. Vor dem Speichern einer geänderten Messdienst-Adresse oder eines geänderten Schlüssels führt der Service einen Prüfabruf über `fetchPublicHttps` aus (GET, ohne Weiterleitungen, 5 Sekunden, Erfolg nur bei Status 200); ein Fehlschlag ergibt `rejected` mit `checkFailed` und keinen Write.

Feldgruppen (erstes Beispiel: „Veranstaltung melden“ bei Events) werden in einem Konflikt gemeinsam entschieden; der Server weitet den Konflikt auf alle geänderten Felder der Gruppe aus und lehnt unterschiedliche Entscheidungen innerhalb der Gruppe mit `groupChoiceMismatch` ab. Abgeleitete Lesefelder (z. B. `eventsHomeSectionHidden`) stehen nicht im Register; die Modulregel berechnet sie aus dem Rohtext; der Host liefert sie nur mit Leserecht auf ein Feld desselben Plugins. Die Feldart `htmlText` speichert Text als `<p>` je Zeile mit maskierten Zeichen; anderes HTML im Bestand ändert der Server nur mit ausdrücklichem `replaceHtml`, und die Seite zeigt es nie als HTML an. Kombinationsregeln eines Moduls laufen als dieselbe Funktion im Server und in der Seite, damit die Seite keine Speicheraktion anbietet, die der Server immer ablehnt. Fügt eine Modulregel Felder hinzu (etwa „Kein Button“), gilt für sie der Vertrag wie für geänderte Felder: Ist ein solcher Wert `unsupported`, schreibt der Server nichts und antwortet `unsupported`. Adressen (`httpsUrl`) werden nur gespeichert, wenn der URL-Parser den Host so liest, wie er eingegeben wurde.

Listen mit fester Struktur (erstes Beispiel: die Kacheln der Gutschein-Startseite in `voucherHome`, Feldart `serviceTiles`) sind ein Feld, dessen Einträge ihren Index im geladenen Stand (`origin`) tragen. Eine Änderung nennt je `origin` nur die geänderten Schlüssel; der Server schreibt sie an diesem Index und lässt alles andere wertgleich. Sind Anzahl, Reihenfolge und Kennung je Eintrag seit dem Laden gleich und die Kennungen eindeutig, gilt der Abgleich je Schlüssel: Konflikte nur am selben Schlüssel, Entscheidungen über `feld[index].schlüssel`. Sonst gilt die Listenregel: Hat sich die Liste geändert, ist das ein Konflikt der ganzen Liste, den nur „Stand im Mainserver übernehmen“ löst; `studio` lehnt der Server mit `listConflict` ab, einen unbekannten oder doppelten `origin` mit `invalidOrigin`, eine Änderung an einem nur sichtbaren Eintrag mit einem modulspezifischen Grund (`tileNotEditable`). Ein Dokumenttyp, dessen Feld die Wurzel ist, verlangt eine Liste als Wurzel; ein Objekt oder `null` gilt als nicht lesbare Datei.

Listen mit freier Struktur (erstes Beispiel: die Nachrichtenbereiche in `sections.categoriesNews`, Feldart `newsSections`) ändert ein Request als Ganzes: `{ set: Einträge }` mit `origin` je Eintrag (neu: `null`) oder `{ remove: true }`. Einträge lassen sich hinzufügen, entfernen und umsortieren; der Server baut jeden aus seinem gespeicherten Text und ändert nur die bearbeiteten Schlüssel, unbekannte bleiben erhalten. Ein Fingerabdruck je Eintrag macht jede fremde Änderung sichtbar; sie ist ein Konflikt der ganzen Liste. Liste und einfache Felder eines Dokuments werden zusammen abgeglichen und mit einem Write gespeichert. Ein Unterschlüssel darf eine eigene Mindest-App-Version haben (`indexCategoryIds` ab App 3.0.0); der Server lehnt seine Änderung darunter mit `belowMinAppVersion` ab.

Objekt-Schalter (erstes Beispiel: `settings.locationService` auf der Seite Allgemein, Feldart `objectSwitch`) sind Schalter, deren Pfad zugleich das Objekt ihrer Unterfelder ist. Ein Objekt oder `true` ist an, `false`, `null` und ein fehlender Schlüssel sind aus und bleiben in der Projektion getrennt. Unterfelder nennen den Schalter in `switchPath`; sie werden nur geschrieben, wenn danach ein Objekt am Pfad steht. Der Abgleich legt das Objekt nie nebenbei über `modify` an (`invalid` mit `requiresEnabled`), Ausschalten schreibt `false` und ist bei unbekannten Schlüsseln im Objekt gesperrt (`switchOffUnknownContent`), Aus und Unterfelder zugleich ergeben `switchOffWithValues`. Schalter und Unterfelder bilden eine Feldgruppe; ein Fingerabdruck des gespeicherten Objekts macht jede fremde Änderung darin zum Konflikt der Gruppe.

Listen mit freier Struktur teilen eine gemeinsame Logik (`defineEntryList`, `entryListStrategy`), die zuerst die Nachrichtenbereiche und die Intro-Folien (`appIntroSlides`, Feldart `introSlides`) nutzen. Ein Schlüssel einer solchen Liste darf für einzelne Werte eine eigene Mindest-App-Version haben (`onLeaveSlide: termsAndConditions` ab App 4.1.0).

Mehrere Dokumente auf einer Seite (erstes Beispiel: Allgemein mit `globalSettings` und `appIntroSlides`) speichert der Host über `saveAppConfigurationPage` mit der gewählten Variante des Leitdokuments und einem Save je geändertem Dokument. Der Server bestimmt die Variante jedes Folgedokuments selbst (`resolveFollowerVariant`): gleicher Versionsbereich, oder eine einzige unversionierte Variante nur von der neuesten Leitvariante aus; sonst `rejected` mit `documentRangeMismatch`. Folgedokumente (`appConfigurationFollowers`) speichert der einzelne Save nie. Der Server prüft und plant alle Dokumente vor dem ersten Write, schreibt das Leitdokument zuerst, bestätigt jeden Write per Readback und bricht beim ersten fehlgeschlagenen oder unbestätigten Write ab; das Ergebnis nennt jedes Dokument (gespeichert, Konflikt, ungültig, abgelehnt, unbestätigt oder unbearbeitet). Konflikte aller Dokumente kommen in einer Antwort; die Seite hält Revision und Entscheidungen je Dokument, bis die Seite gespeichert ist. Eine gemeinsame Transaktion gibt es nicht.

Kategorien-Lookup mit Modulrecht ([ADR-073](../adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md)): `GET /api/v1/mainserver/categories?dataType=news_item` ist auch mit `news.appConfiguration.read` bei aktivem Plugin `news` erlaubt und liefert dann nur `id` und `name`. Das Recht prüft die Route wie der Abgleich; Kategorienverwaltung und andere Datentypen bleiben bei `categories.read`.

Die Modulseiten unter **Anwendungen → App → Module** und die Seite **Allgemein** wählen die Variante je Datei über den Gültigkeitsbereich der App-Versionen. Die Auswahl gilt im Bereich `/app-configuration/modules` und `/app-configuration/general`, wird nicht gespeichert und setzt sich beim Verlassen des Bereichs oder einem Wechsel von Benutzer, Instanz oder Organisation auf die neueste Variante zurück. Ältere Varianten sind bis zur Freischaltung schreibgeschützt; Speichern darin verlangt eine Bestätigung.

Plugins nutzen ausschließlich den gemeinsamen Host-Vertrag. Sie erhalten weder einen generischen GraphQL-Executor noch Credentials und implementieren keine eigenen Retry-, Merge- oder Readback-Verfahren. Gemeinsame clientfähige Typen und Aufrufe werden über die bestehenden öffentlichen SDK-Verträge bereitgestellt; Fachvalidierungen bleiben beim zuständigen Plugin und werden auch serverseitig ausgeführt.

Bestätigte Berechtigungstrennung: App-Konfiguration erhält eigene Lese- und Änderungsrechte je zuständigem Plugin, getrennt von dessen Inhaltsredaktion. Inhaltsrechte allein gewähren keinen Zugriff auf die App-Konfiguration. Konfigurationsrechte werden über die bestehende Rollenverwaltung zugewiesen, als namespaced Actions im eigenen Plugin-Namespace modelliert und zentral serverseitig geprüft. Für das Bearbeiten einzelner Feldgruppen gelten die Konfigurationsrechte des zuständigen Plugins. Das Anlegen und Löschen ganzer Dokumentvarianten erfordert zusätzlich ein übergreifendes Konfigurationsrecht, da eine Variante wie `globalSettings` Einstellungen mehrerer Plugins enthält. Ein Plugin-Feldrecht allein erlaubt diese dokumentweiten Vorgänge nicht. Die freie Versionswahl bleibt beim entsprechend berechtigten Redakteur. Die konkreten namespaced Action-Namen, die zuständige Ownership des übergreifenden Rechts und Standard-Rollenzuweisungen bleiben im bestehenden IAM-Vertrag festzulegen.

Der Host prüft Änderungsrechte gegen serverseitig geprüfte Plugin-Verträge. Ein Browserrequest kann weder seine Pfadzuständigkeit noch einen fremden Zielendpunkt selbst festlegen. Überlappende Zuständigkeiten, insbesondere in `globalSettings`, müssen eindeutig aufgelöst sein. Ein Plugin übergibt keine aus einem unvollständigen Formular rekonstruierte Gesamtkonfiguration. Der gemeinsame Ablauf erhält unbekannte und fremde Schlüssel, die Unterschiede zwischen fehlend, `null` und `false` sowie Array-Reihenfolge und Eintragsidentitäten.

Datensatzidentität, App-Kompatibilitätsversion und Bearbeitungsrevision sind getrennte Größen. Die Fallback-Auswahl von `publicJsonFile` ist kein exakter Editor-Lesevertrag. Namen und Varianten bleiben beim Schreiben erhalten. Der gemeinsame Studio-Pfad muss die tatsächlich gelesene Identität und Variante mit dem beabsichtigten Ziel vergleichen; nicht eindeutig adressierbare oder nicht identitätserhaltend schreibbare Fälle benötigen eine gezielte Einschränkung. Fehlende atomare Konflikterkennung führt nicht pauschal zu einer Sperre sämtlicher Schreibfälle. Ein Fresh Read oder eine Studio-interne Serialisierung darf jedoch nicht als Schutz gegen externe Änderungen zwischen Lesen und Schreiben ausgegeben werden. Der Redakteur entscheidet, welche Versionsvariante er bearbeitet, neu erstellt oder löscht; eine Beschränkung auf bestehende Varianten ist ausdrücklich nicht vorgesehen. Der gemeinsame Host-Vertrag muss diese Vorgänge einschließlich unversionierter Einträge unterstützen. Die gewählte Variante wird ausdrücklich adressiert; ein App-Fallback darf weder stillschweigend zum Bearbeitungsziel noch als Beleg für die Abwesenheit einer Variante verwendet werden. Änderungen und Löschungen dürfen keine andere Variante betreffen. Das beschriebene Risiko externer Zwischenänderungen ist für den bestätigten Ablauf akzeptiert. Wie vollständige Variantenauswahl, gezieltes Lesen sowie Anlage und Löschung über die vorhandenen Mainserver-Schnittstellen umgesetzt und nachgewiesen werden, bleibt technisch zu klären; der Produktumfang wird dadurch nicht auf bestehende Varianten reduziert.

Bestätigte Neuanlage: Der Redakteur wählt eine vorhandene Variante als Vorlage und legt die Zielversion fest. Der gemeinsame Abgleich übernimmt das vollständige Dokument einschließlich unbekannter Felder und Einstellungen anderer Plugins. Zulässige eigene Feldänderungen werden auf diese Kopie angewendet; ein einzelnes Plugin-Formular darf keine unvollständige neue `globalSettings`-Variante erzeugen. Die Neuanlage verändert weder die Vorlage noch andere vorhandene Varianten. Die Ausgangsbasis ist die ausdrücklich gewählte Variante, kein stillschweigend ermittelter App-Fallback.

Bestätigte Speichersemantik: Nach der Änderungsvorschau schreibt „Speichern“ unmittelbar in den Mainserver. Es gibt keinen dauerhaft gespeicherten Studio-Entwurf, keine separate Veröffentlichungsaktion und keinen App-Modus, in dem nur Entwurfsnutzer diese Einstellungen sehen. „Entwurf“ bezeichnet hier ausschließlich ungespeicherte Formularänderungen, die bei Konflikten erhalten bleiben. Die Sichtbarkeit gespeicherter Änderungen in der App folgt deren bestehendem Lade- und Cacheverhalten. Ungespeicherte Formularänderungen, erkannte Abweichung, bestätigtes Speichern und tatsächliche App-Wirkung sind getrennte Zustände. Konkurrenz führt zu einer bewussten feldbezogenen Konfliktauflösung unter Erhalt des Entwurfs. Bei unklarem Schreibausgang wird zuerst das Ergebnis abgeglichen, bevor eine Wiederholung zulässig ist. Erfolg setzt einen unabhängigen Fresh Read des konkreten Datensatzes mit übereinstimmendem Inhalt und Identitätsmetadaten voraus. Mehrere Dokumente bilden ohne bestätigten Mainserver-Vertrag keine gemeinsame Transaktion. Audit und Fehlerdiagnostik übernehmen keine vollständigen sensiblen Konfigurationsinhalte.

Bestätigter erster Lieferabschnitt: je eine kleine Feldgruppe aus „Allgemein“ und „Design“ auf demselben `globalSettings`-Dokument. Beide Plugins verwenden denselben hostgeführten Ablauf; die Versionsauswahl, Neuanlage, Löschung und der unabhängige Readback gehören bereits zu diesem Abschnitt. Der Nachweis muss zeigen, dass die Änderung des einen Plugins die fremden Felder einschließlich der Änderungen des anderen Plugins erhält. Die konkreten Feldpfade werden gegen die vorhandenen Feldmatrizen und App-Verbraucher ausgewählt. Die übrigen Plugin-Editoren sind nicht Teil dieses ersten Abschnitts.

Vor Implementierung werden die Anforderungen und Szenarien im bestehenden OpenSpec-Vertrag `sva-mainserver-integration` und die verpflichtende Nutzung samt Plugin-Grenzen in `plugin-platform` ergänzt. Der gemeinsame Nachweis umfasst insbesondere zwei Plugins auf getrennten Pfaden desselben Dokuments, Konflikte auf demselben Feld, externe Writes, Versionsvarianten, unbekannte Felder und Arrays, fehlende Rechte, unklaren Ausgang und unabhängigen Readback. Der bestehende Waste-Abgleich wird als Verbraucher berücksichtigt und regressionssicher in denselben zuständigen Pfad überführt; ein zweiter Writer wird nicht aufgebaut.

## Mindestinhalte

- Security- und Privacy-Konzepte
- Logging/Observability-Konzept
- Fehlerbehandlung, Resilienz, i18n und Accessibility-Leitlinien

## Aktueller Stand

### Interne Rücksprungziele und öffentliche HTTPS-Abrufe

- Browser- und serverseitige Auth-Rücksprungziele werden mit dem URL-Parser normalisiert und vor der Rückgabe erneut auf Origin, führendes `//` und Auth-Pfade geprüft. Backslashes und Steuerzeichen sind unzulässig; Query und Fragment interner Ziele bleiben erhalten. Bestehende Host-/Port-Vertrauensregeln für absolute Auth-Ziele bleiben erhalten; normalisierte Pfade mit führendem `//` werden auch dort abgewiesen.
- PDF-Branding und Instanz-Erreichbarkeitsproben verwenden `fetchPublicHttps` aus `@sva/server-runtime`. Fetch und Dispatcher stammen aus derselben Undici-Version, unabhängig von der in Node eingebauten Version. Der Socket erhält ausschließlich die im selben DNS-Lookup geprüften öffentlichen IP-Adressen. Private, lokale, gemischte und leere DNS-Antworten werden abgewiesen; IP-Literale werden vor dem Abruf geprüft.
- Automatisches Folgen von Redirects ist ausgeschlossen. Zeitlimits und Antwortgrößen bleiben beim Verbraucher. Nur der bisherige explizite Same-Origin-Localhost-Fall des PDF-Abrufs darf außerhalb von Production den öffentlichen HTTPS-Pfad umgehen.
- Regressionstests sichern URL-Normalisierung, Sondernetze einschließlich IPv4-mapped IPv6 und die tatsächliche Undici-Verbindung mit einer blockierten DNS-Antwort ab.

### Accessibility und interaktive Aktionen

Für den vollständigen Medieneditor akzeptiert [ADR-069](../adr/ADR-069-filerobot-bildeditor-mit-begrenzter-accessibility-abweichung.md) ausdrücklich die bekannten Accessibility-Lücken der spezialisierten Filerobot-Werkzeug-/Canvas-Oberfläche. Die Ausnahme betrifft weder Studio-eigene Dialograhmen, Metadaten, Status und Abschlussaktionen noch den gewöhnlichen Medienauswahlpfad. Die Einschränkung wird im bestehenden Accessibility Statement und am Editoreinstieg benannt. Der Editor wird browserseitig verzögert geladen und verwendet Studio-Übersetzungen, lokale Schriftwahl und semantische Theme-Farben; Cloud- und KI-Funktionen sind deaktiviert.

- Studio-Buttons folgen WCAG 2.1 AA und dem gemeinsamen Vertrag aus `@sva/studio-ui-react`; Default- und Forest-Theme werden jeweils in Light und Dark geprüft.
- Semantische Action-Tokens halten Textkontrast bei mindestens 4,5:1 sowie Fokus- und relevante UI-Kontraste bei mindestens 3:1. Zustände verwenden explizite Farben statt untergrundabhängiger Alpha-Mischungen.
- Primary, Secondary und Tertiary bilden die fachliche Aktionshierarchie ab; Destructive kennzeichnet das Risiko zusätzlich zu Bestätigung und Autorisierung.
- Standard-, kompakte und Icon-Aktionsflächen sind mindestens 44 × 44 Pixel groß. Icon-only-Aktionen besitzen zugängliche Namen und bei Hover sowie Tastaturfokus erreichbare Tooltips.
- Loading setzt `aria-busy` und verhindert Doppelauslösung. Disabled bleibt über dedizierte Tokens lesbar. Fokus wird nicht entfernt, und Zustandswechsel respektieren `prefers-reduced-motion`.
- Unit-, Foundation-, Boundary- und Playwright-/Axe-Tests sichern Komponenten-API, Ownership, Kontrastmatrix, Zielgrößen und visuelle Darstellung dauerhaft ab.

### Lade- und Fehlerzustände

- Erwartetes Laden und fachliche Fehler sind getrennte UI-Zustände. Ein laufender Request verwendet einen höflich angekündigten `role="status"`; erst ein tatsächlich fehlgeschlagener oder unvollständig aufgelöster Vertrag verwendet die dauerhafte Fehlerdarstellung.
- Inhalts-Detailseiten rendern den Editor unmittelbar nach erfolgreicher Ressourcenprincipal-Auflösung. Es gibt keine Mindestanzeigedauer, keinen Timer und keinen visuellen Übergang, der den fachlichen Zustandswechsel zurückhält.

### Formular- und Frontend-Test-Foundations

- Neue oder grundlegend überarbeitete Formular-Flows folgen repo-weit dem Standard `react-hook-form` plus `zodResolver`.
- Neue oder grundlegend überarbeitete HTTP-nahe Frontend-Tests folgen repo-weit dem Standard `msw`.
- Modul-Mocks bleiben für rein lokale Logik ohne HTTP-Bezug zulässig, sind aber kein gleichwertiger Ersatz für HTTP-Verhalten.
- Für kritische framework-agnostische Kernlogik wird `fast-check` selektiv über dokumentierte Hotspots und Review-Entscheidungen eingesetzt.
- Legacy- und Spezialausnahmen müssen in `docs/development/studio-foundations-governance.md`, in der konkreten Formularinventur `docs/development/studio-form-migrationsinventur.md` und im PR- oder Arbeitskontext nachvollziehbar dokumentiert werden.

### Öffentliche Projektberichtsdaten

- `apps/project-report/src/data/project-status.json` ist die einzige fachlich gepflegte Quelle der öffentlichen Projektberichterstattung; eine zweite App-Kopie ist unzulässig.
- Arbeitspakete sind jeweils genau einem Meilenstein untergeordnet. Das öffentliche Schema und die Unit-Tests sichern eindeutige IDs, bekannte Status-, Warn- und Prioritätswerte sowie gültige Referenzen ab.
- Fortschrittswerte werden nicht redundant gespeichert, sondern ausschließlich über das öffentliche `statusModel` aus dem Arbeitspaketstatus abgeleitet; Meilensteinwerte entstehen als Aggregation der enthaltenen Arbeitspakete.
- Das öffentliche Modell enthält keine internen Owner- oder Zuständigkeitsdaten. Der Pages-Build bleibt read-only und technisch von Auth-, IAM- und Studio-Runtime-Verträgen getrennt.

### Kontextgebundenes Speicherfeedback

- Normale Save-Aktionen verwenden `StudioSaveButton` und `useStudioSaveFeedback` aus `@sva/studio-ui-react`; Host und Plugins besitzen keine abweichenden Timer oder Basis-Save-Buttons.
- Save-Erfolg wird höflich angekündigt, verschiebt keinen Fokus und bleibt genau zwei Sekunden sichtbar. Das Check-Icon ist dekorativ, die Aktionsfläche behält eine stabile Mindestbreite.
- Validierungsfehler bleiben feldnah und über Accessibility-Attribute verbunden. Technische Fehler verwenden `StudioPersistentFormError`, verschwinden nicht automatisch und bieten nur fachlich sichere Retry-Aktionen an.
- Während eines Retry bleibt der Fehler sichtbar oder wird eindeutig durch den laufenden Save-Zustand ersetzt. Partielle Ergebnisse dürfen nicht als vollständig gespeichert erscheinen.
- Erfolgreiche seitengebundene Creates transportieren den einmaligen Erfolg ausschließlich transient und datensatzgebunden zur Detailroute. Untergeordnete Dialoge ohne Detailroute nutzen die aktualisierte Elternliste, mehrstufige Setup-Flows ihren sichtbaren Einrichtungskontext. Toasts sind auf separat spezifizierte Aktionen ohne geeigneten sichtbaren Kontext begrenzt.
- Coverage-Gates bleiben wichtig, ersetzen aber diese Foundation-Governance nicht.

### Destruktives Feedback und Jobfeedback

- Destruktive oder hochwirksame Aktionen verwenden den gemeinsamen `StudioDestructiveActionDialog`. Ziel, Konsequenz, Berechtigung, Mutation und Fehlermapping bleiben fachlich; Pending-Sperre, Fokusführung und persistenter Dialogfehler sind gemeinsame UI-Semantik.
- Destruktives Feedback besitzt kein Undo. Ein Restore ist, sofern fachlich vorhanden, eine neue namespaced Action mit eigener Autorisierung und Darstellung.
- Waste-Adresslöschungen und Elternwechsel zeigen vorab die mandantengebundene Auswirkung. Ein Wechsel mit betroffenen E-Mail-Abos braucht eine zweite Bestätigung; Adress- und Abholortänderungen sowie das Löschen der Abos, ihrer Positionen und aller Outbox-Zeilen einschließlich `sent` laufen in einer serialisierbaren Tenant-Transaktion. Eine veraltete Vorschau oder inkonsistente Adresskette wird ohne Commit abgewiesen.
- Wenn die Ressource nach Erfolg nicht mehr sichtbar ist, transportiert der Router den Abschluss einmalig und ressourcengebunden zum nächsten stabilen Kontext. Die Zielroute übernimmt und entfernt diesen State mit `replace`.
- Plugin-Jobs verwenden den zentralen Hostdatensatz als einzige Statuswahrheit. Fachbereiche zeigen mindestens Job-ID, initialen Status und Jobdetail-Link; Monitoring zeigt Progress, Runtime, History und Terminalergebnis.
- Folgeaktionen werden ausschließlich aus Host-Capabilities abgeleitet. Für aktive Jobs ist derzeit `cancel` belegt; manueller Retry bleibt ohne expliziten Hostvertrag unsichtbar.
- Live-Regionen kündigen Status- und Phasenwechsel höflich an, nicht jede numerische Fortschrittsänderung. Fehler und Terminalzustände bleiben in ihrem Kontext persistent.
- Die vollständige Inventur und die Migrationsregeln stehen in [Kontextgebundenes Aktionsfeedback](../development/action-feedback.md).

### Medienmanagement

- Medienzugriffe bleiben mandantengetrennt und hostgeführt.
- Der Bildfokus ist normalisiertes redaktionelles Metadatum, kein Auftrag zur Pixelverarbeitung. Der bestehende Mainserver-Vertrag übergibt ihn in `MediaContent.payload.focusPoint`; Beispiele im Studio verpflichten Zielanwendungen nicht zu einem Zuschnitt.
- Die automatische Aufnahme benötigt einen expliziten POST nach bewusstem Öffnen und `media.read` plus `media.create`. Nur die aktive eigene S3-Schnittstelle ist als öffentlich auslieferbare Quelle freigegeben. Quellenidentität, begrenzte private Eingangsbytes, einmaliger Insert und der vorhandene Upload-Worker sichern den Abschluss; GET/Prefetch bleiben lesend.
- Jeder Tenant besitzt genau einen extern isolierten öffentlichen Medien-Bucket. Innerhalb dieses Buckets sind beliebige Bestandspräfixe zulässig; generierte Varianten bleiben von manueller Registrierung ausgeschlossen. Für den gemeinsamen privaten Scan-Bucket gelten dagegen exakte Instanzpräfixe unter `.quarantine/` und `.protected/`. Diese internen Keys sind unabhängig vom Scan-Schalter vom normalen Bucket-Import ausgeschlossen; private Ausgaben erlauben ausschließlich geschützte Auslieferung.
- Upload-Varianten liegen unter claim-isolierten Präfixen. Übernimmt ein neuer Verarbeitungs-Claim eine abgelaufene Session, bereinigt er das vollständige Präfix des ersetzten Claims vor dem Retry; damit benötigt dieser Recovery-Pfad weder Bucket-übergreifende Suche noch einen zusätzlichen Worker.
- Plugins erhalten ausschließlich rollenbasierte Referenzverträge, keine MinIO-/S3-Artefakte.
- Asset-Metadaten und Inhaltsmetadaten besitzen getrennte Ownership: Eine Übernahme erzeugt einen Snapshot; spätere Asset-Änderungen überschreiben redaktionell abweichende Felder nur nach expliziter feldweiser Auswahl.
- `previewUrl` ist ausschließlich transient. Fachmodelle dürfen nur eine nachweislich persistierbare HTTPS-Delivery-URL speichern; URLs mit Ablauf- oder Signaturparametern werden fail-closed abgewiesen.
- Medienaktionen werden abgestuft: Auswahl benötigt `media.read` und `media.reference.manage`, Upload zusätzlich `media.create`, Asset-Metadatenänderung `media.update`. Ohne `media.update` bleibt der Review lesbar und übernehmbar.
- Mainserver-Snapshot und Hostreferenz bilden eine kontrollierte Cross-System-Konsistenz: Neue Dateien bleiben bis zur Save-Aktion lokale Entwürfe, werden dann als unsichtbare `provisional`-Assets hochgeladen und erst nach bestätigtem Fach-Write gemeinsam mit dem Referenz-Replacement aktiviert.
- Content-Save-Operationen sind an Instanz und Actor gebunden. Sie benötigen `media.create` und `media.reference.manage`, nicht jedoch `media.delete`; der Bibliotheksupload bleibt ein eigener unmittelbarer Flow.
- Das Mainserver-Journal bindet eine offene Galerie-Reservierung an Mandant, Actor und Fachvorgang. Der vorhandene Idempotenzspeicher hält die zugehörige Wiederanlaufgrundlage bis zur Klärung vor. Nach dem Abschluss greift wieder die reguläre Ablaufbereinigung.
- Ein eindeutiger Fachfehler erlaubt kontrolliertes Abandon. Ein unklarer Netzwerk-/Upstream-Ausgang darf keine möglicherweise bereits referenzierte Datei löschen; Commit-Retry wiederholt ausschließlich Hostschritte nach dem Fach-Write.
- Upload, Metadatenänderung, Bildbearbeitung, Delivery und Löschblockierung werden auditierbar verarbeitet.
- Listen verwenden einen an Such- und Sichtbarkeitsfilter gebundenen Cursor statt Offset und Gesamtzahl. Upload-Abschlüsse trennen externe Storage-/Bildverarbeitung von kurzen, atomaren Datenbanktransaktionen; der Statusübergang `pending -> uploaded` verhindert doppelte Verarbeitung.
- Löschungen bleiben fail-closed bei aktiven Referenzen oder unvollständigem Upload-/Processing-Zustand.
- i18n für Medienrollen und Fehlerzustände folgt denselben Dot-Notation-Regeln wie übrige Host- und Plugin-Oberflächen.

### Ad-hoc-PDF-Export im öffentlichen Abfallkalender

- Die PDF-Erzeugung für Waste folgt keinem browserseitigen Renderpfad; Dokumentmodell, Terminauflösung und PDF-Rendering bleiben vollständig serverseitig.
- Das Studio pflegt nur statische PDF-Stamminhalte wie Branding oder Kontakttexte und erzeugt selbst keine PDFs mehr.
- Die führende Persistenz für diese PDF-Stamminhalte liegt im tenantbezogenen PostgreSQL-Waste-Schema; ältere Werte aus `iam.instance_external_interfaces.public_config` dienen nur noch als Legacy-Fallback.
- Die öffentliche Web-App löst den PDF-Export ad hoc für den vollständig aufgelösten Standort, das gewählte Jahr und die gewählten Fraktionen aus.
- Persistente Waste-PDF-Artefakte, deterministische Storage-Schlüssel und wiederverwendbare Delivery-Links sind kein Teil des Zielbilds.

### Hintergrundprozesse und Workflow-Orchestrierung

- Hostseitige Hintergrundprozesse folgen einem runner-agnostischen Plattformvertrag mit zentralem Jobdatensatz im Studio-Postgres.
- Eine erste interne Worker-Implementierung wird bevorzugt mit Graphile Worker umgesetzt, bleibt aber ausdrücklich hinter der Host-Runtime verborgen.
- Graphile-Schemaänderungen laufen ausschließlich im privilegierten Promote-Migrations-One-shot. `sva_app` besitzt nur `EXECUTE` auf den eingabevalidierenden `SECURITY DEFINER`-Wrapper `sva_enqueue_job` mit festem `search_path`; direkte Graphile-Funktionen und Queue-Tabellen bleiben gesperrt. `sva_job_worker` besitzt die für Claim, Retry, Heartbeat und Abschluss nötigen Schema-Rechte sowie ausschließlich schema-lokale Policies für Graphiles RLS-aktivierte Tabellen, aber kein globales `BYPASSRLS`. Kein App- oder Worker-Start führt Migrationen aus.
- Der kanonische Jobdatensatz unterscheidet explizit zwischen `source = 'plugin' | 'host'`; Plugin-Operationen und Host-Fachjobs teilen sich dieselbe Lifecycle- und Progress-Infrastruktur.
- Job-Starts, Actor-Kontext, Mandantenbezug, Korrelation, Status, Retry-Metadaten und Fehlerabbildung müssen im Hostvertrag explizit modelliert werden; ad-hoc Hintergrundjobs ohne gemeinsamen Orchestrierungsvertrag sind nicht der Zielpfad.
- Die Runtime übernimmt den Queue-Namen aus der hostvalidierten Jobdefinition. Auch der persistente Recovery-Pfad reiht bestehende nicht terminale Lifecycle-Jobs über die aktuell registrierte Queue und Worker-Lane erneut ein. Da Graphile eine benannte Queue seriell verarbeitet, dürfen Default- und privilegierte Worker-Lanes bei konkurrierenden Jobs nicht dieselbe Queue teilen; die Waste-Tenant-Provisionierung verwendet deshalb `waste-provisioning` statt `plugin-operations`.
- Fachliche Worker erhalten einen Host-Context mit `job`, `progressReporter`, `abortSignal`, `logger`, `requestId` und `actorAccountId`; sie kennen weder Graphile-Helper noch direkte Repository-Fabriken.
- Progress ist ein erstklassiger Hostvertrag mit stabilen Feldern für Schritte, Phase, Details und Zeitstempel; Fortschritt darf mehrfach ohne terminalen Statuswechsel geschrieben werden.
- Technische Job-Lifecycle-Events bleiben zunächst hostintern und werden zusammen mit Heartbeat und Job-History zentral persistiert; UI und spätere Integrationen lesen vorerst denselben Polling-Vertrag statt eines Brokers.
- Öffentliche Plugin- und Client-Verträge dürfen keine Graphile-spezifischen Begriffe oder Tabellenkenntnis voraussetzen.
- Self-Service-DSR-Exporte sind der erste Host-Fachjob auf diesem Pfad; der fachliche Exportstatus bleibt in `iam.data_subject_export_jobs`, während `iam.studio_jobs` nur die Orchestrierung trägt.
- Temporal bleibt als spätere Eskalationsoption für komplexere Orchestrierung offen, ist aber noch kein zweiter aktiver Standard.
- Trigger.dev ist für Studio kein zulässiger Workflow-Pfad.
- Outbox, n8n-Anbindung, SSE/WebSocket und Broker-Pfade wie NATS bleiben explizite Folgearbeit hinter derselben Hostgrenze.
- Längere Geocoding-Massenläufe werden ebenfalls als generische Host-Jobs ausgeführt. Sie beachten das konfigurierte Provider-Rate-Limit, halten während externer Aufrufe keine lange Datenbanktransaktion offen und schreiben Einzelergebnisse nur über idempotente, konditionale Mutationen.

### Öffentlicher Waste-Web-Releasevertrag

- Die öffentliche Waste-Webversion ist betriebsseitig strikt vom Studio-Releasepfad getrennt: eigenes Image, eigene Zielstacks, eigener Workflow und eigene, GitHub-environment-getrennte Variablenräume.
- Produktive Konfiguration für diesen Pfad wird ausschließlich über getrennte `PUBLIC_WASTE_*`-Variablen modelliert; ein zusammengefasster JSON-Blob ist nur noch lokaler Fallback.
- Git-Tags `waste-web-vX.Y.Z` sind die kanonische Freigabe für diese Bürgeroberfläche; ein Tag baut das Image einmal und verteilt denselben Tag über getrennte Jobs auf `web-waste-calendar` und `web-waste-calendar-frankfurt-oder`. Andere Branch- oder Studio-Releases dürfen diese Stacks nicht mitverändern.
- Der Portainer-Updatepfad verändert ausschließlich `PUBLIC_WASTE_IMAGE_TAG` und belässt alle übrigen Stack-Variablen unverändert, damit Host, Datenbankpfad und PDF-Konfiguration operativ getrennt steuerbar bleiben.
- Für diesen speziellen Bürger-Frontend-Stack ist bewusst das einfache SemVer-Tag-Modell führend; Digest-Pinning des Studio-Referenzpfads wird hier nicht auf den Waste-Web-Stack übertragen.
- Bei ersatzlosen Abfuhrausfällen müssen alle öffentlichen Leser einer gemeinsam genutzten Waste-Datenbank NULL als Ausfall auswerten, bevor Studio oder Import erstmals einen solchen Wert speichern. Auch Studio- und Worker-Übergänge müssen vollständig sein. Der Rückfallstand muss nach dem ersten Ausfall dieselbe Auswertung unterstützen.
- Der Waste-Schreibpfad gleicht wartende Erinnerungen in der Transaktion des Ausfalls ab. Der Planungslock und die Dispatch-Zeilensperre serialisieren konkurrierende Verarbeitung. Eine kurze gemeinsame Sperre der Terminquellen sichert den gelesenen Stand gegen parallele Schreibvorgänge. Eine bereits zur Zustellung übernommene Erinnerung kann den Transport erreicht haben. Nach Wiederherstellung des Termins liest der reguläre Planungslauf den aktualisierten Kalender und kann weiterhin fällige, noch nicht versandte Erinnerungen erneut einplanen.

### Direkte Einbettung des öffentlichen Abfallkalenders

- Der Moduleinstieg `embed.js` rendert die bestehende UI im offenen Shadow DOM eines Host-Containers, ohne iframe, globales CSS oder Änderung der Host-URL. Regionsbindung und API-Origin gehören zur einzelnen Instanz.
- Widget-Requests verwenden die Script-Origin ohne Credentials. Die vorhandene öffentliche Runtime erlaubt CORS für bekannte Kalender-API-Endpunkte und JS-/CSS-Assets, einschließlich eingeschränkter Preflights und des PDF-Dateinamens. Erinnerungsbestätigungs- und Abmeldeseiten bleiben ausgenommen; bestehende API-Validierung und Limits bleiben erhalten.
- Im Widget werden keine Adressauswahl-Cookies auf der Host-Origin gelesen oder geschrieben. Die Standalone-App behält den bestehenden Restore-Pfad.
- Native modale Termin-Dialoge sperren den Host-Hintergrund; die Fokusrückgabe berücksichtigt Shadow DOM. Automatisierte Cross-Origin-, Tastatur- und Axe-Prüfungen ergänzen die gesonderte manuelle Screenreader-Abnahme.
- Einbindung und CSP-Voraussetzungen: [Public-Waste-API](../reference/public-waste-api.md#direkt-in-eine-externe-website-einbetten).

### Datenminimierung im öffentlichen Waste-Ortskatalog

- `/api/public-waste/locations` liefert ausschließlich aktive Adresswerte, die bereits über den öffentlichen Standortauswahlfluss erreichbar sind, sowie die zugehörigen öffentlichen Kalenderparameter.
- Das Mapping verwendet vorhandene IDs und Originalnamen. Region wird als `municipality`, Ort als `district` projiziert; eine fehlende Region bleibt `null` und wird als unvollständiges Mapping ausgewiesen.
- Der Katalog liest nur über die bestehende eingeschränkte Public-Waste-Rolle. Abonnements, Consent-, Token-, Outbox-, Credential-, Audit- und Jobdaten bleiben außerhalb des Vertrags.
- Die Sammelwerte `Alle Straßen` und `Alle Hausnummern` verwenden ausschließlich die bereits etablierte öffentliche `all`-Semantik und erzeugen keine neuen Waste-Fachdaten.
- Rate Limiting und weitere Ingress-Regeln bleiben eine getrennte betriebliche Änderung und sind nicht Bestandteil dieses fachlichen Read-Vertrags.

Die bestehende AppShell-Prüfung auf fehlende Rollen und Berechtigungen kann
mandantenspezifisch eine HTTPS-Weiterleitung auslösen. Das optionale Ziel wird
aus der Registry über `/auth/me` geladen; nur ein erfolgreich aufgelöster
Tenant-Zugriff ohne Rollen und Berechtigungen löst die Navigation aus.
Ohne Ziel oder bei einer Ziel-Origin gleich der aktuellen Origin bleibt der
Freischaltungshinweis sichtbar. Details stehen in der
[Instanzverwaltung](../reference/instance-lifecycle-navigation.md#weiterleitung-ohne-rollen-und-berechtigungen).

### Security und Privacy

- Der Keycloak-Adapter ergänzt bei Benutzerattribut-Updates ohne explizite E-Mail die frisch aus demselben Benutzerprofil gelesene E-Mail unverändert. Fehlt sie oder scheitert der Profilabruf, erfolgt kein Write. Damit erfüllen auch Mainserver-Credential-Updates die E-Mail-Pflicht des Benutzerprofils, ohne sie abzuschwächen.
- OIDC Authorization Code Flow mit PKCE
- Persönliche MCP-Bearer-Tokens werden nur für ausdrücklich aktivierte Verwaltungsrouten und Methoden angenommen. Im ersten Schritt sind dies `GET` und `POST /api/v1/iam/users`; `azp`, Issuer und Studio-Audience werden getrennt geprüft und aus Host sowie Realm aufgelöst. Ein ungültiger oder nicht zugelassener Bearer-Token fällt nie auf ein Cookie zurück.
- Der lokale MCP wählt persönliche Plattform- und Tenant-Kontexte explizit aus; PKCE-State, Nonce und Verifier sind loginversuchsgebunden. Access-/Refresh-Tokens bleiben standardmäßig pro Kontext im Prozessspeicher. Ein ausdrücklich aktivierter macOS-Keychain-Modus speichert nur Refresh-Token mit Kontext- und Subject-Bindung; Restore erfordert OIDC-Refresh und Userinfo-Readback. Logout löscht und widerruft, Shutdown erhält ausschließlich im Keychain-Modus die gespeicherte Sitzung. Der HTTP-Client nutzt ausschließlich den konfigurierten HTTPS-Studio-Ursprung, folgt keinen Redirects und fällt nie auf das Service-Credential zurück.
- Ein erfolgreich verifizierter Bearer-Request umgeht nur den Browser-CSRF-Nachweis. Er erzeugt keine Session und keinen Fresh-Reauth-Nachweis; fachliche IAM-Rechte, Account-Lifecycle, Tenant-Bindung und sensible Mutationsschutzregeln bleiben bestehen.
- Signiertes Login-State-Cookie (HMAC)
- Session-Cookies: `httpOnly`, `sameSite=lax`, `secure` in Production
- `Session.expiresAt` ist die fachlich führende Session-Gültigkeit; Cookie und Redis-TTL werden daraus abgeleitet
- Verschwindet eine Session während des Token-Refreshs vor dem Speichern durch Ablauf oder Löschung, wird der Request weiterhin als ungültige Session abgewiesen. Dieser erwartete Abbruch wird als `session_ended_during_refresh` auf INFO protokolliert; ungültige Tokens bleiben WARN, technische Refresh-Fehler ERROR und Redis-Ausfälle bleiben als Abhängigkeitsfehler sichtbar. Eine verlorene Session wird nicht wiederhergestellt und ihre Gültigkeit nicht verlängert.
- Sessions bleiben datensparsam und tragen nur Auth-Kern plus Lifecycle-Felder (`issuedAt`, `expiresAt`, `sessionVersion`)
- Verpflichtende Verschlüsselung von Tokens im Redis-Store via `ENCRYPTION_KEY`; ohne Schlüssel werden Sessions weder angelegt noch aus dem Store ausgegeben
- Sessionen führen nur den minimalen Auth-Kern (`sub/id`, `instanceId`, Rollen); Profilattribute wie Name und E-Mail gehören nicht zum Pflichtumfang der Session
- Tenant-Sessions beziehen `instanceId` aus Host, Registry und Realm-Scope. Ein optionaler Token-Claim `instanceId` darf diesen Scope bestätigen, aber nicht ersetzen.
- Nach Mainserver-Provisionierungen stellt der gemeinsame Credential-Persistenzpfad das Keycloak-Benutzerattribut `instanceId` auf die kanonische Studio-Instanz-ID zurück und bestätigt es gemeinsam mit den Credentials durch Rücklesen. Eine abweichende Mainserver-Mandantenkennung darf diese Login-Zuordnung nicht ersetzen; eine fehlende, mehrdeutige oder weiterhin abweichende Zuordnung gilt als fehlgeschlagene Provisionierungsbestätigung. Die Scope-Prüfung im Login bleibt unverändert aktiv.
- Forced Reauth pro Benutzer erfolgt über `minimumSessionVersion` und `forcedReauthAt`; Keycloak-Logout ist optional zuschaltbar
- Session-Refresh liest vor dem OIDC-Grant den aktuellen Redis-Stand, bündelt parallele Refreshes pro Session im Prozess und committet Tokens nur gegen das erwartete Tokenpaket. Feldupdates verwenden einen begrenzten Redis-CAS gegen Session und Widerrufsmarker; Konflikte führen zu frischem Read und feldweisem Retry. Verbindungsfehler, Konfliktlimit, Ablauf und Widerruf bleiben geschlossen.
- Refresh-Fallback liest Session und Widerrufsmarker frisch. Er erhält den aktuellen Organisationskontext nur solange Sessionablauf und Reauth-Regeln ihn zulassen; gelöschte oder widerrufene Sessions werden ungültig.
- Silent SSO wird kurz vor der gemeldeten Session-Gültigkeitsgrenze höchstens zweimal versucht und bleibt nach `401` als einmaliger Recovery-Versuch erhalten. Nach explizitem Logout ist es temporär unterdrückt. Die absolute Studio-Sessiondauer beträgt standardmäßig 180 Minuten und ist über `SVA_AUTH_SESSION_TTL_MS` konfigurierbar; kürzere Tokenlaufzeiten können vorher einen Refresh erfordern.
- Application-Level Column Encryption für IAM-PII-Felder (`email_ciphertext`, `display_name_ciphertext`)
- Schlüsselverwaltung über `IAM_PII_ACTIVE_KEY_ID` + `IAM_PII_KEYRING_JSON` (außerhalb der DB)
- Secret-Blöcke für externe Schnittstellen werden mit datensatzgebundener AAD verschlüsselt; Browser- und Plugin-Verträge sehen nur konfigurierte Marker, nie Klarwerte oder Ciphertexts.
- Fehlertexte der Feldverschlüsselung enthalten keine internen Key-IDs; technische Key-Kontexte werden nur als strukturierter Fehlerkontext geführt
- Redaction sensibler Logfelder in `@sva/server-runtime` und im OTEL Processor
- Governance-Gates: Ticketpflicht, Vier-Augen-Prinzip, keine Self-Approvals
- Harte Laufzeitgrenzen: Impersonation max. 120 Minuten, Delegation max. 30 Tage
- Delegationsentscheidungen normalisieren und prüfen Payload, Ticketzustand und Zeitfenster frameworkfrei; Account-Auflösung, SQL-Persistenz und Audit-Dual-Write bleiben sichtbar sequenzielles I/O-Wiring. Dadurch dürfen sich weder Fehlerprioritäten noch Inclusive-Zeitgrenzen, Instanzfilter, Reason Codes oder Auditfelder ändern.
- Impersonation ohne Governance-Export-Capability benötigt zusätzlichen Security-Approver
- DSGVO-Betroffenenrechte im IAM: Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch
- Account-Self-Service trennt bewusst zwischen Aktivitätscockpit (`/account/privacy`) und Regelseite (`/account/rules`); die UI darf beide Bereiche gemeinsam navigierbar machen, ohne DSR- und Governance-Verträge fachlich zu verwischen
- Credential-Self-Service im Studio bleibt bewusst delegierend: Sichtbar angeboten wird derzeit nur der Passwort-Wechsel über den serverseitigen Pfad `/auth/account-action`; das Studio speichert oder validiert Credential-nahe Daten nie selbst. Ein E-Mail-Wechsel wird erst nach Keycloak-seitiger Freischaltung von `UPDATE_EMAIL` wieder exponiert.
- Deep-Links auf einzelne Datenschutzvorgänge laufen immer über einen expliziten `caseId`-Detailread; historische Fälle dürfen nicht aus begrenzten Overview-Listen rekonstruiert werden
- Löschprozess zweistufig: Soft-Delete (SLA <= 48h) und finale Anonymisierung nach Retention
- Davon getrennt existiert ein privilegierter Admin-Hard-Delete nur für Tenant-Accounts: Er verlangt ausschließlich die explizite Permission `iam.accounts.delete`, entfernt die Identität auch in Keycloak und bleibt für Zielaccounts mit `system_admin` gesperrt, bis diese Rolle zuvor entzogen wurde.
- Legal Hold blockiert irreversible Löschschritte bis zur Freigabe
- Art.-19-Nachweisdaten für Empfängerbenachrichtigung werden revisionssicher persistiert
- Trust-Boundary-Validierung mit Zod in IAM-Endpoints (`authorize`, `governance`, `data-subject-rights`)
- Rechtstext-HTML wird serverseitig vor Persistenz sanitisiert; erlaubte Statuswerte bleiben auf `draft`, `valid`, `archived` begrenzt
- Inhaltsverwaltung bleibt im ersten Schnitt auf einen stabilen Core-Kern begrenzt: `title`, `contentType`, `publishedAt`, `createdAt`, `updatedAt`, `author`, `payload`, `status`, `history`
- Inhaltstypen dürfen über das SDK zusätzliche Validierung, UI-Sektionen und Listenmetadaten registrieren, aber keine Core-Semantik oder das Statusmodell überschreiben
- Plugin-Vertrag v1 bleibt statisch und bundlegebunden: Plugins deklarieren Metadaten über `PluginDefinition`, aber weder Runtime-Loading noch Plugin-eigene Sicherheits- oder Routing-Bypässe sind erlaubt
- Im Zielbild der Plugin-Plattform v2 bleiben Manifest, Katalog, Loader und Runtime host-owned. Plugins dürfen diese Verträge konsumieren, aber keine parallelen Aktivierungs-, Routing-, Secret- oder Auditpfade etablieren.
- Die Build-Auswahl installierter Plugins ist profilgebunden und verlangt Katalogeintrag, direkte App-Dependency und gültige Manifestpfade innerhalb des Packages. Die erzeugten statischen Imports trennen Browser-Views von Server- und Job-Modulen; Image- und Chunk-Prüfung attestieren die ausgewählten Packages. Installation und Build-Auswahl ersetzen keine Tenant-Aktivierung.
- Externe technische Schnittstellen sind ebenfalls host-owned: Typkatalog, Instanzdatensätze, Default-Regeln, Secret-Verschlüsselung, Statusprojektion und Resolver liegen zentral im Host.
- Die Waste-Postleitzahl-Anreicherung nutzt deshalb ausschließlich die hostseitig aufgelöste Karten-Geocodierung. API-Schlüssel, vollständige Abfragen und Providerdetails gelangen weder in das Waste-Plugin noch in Job- oder Audit-Protokolle.
- Plugin-deklarierte `externalInterfaceTypes` beschreiben nur Metadaten und Feldschemas; Persistenz, Secret-Auflösung, Health-Checks und Audit bleiben verpflichtend hostseitig.
- Plugin-Guards werden grundsätzlich hostseitig angewendet; ein Plugin deklariert nur die fachliche Guard-Anforderung und darf keine eigene Autorisierungsschicht am Host vorbei etablieren
- Bei Plugins mit Tenant-Lifecycle ist valide Fachbereitschaft ein zusätzliches hostseitiges Gate: ungültige oder fehlende Evidenz, `pending`, `blocked` und Suspendierung entfernen den effektiven Modulzugriff und blockieren normale Plugin-Jobs vor jeder persistierenden Mutation. Plugin-spezifische APIs müssen denselben aus `@sva/auth-runtime/server` exportierten Access-Entscheid verwenden.
- Pluginseitige Request-, Job- und Integrationsbeiträge laufen ausschließlich in host-owned Execution-Contexts mit Auth-, Instanz-, Logger-, Audit- und Fehlervertrag des Hosts
- Plugin-Contributions werden beim Build-time-Snapshot phasenweise gegen Runtime-Allowlists geprüft; eigene Route-Handler, Autorisierungsresolver, Audit-Sinks, Persistenzhandler und dynamische Nachregistrierung werden mit `plugin_guardrail_*`-Codes fail-fast abgewiesen
- Jedes Plugin-Manifest besitzt einen expliziten Extension-Tier. Fehlende oder unbekannte Tiers sowie Plattformbeiträge eines `feature`-Plugins werden vor der Snapshot-Materialisierung mit stabilen Validierungsfehlern abgewiesen.
- Plattformbeiträge verwenden ausschließlich `instance_registry_admin` und dürfen keine Tenant-Guards oder `requiredAction` übernehmen. Verknüpfte Actions, Routen und Navigation müssen Scope, Modus und Rollenmenge exakt teilen.
- Deklarative Serverbeiträge enthalten im Build-Snapshot keinen ausführbaren
  Code. Der Host lädt ihre Bindungen ausschließlich aus dem Manifest-`server`-Entry,
  verlangt eine vollständige ID-Abdeckung und führt sie erst nach exaktem
  Pfad-/Methodenabgleich und hostseitiger Scope-Autorisierung aus.
- Tenant-Aktivierung folgt ausschließlich dem persistierten Instanz-Modulsatz. `automatic` akzeptiert einen dauerhaften manuellen Override; `required` bleibt durch Service-Policy und Datenbank-Constraint aktiv. Policy-Reconcile-Updates tragen eine Manifest-, Policy- und Zustandsrevision.
- Inaktive Module verlieren automatisch synchronisierte Grants; manuelle
  Rollenzuweisungen bleiben gespeichert, sind aber bis zur Reaktivierung nicht
  Teil der effektiven Permission-Auflösung.
- Die phasenweise Registry-Erzeugung ordnet bestehende Outputs für Content, Admin, Audit und Routing, führt aber keine neuen Plugin-Beitragstypen oder Breaking-API ein
- Standardisierte Content-Plugins registrieren ihre CRUD-Hauptflächen über `adminResources` mit optionalem `contentUi`-Spezialisierungsblock; `/admin/news`, `/admin/events` und `/admin/poi` sind host-owned Pfade mit pluginseitig beigestellten Fachflächen, nicht plugin-owned Routen
- Dasselbe Pattern gilt jetzt auch für `/admin/surveys`: der Pfad bleibt host-owned, während `@sva/plugin-surveys` nur die fachlichen Listen-/Detail-/Editor-Bindings und UI-Bausteine beisteuert
- Für solche standardisierten Content-Plugins sind produktive CRUD-Hauptrouten unter `/plugins/<namespace>`, `/plugins/<namespace>/new` und `/plugins/<namespace>/$id` ausdrücklich verboten; freie `plugin.routes` bleiben nur für echte Nicht-CRUD-Sonderfälle zulässig
- `contentUi.contentType` muss einen registrierten plugin-eigenen `contentType` referenzieren; Bindings sind auf `list`, `detail` und `editor` begrenzt und dürfen keine Host-Responsibilities wie Guards, Persistenz oder Shell übernehmen
- Über `contentUi.hostContentList` beschreibt ein Plugin, wie sein Inhaltstyp in der Host-Inhaltsliste (`/admin/content?type=…`) erscheint: `searchParams` nennt die Suchparameter, die der Host für diesen Typ behält (Name, Format `text`/`lowercase`/`numeric-id`, optional erlaubte Werte), und `usePluginListView` ersetzt die Host-Liste durch das `list`-Binding des Plugins. `@sva/routing` normalisiert die Suchparameter generisch aus diesen Deklarationen; die App wählt die Plugin-Liste ebenso daraus. Host-eigene Parameter wie `type`, `page` oder `categoryId` sind reserviert.
- Plugin-UI und fachliche Client-Interaktion bleiben zulässig, wenn sie in host-materialisierten Routen laufen und hostkontrollierte Actions, Validierung, Persistenz und Auditierung verwenden
- Plugin-Custom-Views müssen gemeinsame Seitenstruktur, Controls, Tabellen, Aktionen und Zustandsdarstellung aus `@sva/studio-ui-react` verwenden; App-interne Komponentenpfade und parallele Basis-Control-Systeme in Plugins sind nicht zulässig
- News laufen produktiv über die hostgeführte Mainserver-News-Fassade; dedizierte Mainserver-Felder und `contentBlocks` sind das redaktionelle Schreibmodell. Das Payload transportiert ergänzende technische Metadaten verlustfrei. Der Editor besitzt dabei ausschließlich `wasteLocationKeys`; fremde Schlüssel werden beim Update nicht entfernt. Waste-Zieldaten werden lazy geladen, dynamische Treffer barrierefrei angekündigt und nach bestätigter Zustellung nicht mehr verändert. Lokale IAM-Content-Validierung ist für News keine Persistenzquelle mehr
- Updates für Generic Items, News, Events und POIs verwenden als vorläufige Absicherung die bestehende Datensatz-ID, `forceCreate: true` und einen serverseitigen `payload.studioUpdatedAt` mit pro Update erzeugtem `payload.studioUpdateId`. Objektförmige Payload-Metadaten bleiben bei Auslassung erhalten; die vorhandene Snapshot-Semantik für Relationen wird beibehalten. Die erwartete Persistenzwirkung folgt aus dem Mainserver-Laufzeitbefund und ist nach dem Rollout unabhängig im Browser zu prüfen. Vertrag, Grenzen und Entfernungskriterium stehen im [Mainserver-Runbook](../development/runbook-sva-mainserver.md); die zugrunde liegende Korrektur wird in [Mainserver #442](https://github.com/smart-village-solutions/smart-village-app-mainserver/issues/442) verfolgt.
- Surveys laufen produktiv über denselben hostgeführten Mainserver-Pfad: Liste, Detail, Upsert, Freitext-Freigabe und Ergebnisabruf bleiben serverseitig gekapselt; das Plugin konsumiert nur hostkontrollierte HTTP-/SDK-Verträge.
- Der Survey-Adapter in `@sva/sva-mainserver` hält bewusst zwei Verträge gleichzeitig stabil: snapshot-nahe Mainserver-Reads/Writes auf `SurveyPoll` sowie das bestehende Studio-Fachmodell im Plugin. Snapshot-Spezifika wie `date` und `payload` bleiben vollständig serverseitig.
- Survey-Studio-only-Felder (`startAt`, `endAt`, `resultVisibility`, `showResultsInApp`, `privacyNotice`, `transparencyNotice`) werden kontrolliert im Survey-`payload` serialisiert und daraus wieder gelesen, bis der Mainserver dafür native Felder bereitstellt.
- Freitext-Löschungen werden nicht mehr als scheinbar unterstützte Mutation emuliert. Wenn das Snapshot-Schema dafür keinen gültigen Input anbietet, antwortet die Host-Fassade explizit mit `501 unsupported_operation`.
- Ergebnisexporte für Surveys sind bewusst Studio-Funktionalität auf Basis des hostgeführten JSON-Ergebnisvertrags. GraphQL liefert keine formatgebundenen Exportartefakte, und das Plugin führt keinen eigenen Export- oder Transformationspfad am Host vorbei ein.
- Survey-UI folgt denselben Frontend- und Accessibility-Grundsätzen wie andere Content-Plugins: gemeinsamer Editor-Rahmen, keine verschachtelten Cards oder inneren Tabs, bestätigte destruktive Aktionen und read-only Historien-/Ergebniszustände außerhalb expliziter Mutationspfade.
- Modulbezogene IAM-Verträge der Plugins stammen für Browser und Server aus demselben validierten Plugin-Snapshot. Die Modulverwaltung ergänzt ausschließlich Hostmodule wie `media` aus `@sva/studio-module-iam`; dessen historische Fachpluginliste steuert den verfügbaren UI-Katalog nicht mehr.
- Der explizite IAM-Baseline-Reconcile erfasst fehlende Verträge vor und nach dem regulären Reconcile der Modulaktivierungsregeln. Dessen IAM-Synchronisation wird in diesem Reparaturpfad bis zum anschließenden expliziten Baseline-Schritt zurückgestellt; dieser persistiert die Core-Basis sowie alle Verträge der dann aktiven bekannten Module. Das intern erzeugte Aktivierungs-Reconcile-Ergebnis wird nach dem Transaktions-Commit weiterhin an den bestehenden Lifecycle-Scheduler übergeben. Ein unbekanntes Modul bleibt mit `unknown_module_contract:<moduleId>` sichtbar, erhält keine erfundenen Rechte und verliert bestehende modulbezogene Grants unabhängig davon, ob die Aktivierungsregel es beibehält oder deaktiviert. Der Browser übernimmt betroffene Modul-IDs und Diagnosecodes ausschließlich über die Safe-Details-Allowlist und nennt sie in der vorhandenen Fehlermeldung; normale Modulzuweisung, Modulentzug und Admin-Bootstrap bleiben dagegen vollständig atomar und fail-closed.
- Fleet-Reconcile-Berichte und Metriken verwenden ausschließlich begrenzte `reason_code`- und `retry_class`-Dimensionen. Nur ein Prozess, der den Reconcile tatsächlich ausführt, beobachtet diese Metriken; der privilegierte Provisioner veröffentlicht keinen leeren oder konkurrierenden Fleet-Zustand. Unbekannte Abbrüche werden nicht als neue Fehlerdimension übernommen, sondern fail-closed auf `plugin_activation_policy_reconcile_unknown` und `degraded` abgebildet.
- Mainserver-Listen für News, Events und POI verwenden typsichere Search-Params als kanonischen UI-State; paginierte Host-Antworten serialisieren mindestens `page`, `pageSize` und `hasNextPage`, während `total` optional bleibt
- DataClient unterstützt optionale Runtime-Schema-Validierung (`get(path, schema)`) für API-Responses
- IAM-Server-Fassaden bleiben bewusst dünn; fachliche Erweiterungen gehören in Unterordner und nicht zurück in Monolith-Dateien
- Profil-Synchronisation mit Keycloak bleibt zulässig, erfolgt aber ausschließlich über dedizierte Profil-/Sync-Flows und nicht implizit über Session- oder Logging-Pfade
- Profilpflege und Credential-Pflege sind getrennte Verträge: lokale Profildaten laufen über IAM-v1-Profilendpunkte, Credential-Änderungen ausschließlich über Keycloak-Required-Actions mit hostkontrolliertem Rücksprungstatus

### IAM Multi-Tenancy, Caching und Audit-Logging

- Mandantenisolation basiert auf kanonischem Scope `instanceId` als fachlichem String-Schlüssel (inkl. Mapping zu `workspace_id` in Logs)
- Im tenant-spezifischen Login ist Host/Registry/Realm die führende Quelle für diesen Scope; ein fehlender benutzerbezogener `instanceId`-Claim blockiert die Session nicht.
- Keycloak ist führend für Authentifizierung, Realm-Zugang und technische Sonderrollen; Postgres ist führend für Studio-verwaltete IAM-Fachdaten inklusive tenantlokaler Rollen, Gruppen und Permissions
- Autorisierungspfade erzwingen `instanceId`-Filterung vor Rollen-/Policy-Evaluation
- Effektive Berechtigungen aggregieren direkte Rollen und gruppenvermittelte Rollen; die Provenance hält `direct_role` und `group_role` als strukturierte Quelle fest
- Rollen-Permission-Zuordnungen koennen fuer explizit scope-faehige Datensatzrechte zusaetzlich einen Assignment-Scope `all|own|organization` tragen; dieser Scope lebt auf `iam.role_permissions.access_scope` und nicht im generischen `iam.permissions.scope`
- `all` bedeutet unveraenderte globale Freigabe innerhalb des Instanzkontexts; `own` bindet die Freigabe an `ownerUserId`; `organization` erweitert `own` um Datensaetze der aktiven Session-Organisation über `ownerOrganizationId`
- Verwaltete Permissions tragen zusätzlich eine explizite Laufzeitklassifikation `runtimeScope = instance | record | organization_context`; nur `record`- und `organization_context`-Rechte werten zusätzlichen Organisations- oder Ownership-Kontext fachlich aus
- Ein aktiver `organizationId`-Kontext ist deshalb kein blanket Projektionssignal für alle effektiven Permissions; instanzweite Rechte wie `media.*`, `waste-management.*`, `app.read` oder `cockpit.read` bleiben im Snapshot- und Transparenzpfad instanzweit
- Scope-faehige Fachmodule muessen fuer Authorize-Entscheidungen die kanonischen Resource-Attribute `ownerUserId` und bei organisationsrelevanten Datensaetzen `ownerOrganizationId` liefern; fehlt dieser Kontext, bleibt die Entscheidung fail-closed
- Mainserver-Projektionen trennen externe Quellidentität (`sourceDataProviderId`, `sourceDataProviderName`, `credentialSource`) von kanonischer IAM-Ownership; DataProvider, Credential-Kontext und aktive UI-Organisation erzeugen keine implizite `ownerOrganizationId`
- Gruppen sind instanzgebundene Rollenbündel (`group_type = role_bundle`); direkte Gruppen-Permissions sind bewusst nicht Teil des ersten Schnitts
- Direkte Nutzerrechte und fachliche `deny`-Permissions sind nicht Teil des Zielmodells; effektive Permissions sind Allow-Grants aus Rollen und Gruppen.
- Gruppenmitgliedschaften werden mit Herkunft (`manual|seed|sync`) und optionalen Gültigkeitsfenstern in `iam.account_groups` geführt
- Geo-Scopes werden kanonisch über `allowedGeoUnitIds` und `restrictedGeoUnitIds` gegen das Read-Modell `iam.geo_units` ausgewertet; `allowedGeoScopes` bleibt nur als Kompatibilitäts-Fallback bestehen
- Geo-Vererbung ist strikt restriktiv: Parent-Allow darf auf Children vererben, ein spezifischer Child-Deny schlägt diesen Allow deterministisch
- Die zentrale Permission Engine arbeitet fail-closed bei fehlendem Kontext, unvollständigen Pflichtattributen oder inkonsistenten Laufzeitdaten
- RLS-Policies und service-seitige Guards verhindern organisationsfremde Datenzugriffe
- Permission-Snapshot-Cache ist instanz- und kontextgebunden; der Leseweg läuft deterministisch über lokalen L1-Cache, Redis-Shared-Read-Path und erst dann Recompute aus Postgres
- Vor jedem Snapshot-Zugriff bestätigt ein PostgreSQL-Revisionsread die aktuelle Instanz- und Benutzerrevision. Berechtigungsrelevante Mutationen erhöhen die Revision transaktionsgebunden; Postgres `NOTIFY` unterstützt das Aufräumen, ist aber keine Korrektheitsvoraussetzung.
- Die logische Snapshot-Gültigkeit beträgt höchstens 300 Sekunden ab Berechnungsbeginn, auch bei unveränderter Revision und zeitlich ablaufenden Grants. Redis bewahrt Einträge physisch 15 Minuten auf; L1 übernimmt den ursprünglichen signierten Zeitstempel und startet keine neue Gültigkeitsfrist. Schema 3 im privaten Redis-Keyspace `perm:v3` verhindert die Übernahme älterer Snapshots mit abweichender Zeitstempelsemantik. Überlange Berechnungen werden verworfen; bei erschöpfter Gültigkeit nach dem Redis-Write bleibt die Antwort fail-closed.
- Permission-Snapshots sind reine Laufzeitoptimierung und keine fachliche Source of Truth
- Für Mainserver-basierte Content Items autorisiert IAM Inhaltstyp und Action im effektiven Credential-Kontext. Principalgebundene News-, Veranstaltungs- und POI-Detailreads sowie deren Änderungs-/Löschpfade erzwingen zusätzlich den vorhandenen exakten DataProvider-/Ownership-Vertrag; der globale Shadow-/Kompatibilitätsmodus wird dafür nicht geändert. `content.publish` unterstützt die bestehenden Record-Scopes und kann organisationsbezogen zugewiesen werden. Fachliche Existenz, Identität, Lifecycle, Veröffentlichung, Autor und Ownership stammen aus dem typisierten Mainserver-Vertrag; lokale Content-Cores, References, History und Projektionen dürfen diese Inhalte nicht ausblenden und bleiben rekonstruierbare Begleitzustände.
- Die Featured-Project-Erstellung hält Autorisierung und Validierung, Idempotenz-Recovery, reine Vertragsabbildung und I/O-Orchestrierung in getrennten internen Modulen. Diese Trennung verändert weder Permission- und Fehlercodes noch die Provider-first-Datenintegrität: Ein bestätigter Mainserver-Create wird bei einem späteren lokalen Begleitfehler nicht kompensierend gelöscht.
- Änderungen an direkten Nutzerrechten invalidieren dieselben Snapshot-Pfade wie Rollen- und Gruppenänderungen; Cache-Konsistenz ist damit für `me/permissions` und `authorize` identisch abgesichert
- Audit-Logging für IAM-Ereignisse folgt Dual-Write:
  - Tenant-Scope: `iam.activity_logs` + OTEL via Server-Runtime-Logger
  - Plattform-Scope: `iam.platform_activity_logs` + OTEL via Server-Runtime-Logger
- Der DB-Sink in `audit-db-sink.ts` behält Scope-Prüfung und Transaktion; `audit-account-context.ts` löst tenantgebundene Accounts samt PII-Verschlüsselung auf, `audit-event-writes.ts` schreibt die scopegebundenen Ereignisse. Beim ersten Login steht `account_created` vor `login` innerhalb derselben Transaktion.
- Audit-Daten enthalten korrelierbare IDs (`request_id`, `trace_id`) und pseudonymisierte Actor-Referenzen
- Der Root-Host ist ein expliziter Plattform-Scope und keine Pseudo-Instanz in `iam.instances`
- Studio-verwaltete Rollen werden über `managed_by = 'studio'` und `instance_id` in der IAM-Datenbank abgegrenzt; Keycloak spiegelt tenantseitig nur die technische Sonderrolle `system_admin`
- Keycloak bleibt von direkten Nutzerrechten fachlich entkoppelt; diese Konfiguration ist ausschließlich Studio-intern und wird nicht in den IdP gespiegelt
- `role_key` ist die stabile technische Identität, `display_name` der editierbare UI-Name. Bei normalen Rollenanlagen erzeugt der Server `role_key` deterministisch aus dem Anzeigenamen und löst Kollisionen instanzweit mit einem längensicheren numerischen Suffix auf; explizite Schlüssel bleiben ausschließlich ein Legacy-API-Vertrag.
- Rohe Keycloak-Rollen aus `realm_access` werden separat als `keycloakRoles` geführt; tenantseitige Fachautorisierung nutzt ausschließlich IAM-Rollen, Gruppen und Permissions. Nur der technische Tenant-Schnitt `system_admin` bleibt Keycloak-relevant.
- Idempotency-Schlüssel für mutierende IAM-Endpoints sind mandantenspezifisch gescoped: (`instance_id`, `actor_account_id`, `endpoint`, `idempotency_key`)
- Keycloak-Provisioning-Runs nutzen denselben kanonischen Header `Idempotency-Key`, aber einen plattformweiten Run-Scope aus (`instance_id`, `mutation`, `idempotency_key`); der gespeicherte Payload-Fingerprint basiert nur auf stabilen Request-Eingaben, nicht auf aus aktuellem Instanzzustand abgeleiteten Reconcile-Intents.
- Der persistierte Queue-Schritt bindet neue Runs über `pluginOidcSnapshotVersion` an den in der App validierten Plugin-OIDC-Snapshot. Unversionierte Bestandsaufträge werden als früherer Vertrag ohne Plugin-OIDC-Anforderungen gelesen; unvollständige versionierte Aufträge werden vor Keycloak-Zugriff abgewiesen. Installationen mit Plugin-OIDC-Anforderungen leeren unversionierte Aufträge vor dem Versionswechsel mit dem bisherigen Worker. Ein expliziter Queue-Snapshot hat an der Provisioner-Grenze Vorrang vor Prozessdefaults.
- Inhalts-Schreibpfade folgen denselben Guardrails: CSRF-Header, Idempotency-Key bei Create, permission-basierte Freigabe (`content.read|create|update`) und revisionssichere History-Events
- Medien-Uploads folgen im Browser dem dreistufigen Vertrag `initialize -> signed PUT -> complete`; dabei laufen nur Initialisierung und Abschluss über hostseitige IAM-Endpunkte, der Binärtransfer selbst geht direkt an den signierten Storage-Pfad
- Upload-Logging bleibt URL- und payload-arm: Frontend und Host protokollieren Phasen, Asset-/Session-IDs und redigierte Fehlercodes, aber keine signierten Upload-URLs oder Binärinhalte
- Mutierende Inhaltsaktionen deklarieren eine fachliche `domainCapability`; `@sva/auth-runtime` löst sie serverseitig auf bestehende primitive `content.*`-Actions auf und prüft ausschließlich diese primitive Action über die zentrale Permission Engine.
- Globale Instanzmutationen verwenden die dedizierte Plattformrolle `instance_registry_admin`
- `instance.registry.manage` ist ebenso Root-only: tenantseitige Rollen-, Gruppen- und Permission-Kataloge dürfen dieses Recht nicht als wirksame Tenant-Berechtigung auswerten.
- Instanzverwaltung ist nur auf dem Root-Host zulässig; Tenant-Hosts rendern keine globale Control Plane
- Kritische Root-Host-Mutationen der Instanz- und Keycloak-Control-Plane verlangen zusätzlich eine serverseitig gebundene Fresh-Reauth-Evidenz innerhalb eines begrenzten Frischefensters; Header, Query-Parameter oder UI-Marker gelten dabei nie als Sicherheitsnachweis
- Die fachliche Modulfreigabe einer Instanz ist kanonisch in `iam.instance_modules` modelliert; Build-time-Plugin-Registrierung, `featureFlags` und Integrationsdaten sind keine alternative Aktivierungsquelle
- `auth/me` liefert für tenantgebundene Sessions die fail-closed behandelte Liste `assignedModules`; Client-Routing und Plugin-Navigation dürfen modulbezogene Einstiege nur bei expliziter Zuweisung materialisieren
- Modulentzug entfernt modulbezogene Permissions und `role_permissions` hart; zurückbleibende Restrechte gelten als Drift
- Experimentelle Shell-Funktionen werden zusätzlich über die explizite Permission `experimental.read` gegated; sie ersetzt keine Fachrechte, sondern ergänzt sie.
- Für experimentelle Menüpunkte gilt das additive Prinzip: fachliche Sichtbarkeit wie `cockpit.read` oder `iam.monitoring.read` bleibt führend und wird nur zusammen mit `experimental.read` materialisiert. Branding-Profile dürfen Sidebar-Bereiche und generische, nicht modulgebundene Links zusätzlich unterdrücken, ohne die zugrunde liegenden Rechte oder Routen zu verändern.
- Normale Tenant-Administration nutzt ausschließlich einen tenantlokalen Keycloak-Adminpfad; Plattform-/Root-Credentials sind dafür kein zulässiger Fallback
- Der Live-Postflight vor einer Instanzaktivierung bestätigt die gespeicherten Login- und Tenant-Admin-Zugangsdaten durch OIDC-Introspection eines absichtlich ungültigen Tokens. Nur eine authentifizierte Antwort mit `active: false` zählt als Nachweis; falsche Zugangsdaten, unerwartete Antworten und Ausfälle blockieren weiterhin. Der Tenant-Admin benötigt dafür kein Recht zum Lesen von Client-Geheimnissen. Der privilegierte Provisioner behält seinen bisherigen Secret-Readback.
- Tenant-IAM-Betriebsdiagnostik auf der Instanz-Detailseite hält `configuration`, `access`, `reconcile` und `overall` getrennt; `overall` folgt strikt der Präzedenz `blocked` vor `degraded` vor `unknown` vor `ready`
- Explizite Tenant-IAM-Access-Probes sind read-only, werden manuell ausgelöst und als korrelierbare Audit-Evidenz mit `requestId`, `errorCode`, `checkedAt` und stabiler Quelle `access_probe` persistiert
- Die Instanz-Detailseite priorisiert im Erstblick aktuelle Betriebswahrheit vor historischer Evidenz. Ältere fehlgeschlagene Provisioning-Läufe bleiben diagnostisch sichtbar, dürfen aber nicht denselben Rang wie aktuelle blockierende Befunde erhalten.
- Hervorgehobene Cockpit-Zustände folgen dem Prinzip `state + freshness + provenance`: sichtbarer Status soll nach Möglichkeit immer mit belastbarer Zeitmarke und ableitbarer Quelle wie Preflight, Access-Probe, Reconcile oder letztem Provisioning-Lauf gekoppelt sein.
- Aktionshierarchien auf operativen Detailseiten verwenden genau eine Primäraktion im Überblick; Spezial- und Folgeaktionen werden sichtbar nachgeordnet gruppiert, damit Operatoren nicht mehrere gleichgewichtete Handlungsoptionen im Erstblick interpretieren müssen.
- Dezente Motion auf der Instanz-Detailseite ist nur zulässig, wenn sie Blickführung, Statusfeedback oder Prozesszustände unterstützt; `prefers-reduced-motion`, Fokusindikatoren, Statuskontrast und Incident-Lesbarkeit haben stets Vorrang vor dekorativer Wirkung.
- Root-/Plattform-Zugriff umfasst Instanz-Lifecycle, Provisioning, Platform-User, Platform-Rollen, Platform-Sync und explizites Break-Glass; tenantlokale Daten bleiben davon getrennt
- User-Identity-Änderungen folgen weiter dem Keycloak-Admin-Vertrag. Rollen- und Rollenzuordnungsänderungen für normale Tenant-Rollen sind DB-only; Keycloak-Sync ist auf `system_admin`, `instance_registry_admin` und explizit technische Realm-Artefakte begrenzt.
- `system_admin` bleibt die einzige geschützte tenantlokale Defaultrolle; frühere Standardrollen wie `app_manager`, `designer` oder `editor` gehören nicht mehr zum tenantlokalen Sollmodell, werden nicht mehr als Systemrollen behandelt und sind höchstens noch historische Altartefakte für explizite Migrations- und Repair-Pfade.
- Privilegierte Tenant-Account-Löschungen bleiben strikt permission-basiert: `system_admin` ist kein Rollen-Bypass, sondern nur deshalb zugelassen, weil die effektive Permission-Menge `iam.accounts.delete` enthält.
- Tenant-Userlisten richten sich nach dem Tenant-Realm in Keycloak; ungemappte oder mehrdeutige Benutzer werden als `unmapped` beziehungsweise `manual_review` angezeigt.
- Keycloak-Built-in-Rollen bleiben als Rollenobjekte read-only, werden aber in Listen nicht ausgeblendet.
- Keycloak-Provisioning für Instanzen ist ein expliziter mehrstufiger Root-Host-Workflow aus Preflight, Plan, Ausführung und persistiertem Schrittprotokoll
- Credential-Recovery verwendet denselben Provisioner-Kontext für Plan, Secret-Rotation und Bestätigungs-Challenge. Die Zulässigkeit bindet sich an einen aktuellen Preflight mit ausschließlich `tenant_secret` als Blocker; historische Diagnose-Snapshots und fehlende Live-Evidenz können keine Mutation freigeben. Ownership-, Fingerprint- und Worker-Postflight-Prüfungen bleiben verpflichtend.
- Der erneute Abgleich eines übernommenen Tenant-Admins verlangt weiterhin eine eindeutige E-Mail und exakt passende Instanz- und Artefakt-Ownership. Er bewahrt die bestehende Benutzeridentität und den Aktivierungsstatus; die Erstübernahme bleibt auf unmarkierte Benutzer begrenzt.
- In gemeinsam genutzten Keycloak-Realms entkoppelt der Provisioner ausschließlich den Service-Account des ownership-geprüften Studio-Tenant-Admin-Clients von der tatsächlichen Realm-Standardrolle. Gemeinsam genutzte Rollenobjekte und andere Identitäten werden nicht verändert. Der aktuelle Plan bindet Standardrollenzuweisung sowie direkte und effektive Verwaltungsrollen in seinen Fingerprint; Bestands-Realms mit Tenant-Admin-Client werden dafür live geprüft. Entfernung und minimale effektive Rechte werden nach der Mutation erneut bestätigt.
- Registry-Daten und Keycloak-Mutation sind getrennte Aktionen; ein Speichern von Instanzdaten führt keine implizite Keycloak-Änderung aus
- Registry-Mutationen halten ihre SQL-Parameterlisten explizit positionsstabil. Für Auth- und Tenant-Admin-Secrets bleiben Keep-Flag und Ciphertext getrennte Werte, sodass `undefined`, explizites Löschen und Ersetzen ohne impliziten Secret-Default unterscheidbar sind.
- Registry-Lookups verwenden einen kurzen In-Process-L1-Cache mit expliziter Invalidation, aber ohne Stale-Serve-Strategie
- Tenant-gebundene Requests arbeiten fail-closed, wenn der Session-User keinen gültigen `instanceId`-Kontext mehr trägt. Neue Login-Sessions erhalten diesen Kontext bereits beim Callback aus dem Auth-Scope; Middleware-Hydration bleibt nur Absicherung für alte oder beschädigte Sessions.
- `roleLevel` bleibt in Admin-Read-Models und Mutationsverträgen als internes Kompatibilitäts- und Schutzfeld erhalten, wird in der normalen Rollen-UI jedoch nicht angezeigt oder bearbeitet. Neue Custom-Rollen erhalten serverseitig `0`; Updates ohne Feld bewahren den gespeicherten Wert. Das Feld ist kein Ersatz für die Root-/Tenant-Scope-Trennung und keine normative Quelle neuer Governance-Entscheidungen.

### Logging und Observability

- Einheitlicher Server-Logger über `@sva/server-runtime`
- Eine äußerste `AsyncLocalStorage`-Grenze umfasst alle synchronen HTTP-Dispatcher. Jeder HTTP-Request besitzt eine validierte oder lokal erzeugte, rein diagnostische Request-ID; Trace-IDs stammen ausschließlich aus echtem Trace-Kontext.
- Unabhängige Bootstrap- und Worker-Arbeit wird vom HTTP-Kontext gelöst und verwendet Job-/Execution-Korrelation statt erfundener Request-IDs.
- OTEL Pipeline für Logs + Metrics
- Development nutzt lokale Console-Logs als Diagnosepfad; produktionsnahe Telemetrie läuft über OTEL
- `SVA_DEPLOYMENT_ENVIRONMENT` kennzeichnet Dev, Staging und Production unabhängig vom für alle gebauten Remote-Runtimes notwendigen `NODE_ENV=production`; OTEL verwendet diesen Wert als `deployment.environment`.
- Operative Logs enthalten keine Tokens, keine tokenhaltigen Redirect- oder Logout-URLs und keine decodierbaren JWT-Strings; zulässig sind nur sichere Summary-Felder
- Der sichere Keycloak-Proxy-Kontext ist eine gemeinsame Ingress- und Auth-Invariante: Traefik überschreibt `X-Forwarded-*`, Keycloak wertet `xforwarded` ausschließlich für das live verifizierte, nicht attachbare Ingress-Overlay-Subnetz aus und browserbasierte Auth-Cookies bleiben hinter der TLS-Terminierung `Secure`. Eingespeiste Client-Header dürfen diese Bewertung nicht herabstufen; Details und Abnahme stehen im [Keycloak-Reverse-Proxy-Runbook](../operations/keycloak-reverse-proxy-secure-context.md).
- Tenant-Login-Probes übernehmen Issuer und Browser-Client vorrangig aus dem Registry-Ziel. Ein Authorization-Redirect ist ausschließlich als absolute HTTPS-URL ohne Userinfo oder Fragment, mit exakt derselben Origin und dem Issuer-Pfad `protocol/openid-connect/auth`, passender Client-ID, `response_type=code`, `response_mode=query`, hostgebundener Redirect-URI sowie State, Nonce und PKCE S256 vertrauenswürdig. Abweichungen stoppen vor dem Authorization-Request; Reports enthalten weder Redirect-URL noch Query-Werte. Browser-Clients werden nicht mit `client_credentials` geprüft. Damit vollzieht der Doctor die Registry- und Login-Grenzen aus [ADR-030](../adr/ADR-030-registry-basierte-instance-freigabe-und-provisioning.md) und [ADR-033](../adr/ADR-033-tenant-login-client-vs-tenant-admin-client.md), ohne einen zweiten Auth-Vertrag einzuführen.
- Runtime-Diagnostik folgt einem zweistufigen Modell: öffentliche Health-/API-Responses liefern knappe, nicht-sensitive `reason_code`s; OTEL liefert die tiefe technische Korrelation über Span-Attribute und Events
- Der Server-Entry-Diagnosevertrag ist env-gesteuert: `SVA_SERVER_ENTRY_DEBUG=true` aktiviert strukturierte Logs für Request-Eingang, Auth-Dispatch, Delegation an TanStack Start und Antwortstatus, ohne Secrets oder Tokeninhalte zu protokollieren
- Für produktionsnahe Remote-Profile ist `app-db-principal` ein eigener Diagnosevertrag: `/health/ready` muss `db`, `redis` und `keycloak` aus Sicht des laufenden `APP_DB_USER` als bereit ausweisen
- Derselbe Readiness-Vertrag umfasst für aktive Tenant-Instanzen zusätzlich vollständige Login-Grunddaten (`primary_hostname`, `auth_realm`, `auth_client_id`) und ein lesbares tenant-spezifisches `auth_client_secret`; globale Plattform-Secrets sind dafür kein zulässiger Ersatz
- Für Runtimes mit aktivierter Studio-Job-Worker-Lane ist `jobWorker` eine verpflichtende Readiness-Abhängigkeit. Start- und Laufzeitfehler werden über sichere Reason-Codes sowie Error-Logs sichtbar; explizit deaktivierte Lanes bleiben readiness-neutral.
- Die Studio-Root-Shell rendert in allen Environments einen sichtbaren Runtime-Health-Indikator auf Basis des bestehenden IAM-Readiness-Endpunkts; die UI zeigt nur sichere Statuszustände und `reason_code`s, keine rohen Provider- oder Stack-Details
- Label-Whitelist und PII-Blockliste in OTEL/Promtail
- Aliasfeste Redaction normalisiert sensible Schlüssel; vollständige URLs, Query-Strings, Provider-Freitext und identitätshaltige Verbundfelder sind in operativen Metadaten unzulässig.
- Der Runtime-Doctor prüft für Remote-Profile ein rollierendes 15-Minuten-Loki-Fenster auf Keycloaks Warnung zum unsicheren Cookie-Kontext. Jeder Treffer macht `observability-readiness` fail-closed rot; vor einem grünen Ergebnis werden leere Loki-Antworten begrenzt wiederholt, um Ingestion-Lag abzudecken. Das release-blockierende Gate akzeptiert nur eine erfolgreiche Loki-Streams-Antwort mit strukturell gültigen String-Labels und Zeitstempel-/Logzeilen-Tupeln; unvollständige oder anders typisierte Payloads sind Fehler statt leere Evidenz. Diagnoseausgaben enthalten nur Treffer-Untergrenze, Abfragelimit und Fenstergröße, niemals die Logzeile. Diese Verschärfung konkretisiert den Loki-Nachweis aus [ADR-019](../adr/ADR-019-swarm-traefik-referenz-betriebsprofil.md).
- Request-, Trace-, Job- und Execution-IDs bleiben Log-Body-Felder und sind als frei skalierende Loki-/OTEL-Labels ausgeschlossen.
- Der zentrale Server-Schwellwert ist standardmäßig `info`; nur Development kann mit `SVA_SERVER_LOG_LEVEL=debug` explizit Diagnoseereignisse zuschalten.
- Fehlerketten besitzen genau eine kanonische Ownership-Grenze. Retry-, Recovery- und Sekundärfehler sind nur mit eigenem stabilen Event-Code separate Ereignisse.
- IAM-Authorize/Cache-Logs nutzen strukturierte Operations (`cache_lookup`, `cache_invalidate`, `cache_stale_detected`, `cache_invalidate_failed`)
- Cold-Start-, Recompute- und Store-Fehler im Snapshot-Pfad werden als strukturierte Cache-Events (`cache_cold_start`, `cache_store_failed`) geloggt
- Der GUI-gestuetzte Authorize-Performance-Lauf misst denselben Serverpfad wie produktive `POST /iam/authorize`-Requests; Browser-Timing oder lokale Renderdauer sind kein Teil des Nachweises
- Das Monitoring exponiert fuer diesen Lauf nur sichere Zusammenfassungen (`samples`, `p50`, `p95`, `p99`, Bewertung, Cache-Status, Report-Pfade) und keine rohen Snapshot- oder SQL-Dumps
- Das Szenario `recompute` invalidiert gezielt nur den Snapshot des aktuellen Session-Actors im aktuellen Instanzkontext; globale Cache-Leerungen sind fuer diesen Betriebsnachweis unzulaessig
- `request_id` ist im IAM-HTTP-Pfad verpflichtend; `trace_id` ist nur bei gültigem eingehenden oder aktivem Trace-Kontext vorhanden.
- Scope-aware Logs enthalten zusätzlich `scope_kind`, `workspace_id` und im Tenant-Scope `instance_id`
- Auth-, IAM- und Mainserver-HTTP-Pfade laufen innerhalb der äußersten Kontextgrenze; bewusst gelöste Hintergrundarbeit übernimmt keinen HTTP-Kontext.
- Serverseitige JSON-Fehlerantworten für Auth-/IAM-Hotspots nutzen einen strukturierten Fehlervertrag mit `error.code`, `error.message`, optionalen `details`, `classification`, `status`, `recommendedAction` und allowlist-basierten `safeDetails`; `X-Request-Id` bleibt best effort und API-v1-Antworten dürfen zusätzlich `requestId` tragen
- IAM-v1-Fehlerantworten dürfen additive `details` tragen, enthalten dort aber nur nicht-sensitive Diagnosefelder wie `reason_code`, `dependency`, `schema_object`, `expected_migration`, `actor_resolution` und `instance_id`
- Für den Zielpfad der IAM-Diagnostik ist derselbe allowlist-basierte Feldsatz die Grundlage für einen classification-basierten öffentlichen Diagnosevertrag; tiefe Rohfehler bleiben weiterhin OTEL- und Serverlog-intern
- Der öffentliche Diagnosekern umfasst neben IAM-, Keycloak-, Schema- und Provisioning-Klassen auch `auth_resolution`, `oidc_discovery_or_exchange`, `frontend_state_or_permission_staleness` und `legacy_workaround_or_regression`; neue Klassen werden zentral in `@sva/core` ergänzt
- Konkurrierende IAM-Diagnosesignale folgen in `@sva/core` einer festen First-match-Reihenfolge: Pre-Sync vor Sync vor Post-Sync, danach Session und Actor vor Keycloak und Datenbank sowie Datenbank vor Mapping- und Registry-Fallback. Die interne Resolverstruktur ist pure Kernlogik und ändert weder Klassifikationen noch Status, Aktionen oder Safe-Details.
- Tenant-Host-Validierung unterscheidet öffentlich zwischen `tenant_not_found`, `tenant_inactive`, `tenant_lookup_failed` und Session-Hydration-Defekten wie `missing_session_instance_id`; UI und Betrieb erhalten damit denselben sicheren Diagnosekern statt generischer `403`-/`401`-Fälle
- Widerspricht ein vorhandener OIDC-Claim `instanceId` dem Host-/Realm-Scope, wird der Callback mit `tenant_scope_conflict` fail-closed protokolliert und nicht als tenant-lose Session fortgesetzt.
- Tenant-Admin-Fehler dürfen zusätzlich `execution_mode`, `auth_realm` und `provider_source` tragen, damit Realm- oder Control-Plane-Drift ohne Rohfehler analysierbar bleibt
- Auth-, Resolver- und Audit-Fehler protokollieren redigiert nur `error_type`, `reason_code`, `dependency`, `scope_kind` und Korrelationsfelder; rohe Provider-/DB-Fehltexte bleiben außerhalb des Standard-Logs
- IAM-Readiness und Diagnosepfade exponieren Datenbankdrift bewusst knapp: `migration_drift` bezeichnet einen hinter dem Image-Head liegenden Goose-Ledger, `schema_drift` ein fehlendes kritisches Objekt; Objektbefunde bleiben auf Codes wie `missing_table` oder `missing_column` begrenzt, statt rohe SQL-, Redis- oder Provider-Fehler an UI oder Browser weiterzugeben
- Runtime-Doctor und Deploy-Report ergänzen den fachlichen Schema-Guard um die verwendete `goose`-Version sowie Metadaten des dedizierten Swarm-Migrations- und Bootstrap-Jobs, ohne Secrets oder Roh-SQL nach außen zu exponieren
- Keycloak-User-Sync loggt übersprungene Benutzer nur begrenzt, auf Debug-Level und ohne Klartext-PII; Summary-Logs enthalten `auth_realm`, `provider_source`, `execution_mode`, `skipped_count` und `sample_instance_ids`
- Die Profilreparatur beim tenantlokalen Keycloak-Import folgt deterministisch `Quellwert -> instanz- und subjectgebundener lokaler Seed -> syntaktisch gültiger Username nur als E-Mail`. Die reine Entscheidung ist von Lookup, Provider-Mutation, Savepoint, IAM-Persistenz und Reporting getrennt; an Keycloak werden ausschließlich tatsächlich geänderte Felder übertragen. Nur eine nach diesen Fallbacks weiterhin fehlende E-Mail verhindert Account und Membership und wird als `manual_review` behandelt; eine fehlgeschlagene erforderliche E-Mail-Reparatur bleibt fail-closed. Fehlende Vor- oder Nachnamen bleiben optional, werden einschließlich reiner Leerzeichen vor dem Upsert als abwesend normalisiert, verwenden den bestehenden Anzeigenamen-Fallback und werden nicht durch persistierte Default-Texte ersetzt. Nur wenn sämtliche strukturierten Feldfehler ausschließlich schreibgeschützte Vor- oder Nachnamen betreffen, wird eine reine Namensreparatur datensparsam protokolliert und blockiert IAM-Persistenz sowie Membership nicht; technische, retrybare, Not-found-, gemischte Validierungs- und unbekannte Fehler bleiben fail-closed. Der Keycloak-Admin-Client übernimmt dazu jeden Eintrag einer Fehlerantwort einschließlich beliebig tief verschachtelter `errors[]`, auch den Top-Level-Eintrag, sofern dieser nicht lediglich den einzigen verschachtelten Eintrag spiegelt; ein OAuth-artiges `error` beziehungsweise `error_description` wird als feldloser Eintrag auf Anfrageebene geführt. Einträge ohne verwertbares `errorMessage` (fehlend, leer, nur Leerzeichen oder kein Text) bleiben als `unclassified` sichtbar. Die Diagnosemeldung nennt Felder und Fehlercodes, ist auf zehn Einträge und 1.000 Zeichen begrenzt und übernimmt Parameter nur, wenn sie dem gemeldeten Feldnamen, einem Standard-Profilattribut (`username`, `email`, `firstName`, `lastName`), einer Keycloak-Nachrichtenreferenz wie `${firstName}` oder einer numerischen Validator-Grenze entsprechen; alle übrigen Werte erscheinen als `[REDACTED]`. Leere, nicht parsebare oder inhaltslose Antworten fallen stabil auf `Keycloak <operation> failed with HTTP <status>` ohne Feldfehler zurück.
- Der Sync-Report darf additive, nicht-sensitive Diagnosefelder wie `authRealm`, `providerSource`, `executionMode`, `matchedWithoutInstanceAttributeCount` und `skippedInstanceIds` zurückgeben, damit UI und Doctor Realm-/Instanz-Drift ohne `kcadm.sh` eingrenzen können
- Role-Sync- und Reconcile-Pfade verwenden ausschließlich den Server-Runtime-Logger; `console.*` ist serverseitig ausgeschlossen
- Role-Sync-Audit nutzt ein einheitliches Schema mit `workspace_id`, `operation`, `result`, `error_code?`, `request_id`, `trace_id?`, `span_id?`
- Keycloak-Admin-UI-Diagnosen verwenden stabile objektbezogene Codes wie `missing_instance_attribute`, `mapping_missing`, `forbidden_role_mapping`, `read_only_federated_field` und `idp_forbidden`.
- Sync- und Reconcile-Reports dürfen betroffene Objektlisten enthalten; öffentliche Payloads bleiben auf nicht-sensitive IDs, Zähler, Codes und Korrelationsdaten begrenzt.
- Zusätzliche Metriken für den Rollenpfad: `iam_role_sync_operations_total` und `iam_role_drift_backlog`
- Zusätzliche Cache-Metriken für IAM: `sva_iam_cache_lookup_total`, `sva_iam_cache_invalidation_duration_ms`, `sva_iam_cache_stale_entry_rate`
- Redis-Infrastrukturmetriken werden über `redis-exporter` in denselben Monitoring-Stack eingespeist und mit den IAM-Cache-Metriken korreliert
- Governance-Logs nutzen `component: iam-governance` und strukturierte Events:
  `impersonate_start`, `impersonate_end`, `impersonate_timeout`, `impersonate_abort`
- Governance-Audit folgt Dual-Write: DB (`iam.activity_logs`) + OTEL-Pipeline
- PII-Schutz in Governance-Events: nur pseudonymisierte Actor-/Target-Referenzen
- DSR-Wartungslauf emittiert strukturierte Audit-Events (`dsr_maintenance_executed`, `dsr_deletion_sla_escalated`)
- Legal-Hold-Prüfung, DSR-Request-Events und DSR-Audit-Events verwenden paketübergreifend die kanonischen Primitiven aus `@sva/iam-governance/dsr-persistence`; `instance_id`, UUID-Casts, JSON-Serialisierung sowie Request-/Trace-Kontext bleiben dadurch einheitlich und Fehler werden unverändert propagiert.
- Der DSR-Wartungslauf verarbeitet keine Export-Queues mehr; Self-Service-Exporte laufen ausschließlich über den generischen Host-Worker.
- Finale Löschung pseudonymisiert Audit-Referenzen (`subject_pseudonym`) statt Klartext-PII
- Server-Runtime-Logger nutzt typisierte OTEL-Bridge (keine `any`-Casts in Transport/Bootstrap)
- Sensitive-Keys-Redaction umfasst zusätzlich Cookie-, Session-, CSRF- und API-Key-Header/Felder
- Pseudonyme technische IDs bleiben personenbezogen und werden nur geloggt, wenn sie fuer Betrieb, Audit oder Korrelation wirklich erforderlich sind
- Auth-Audit und Betriebslogs unterscheiden `login`, `silent_reauth_success`, `silent_reauth_failed`, `forced_reauth` und `logout`
- Lokale SSR-Routenguards für `*.localhost` verwenden ausschließlich im Development-Modus den vorhandenen Auth-Routendispatcher für Session-, Organisationskontext- und Berechtigungsabfragen. Dadurch benötigen lokale Tenant-Hosts keine Node-DNS-Auflösung; ursprüngliche Request-URL und Session-Cookie bleiben erhalten, sämtliche Handler-Prüfungen gelten unverändert. Andere Hosts und Production verwenden weiterhin die bestehenden HTTP-Abfragen.
- Auth-Diagnostik für `/auth/me` verwendet denselben strukturierten Fehlervertrag wie übrige IAM-Endpunkte: `classification`, `status`, `recommendedAction`, `requestId` und allowlist-basierte `safeDetails`
- Auth-Unterbrechungen klassifizieren zusätzlich nicht-sensitive `reason_code`-Werte wie `missing_session_cookie`, `invalid_session`, `session_expired`, `silent_recovery_timeout` oder `forced_reauth`
- Eine neue Fresh-Reauth-Evidenz entsteht nur über einen serverseitig kontrollierten interaktiven Auth-Callback; Silent-SSO, Token-Refresh und reine Request-Marker erneuern dieses Sicherheitsfenster nicht
- Auch eine normale interaktive Anmeldung zählt als Fresh-Reauth-Evidenz, wenn der geprüfte `auth_time`-Claim eine Anmeldung seit Beginn des Login-Vorgangs belegt. Ein zusätzlicher expliziter Reauth-Login ist dann innerhalb des bestehenden Frischefensters nicht erforderlich
- Das gemeinsame Frischefenster für Instanzverwaltungsaktionen bleibt unverändert bei standardmäßig zehn Minuten ab dem geprüften Anmeldezeitpunkt; `SVA_AUTH_FRESH_REAUTH_WINDOW_MS` kann es umgebungsspezifisch überschreiben. Die Bus-Integration verlängert dieses Fenster nicht und ändert damit nicht die Zeitgrenze anderer Instanzverwaltungsaktionen
- Browser-seitige Auth-Recovery-Flows erzeugen pro Vorfall eine `authFlowId`, damit `/auth/me`, Silent-SSO, Redirect auf `session-expired` und nachgelagerte Retry-Schritte gemeinsam korrelierbar bleiben
- Ein lokaler Browser-Ringpuffer in `sessionStorage` darf in Development- oder Diagnosemodi die letzten Auth-Ereignisse eines Tabs speichern; er enthält keine Tokens und keine PII, sondern nur sichere Diagnosemetadaten wie `authFlowId`, `requestId`, `reason_code` und `recovery_step`
- Zusätzlich darf ein explizit aktivierter lokaler Dev-Auth-Modus den OIDC-Loginpfad nur auf Entwicklerrechnern umgehen; er bleibt an lokale Env-Flags, sichtbare UI-Kennzeichnung und einen synthetischen Benutzerkontext gebunden
- Für lokale Dev-/Mock-Auth-Profile darf der Fresh-Reauth-Guard nur über einen expliziten serverseitigen Nicht-Produktiv-Bypass gelockert werden; dieselbe Abweichung bleibt in produktionsnahen Profilen unzulässig
- Der lokale Dev-Auth-Modus ist kein gültiger Ersatznachweis für Realm-Auflösung, Session-Lifecycle, Silent-SSO, Forced-Reauth oder feingranulare IAM-Entscheidungen und darf deshalb nicht in Staging- oder Shared-Dev-Verträgen vorausgesetzt werden
- Workspace-Context-Warnungen erfolgen über lazy `process.emitWarning` statt `console.warn`
- Mainserver-Logs enthalten nur `instanceId`/`workspace_id`, `operation_name`, `request_id`, `trace_id`, Status und abstrahierte Fehlercodes; API-Key, Secret, Token und unredactete Variablen werden nie geloggt
- Die Mainserver-Integration hält dieselbe Fehler- und Logging-Semantik auch intern modular: Credential-, Token-, Transport- und Fachmapping-Module verwenden denselben strukturierten Log-Kontext und denselben Hop-Observability-Vertrag
- IAM-Request-Spans tragen konsistente Diagnoseattribute wie `iam.endpoint`, `iam.instance_id`, `iam.actor_resolution`, `iam.reason_code`, `iam.feature_flags`, `db.schema_guard_result`, `dependency.redis.status` und `dependency.keycloak.status`
- Der Runtime-Doctor- und Migrationspfad emittiert eigene OTEL-Ereignisse für Schema-Guard, Actor-Diagnose und verifizierte Migrationsläufe, damit Betriebsfehler mit `request_id` und `trace_id` korrelierbar bleiben
- Inhalts-Historie nutzt ein eigenes Read-Modell statt Roh-Logs; jede erfolgreiche Erstellung, Aktualisierung und jeder Statuswechsel erzeugt zusätzlich Audit-Ereignisse im bestehenden IAM-Auditpfad. Sichtbare Einträge tragen `origin = studio`, `coverage = studio_mutations` und optional eine idempotente `mutation_ref`; `snapshot_json` bleibt intern. Audit-Payloads für Content-Aktionen enthalten additiv fachliche Capability, primitive Action, Ergebnis, Reason-Code und Korrelationsfelder, ohne bestehende Exportformate zu migrieren.
- Mainserver-History bezeichnet ausschließlich erfolgreiche Studio-Mutationen. Direkte externe Änderungen werden nicht erfunden; fehlgeschlagene oder verweigerte Versuche bleiben im Audit-/Diagnosepfad. Lesen prüft `content.readHistory` mit demselben Instance- und Ownership-Scope wie der Inhalt.
- Plugin-Contributions deklarieren die Historienverantwortung fail-closed als hostgeführt, fachgeführt oder mit stabilem Ausnahmegrund nicht erforderlich. Waste Management behält seine fachliche und technische Historie; alle übrigen bearbeitbaren Content-Plugins verwenden den gemeinsamen Host-Client und die gemeinsame schreibgeschützte UI.
- Hostgeführte Bulk-Actions fuer Content reusen denselben Audit-/Mutation-Backbone: der Host protokolliert nur sichere Metadaten wie Resource-ID, Action-ID, Selection-Mode, Counts und Sort-/Filter-Scope, waehrend die fachliche Mutation und serverseitige Audit-Persistenz in den bestehenden Content-Endpunkten bleibt
- Lokale Incident-Recovery-Deploys erzeugen strukturierte Evidenz unter `artifacts/runtime/deployments/`; enthalten sind Release-Modus, Actor, Workflow, Image-Referenz, Schrittstatus und Stack-Zusammenfassung, jedoch keine Secrets oder PII
- Reguläre Promotes erzeugen in GitHub Actions eigenständige redigierte Artefakte für Imagevertrag, tatsächliche Deploy-Basis, Phasenstatus, Backup, Migration, Bootstrap, Jobstatus, Swarm-Konvergenz, Postconditions, Runtime-Smoke und Digest-Prüfung
- Für alle regulären Studio-Rollouts sind GitHub Actions `Build` und `Promote` der kanonische Kanal gemäß [kanonischem Studio-Rollout](../guides/studio-rollout-process.md): Dev folgt automatisch auf `main`, Staging und Production laufen manuell über ihre geschützten GitHub-Environments. Der Workflow bindet Git-Base/-Head, ausgecheckten Executor-Code sowie einen zu Digest aufgelösten und per OCI-Revision attestierten Image-Ref vor jeder Mutation; ein Wartungsfenster-Verweis ist nicht erforderlich.
- Der automatische Main-zu-Dev-Promote nutzt `migration_mode=auto` und `bootstrap_mode=auto`: Der Commit-Diff entscheidet je One-shot-Job, ob er nötig ist. Ein erforderlicher Job muss mit vollständiger Erfolgsevidenz enden, bevor `studio-dev` auf das neue Image aktualisiert wird; ohne Risiko wird der jeweilige Job nicht ausgeführt. Der Modus ist für Staging und Production nicht zulässig.
- One-shot-Evidenz enthält nur redigierte Job-/Task-ID, Failure-Klasse, Terminalzustand, Exit-Code, Dauer, Cleanup und Recovery-Hinweis. Sie wird auch beim terminalen Jobfehler vor der Stack-Bereinigung persistiert. `.env`, `APP_CONFIG`, Tokens, Task-Messages, vollständige Remote-Logs, SQL-Fehler mit sensitiven Daten und PII bleiben ausgeschlossen. Bei Migration, Bootstrap, Postcondition oder Verifikation wird vor dem App-Deploy fail-closed abgebrochen; automatisches Datenbank-Rollback ist ausgeschlossen.
- Production-One-shots benötigen ein erfolgreiches Artifact eines abgeschlossenen mutierenden Staging-Pfads für exakt dasselbe Digest sowie ein erfolgreiches Backup vor der ersten Mutation. Das Backup bleibt im umgebungsgetrennten MinIO-Bucket; die Evidenz enthält ausschließlich Bucket, Objektpfad, Task-ID und Ergebnis. Zugangsdaten, Dumps und unredigierte Logs bleiben ausgeschlossen.
- Remote-Prechecks für `studio` vergleichen zusätzlich die Live-Service-Spec der App mit dem gerenderten Sollzustand aus dem Deploy-Compose; dabei sind Netzwerke und ingressrelevante Labels eigene Drift-Signale

### Routing-Observability-Vertrag

- `@sva/routing` verwendet einen optional injizierten `RoutingDiagnosticsHook` für client-shared Routing-Entscheidungen.
- Browser-Produktion bleibt ohne expliziten Hook No-op; es entsteht kein implizites Tracking normaler Navigation.
- Client-shared Routing-Dateien importieren kein `@sva/server-runtime`.
- Serverseitige Bindung an den Server-Runtime-Logger erfolgt nur in serverseitigen Routing- und Runtime-Adaptern.
- Guard-Denials, unbekannte Plugin-Guard-Mappings, unbehandelte Handler-Fehler und `405`-Dispatch-Anomalien nutzen einen gemeinsamen Safe-Feldsatz.
- Health-Check-Routen sind explizit vom `routing.handler.method_not_allowed`-Logging ausgenommen.

### Fehlerbehandlung und Resilienz

- Geschützte Studio-API-Antworten und abgefangene Dispatch-Exceptions werden abschließend mit einer identischen `X-Request-Id` korreliert. Der App-Dispatcher protokolliert genau ein operatives Fehlerergebnis mit stabiler Route-Vorlage, Phase, Status und Fehlercode; Audit-Ereignisse bleiben eigenständig.
- Plugin-SDK-Fehler bewahren die Response-Request-ID als nicht-enumerable Metadaten. News-/Event-Savefehler zeigen eine lokalisierte und kopierbare Referenz, die ohne fachliche Fehlermeldung oder Payload auskommt.
- `POST /api/v1/monitoring/client-errors` nimmt ausschließlich authentifizierte, CSRF-geprüfte und eng schema-validierte Browserbeobachtungen an. Der Client sendet nur eine zufällige Ereignis-ID und eine erlaubte Fehlerklasse; es gibt keine persistente Queue. Prozesslokales Rate-Limit und Deduplizierung gelten für die aktuell unterstützte Einzelreplica-Topologie.
- Ein Telemetrie-ACK bestätigt nur die Annahme durch den Handler, nicht die spätere OTEL-/Loki-Zustellung. Bereits mit Request-ID korrelierte API-Fehler werden nicht nochmals als Browserfehler gemeldet.

- OTEL-Init ist in Development fehlertolerant; in Production wird fehlende OTEL-Readiness fail-closed behandelt
- Die Routing-Error-Boundary liefert auch bei unerwarteten Fehlern immer JSON statt HTML-Fallbackseiten
- Redis-Reconnect mit Backoff und Max-Retry Logik
- Auth-Flow mit klaren Redirect-Fehlerpfaden (`auth=error`, `auth=state-expired`)
- Silent Session-Recovery arbeitet ohne Retry-Schleifen und fällt bei Browser-/IdP-Limits deterministisch auf aktiven Login zurück
- Recovery-Pfade wie Silent-Recovery, Session-Hydration, Host-Fallbacks oder degradierte Projektionen gelten diagnostisch nicht automatisch als gesunder Zustand; ein erfolgreicher Workaround darf die zugrunde liegende Fehlerklasse nicht unsichtbar machen
- Fehlende `instanceId` in bestehenden tenantgebundenen Sessions gilt explizit als Defektklasse `session_store_or_session_hydration` mit empfohlener Aktion `erneut_anmelden`, nicht als automatisch reparierbarer Zwischenzustand
- Root-Route nutzt ein zentrales `errorComponent` für unbehandelte Laufzeitfehler mit Retry-Option
- Runtime-Profile verwenden einen verbindlichen Diagnosepfad `pnpm env:doctor:<profil>`; manuelle `psql`-/Browser-Netzwerkdiagnose ist nur Fallback
- Read-only Remote-Diagnostik trennt strikt zwischen Portainer-API als Primaerkanal und `quantum-cli` als Mutations-/Fallback-Kanal
- Mutierende Studio-Kommandos laufen regulär ausschließlich über GitHub Actions `Promote`; lokale Operator-Mutationen sind Incident-Recovery und kein Legacy- oder Parallelstandard
- `studio-dev`, `studio-staging` und `studio` verwenden denselben verbindlichen Deploypfad über ein einmal gebautes, verifiziertes Image-Digest
- Der einzige Main-Workflow `Build` führt `verify:runtime-artifact` aus, baut genau ein App-Image für `linux/amd64` und übergibt dessen Digest an Dev; `pnpm test:release:studio` ist nur eine lokale vollständige Vorprüfung
- `Promote` trennt Vertrauens- und Releasegrenze mit zwei Git-Checkouts: Fehlerklassifikation, Evidenz sowie controllerseitige Remote- und Konvergenzprüfungen stammen aus `${{ github.workflow_sha }}` unter `.promote-controller/`; Image-/Deploy-Contracts, Profile, Diffs, One-shots und Render bleiben im vollständigen `change_head`-Workspace. Der Controller samt eigener Node-Version bleibt auch bei einem fehlgeschlagenen Release-Checkout verfügbar und klassifiziert diesen fail-closed. Nur im Release-Workspace werden Abhängigkeiten installiert; eine selektive Controller-Dateikopie ist ausgeschlossen.
- Der produktionsnahe Releasevertrag klassifiziert Fehler verbindlich in `config`, `image`, `migration`, `bootstrap`, `startup`, `health`, `ingress` und `dependency`; spätere Phasen dürfen frühere Resultate nicht überschreiben
- Die Promote-Modi `run` arbeiten fail-closed: Ohne Environment-Freigabe, erforderliche Staging-Parität, erfolgreiches Backup und bestandene Postconditions startet kein App-Deploy
- Die Promote-Modi `run` arbeiten zusätzlich fail-closed auf Basis dedizierter Swarm-Jobs: Ohne erfolgreiches Backup, erfolgreichen Exit-Code von `migrate` und `bootstrap`, Post-Migration-Assertions und Schema-Guard startet kein App-Rollout
- Der gemeinsame IAM-Datenbank-Verifier läuft nach Goose, nach dem Bootstrap und vor dem App-Prozess; `health/ready` wertet denselben Vertrag mit dem App-Principal erneut aus. Der erwartete Stand wird aus dem Migrationsverzeichnis des unveränderlichen Images bestimmt, während der App-Principal nur die benötigten Spalten `version_id` und `is_applied` des Goose-Ledgers lesen darf.
- Reguläre Studio-Releases arbeiten fail-closed auf dem vom Build erzeugten beziehungsweise in Staging aufgelösten `SVA_IMAGE_DIGEST`; Production akzeptiert nur einen expliziten Digest
- Production-Parität erfordert für mutierende Läufe erfolgreiche mutierende Staging-Evidenz exakt desselben Digests; lokale Root-/Tenant-/OIDC-Smokes sind nur zusätzliche Recovery-Evidenz
- `promote_mode=recovery` ist eine einzelne Production-Ausnahme für die initiale Readiness. Der Modus benötigt einen dokumentierten Grund, ist in Dev und Staging ungültig und lässt sämtliche nachfolgenden Gates einschließlich Staging-Parität, Backup, One-shots, Smoke sowie Digest-/Config-Prüfung blockierend.
- Staging-Parität akzeptiert nur noch Evidence v2 mit kanonischer erfolgreicher Main-E2E-Evidenz für exakt `change_head`. Neue Promote-Evidenz leitet Recovery-Werte direkt aus Modus, Live-Digest und gebundener Config-Revision ab; ein separates Recovery-Contract-Objekt und Legacy-/Shadow-/Disabled-Auswertungen entfallen.
- Der Live-Rollout-Render validiert vor dem intern gekapselten `quantum-cli stacks deploy`, dass `app` die Netzwerke `internal` und `public` sowie die benötigten Traefik-Labels weiterhin enthält; fehlende Einträge blockieren den Rollout fail-fast
- Temp-Job-Stacks für `migrate` und `bootstrap` sind von Live-Rollouts strikt getrennt. Sie nutzen nur `<stack>_internal`, enthalten keinen `app`-Service und dürfen die Live-Spec von `studio_app` nicht mutieren
- Der ebenfalls isolierte `candidate` verzichtet wegen der Nicht-Administrator-Richtlinie des SVA-Portainer-Endpoints mit ausdrücklich akzeptiertem Restrisiko auf `no-new-privileges` und `cap_drop: ALL`. Schreibgeschütztes Dateisystem, ausschließlich internes Netz, keine veröffentlichten Ports oder Host-Volumes und einmalige Ausführung bleiben bestehen. Die Ausnahme betrifft keine anderen Dienste; Diagnose, verbleibende Risiken und Wiederherstellungsbedingung stehen im [Swarm-Betriebsrunbook](../operations/swarm-deployment-runbook.md#akzeptierte-portainer-einschränkung-für-den-candidate).
- Deploy-Reports unterscheiden explizit zwischen `migration`, `bootstrap`, `health`, `verify` und `ingress_consistency`; ein Zustand `app 1/1`, aber externer `502` wird als eigener Drift-/Ingress-Fehler ausgewiesen
- Vor dem kanonischen Docker-Build prüft `verify:runtime-artifact` den finalen Node-Output `apps/sva-studio-react/.output/server/index.mjs` mit Artefakt-Assertions, temporären Migrationen und Health-Probes. `Promote` bindet das veröffentlichte Image anschließend an Digest und OCI-Revision.
- `env:precheck:studio` dokumentiert im lokalen Incident-Recovery-Pfad ergänzend vorhandene Image-Verify-Evidenz; sie ist kein reguläres Promote-Gate
- Laufzeit-Patching im Container ist kein Normalpfad mehr. Wenn `SVA_ENABLE_RUNTIME_RECOVERY_PATCH` nicht explizit gesetzt ist, muss der Container mit dem unveränderten Build-Output start- und health-fähig sein.
- IAM-Cache-Invalidierung folgt Event-first (Postgres NOTIFY) mit TTL/Recompute-Fallback
- Redis-Lookup-, Snapshot-Write- und Recompute-Fehler im Autorisierungspfad enden fail-closed mit HTTP `503` und Fehlercode `database_unavailable`
- Der Authorization-Cache gilt als `degraded`, wenn Redis-Latenz > `50 ms` oder die Recompute-Rate > `20/min` steigt; nach drei Redis-Fehlern wechselt der Zustand auf `failed`
- DSR-Resilienz über asynchrones Export-Statusmodell (`queued|processing|completed|failed`)
- Restore-Sanitization nach Backup-Restore stellt DSGVO-konforme Nachbereinigung sicher
- Mainserver-Delegation arbeitet fail-closed: ohne lokalen Rollencheck, Instanzkontext, Konfiguration oder gültige Credentials wird kein Upstream-Call ausgeführt
- Kategorienverwaltung arbeitet zusätzlich capability- und action-spezifisch fail-closed. Active-only-Auswahl und Management-Sicht teilen weder ihren Response-Vertrag noch ihren UI-Zustand; Create verwendet einen stabilen Idempotenzschlüssel, und Create/Update/Delete werden vom GraphQL-Transport nicht automatisch wiederholt.
- Das Versenden einer News-Push-Benachrichtigung ist mit `news.pushNotification` von `news.create`, `news.update`, `content.publish` und `content.changeStatus` getrennt. UI und Server werten dieses Recht eigenständig aus; bei `pushNotification = true` erfolgt die zusätzliche Prüfung vor jedem Mainserver-Aufruf. Der unmittelbare Push-Parameter ist ausschließlich für sofort veröffentlichte News zulässig; Entwürfe und Veröffentlichungen mit einem Zeitpunkt in der Zukunft werden bereits vor dem Upstream-Aufruf abgewiesen.
- Pagination gegen den Mainserver arbeitet ebenfalls fail-closed: ungültige `page`-/`pageSize`-Eingaben werden auf den kanonischen Vertrag normalisiert, und ohne belastbaren Nachweis für weitere sichtbare Einträge wird `hasNextPage` nicht optimistisch gesetzt
- Technische Entflechtung ist für serverseitige Integrationspfade verbindlich: öffentliche Host-Fassaden bleiben stabil, während Transport-, Cache- und Fachlogik in getrennten internen Modulen liegen und nicht wieder in Sammeldateien zusammengeführt werden
- Der IAM-Acceptance-Runner arbeitet ebenfalls fail-closed: fehlende Env, fehlende Testbenutzer, nicht bereite Dependencies oder unvollständige Laufzeitnachweise beenden den Lauf mit dokumentierten Fehlercodes
- Seine sicherheitsrelevante Reihenfolge bleibt am CLI-Einstieg sichtbar: Keycloak-Preflight, kontrollierter Testdaten-Reset, Readiness, Login/JIT, Organisations-/Membership-Nachweise und UI-Smokes. Laufbezogene Schrittaufzeichnung verhindert Zustandsübernahme zwischen wiederholten Aufrufen; Characterization prüft Exitcode 1 und Secret-Redaction bei Frühfehlern.
- Die öffentliche Waste-Reminder-Konfiguration bleibt fail-closed: Pflichtfelder und explizit gesetzte optionale Felder werden feldweise typisiert validiert, unbekannte oder Secret-förmige Nested-Felder nicht in das normalisierte Objekt übernommen und das Signing-Secret nur über den bestehenden, an eine gültige Konfiguration gebundenen Reader freigegeben.
- Öffentliche Waste-Reminder-Actions bleiben ebenfalls fail-closed: konfigurierte Statusseiten werden ohne Tokenzugriff gerendert, DOI-Aktivierung und Abmeldung laufen über getrennte interne Orchestrierungen und eine Abmeldung erreicht die Mutation erst nach Read, Subscription-Lookup und Signaturprüfung. Tokenformat, Signing-Secret, Redirects und sichtbare Texte bleiben dabei im bestehenden Vertrag.
- Der Gruppen-CRUD arbeitet fail-closed: unbekannte `roleIds`, instanzfremde Gruppen oder fehlerhafte CSRF-/Idempotency-Header erzeugen stabile `invalid_request`-, `forbidden`- oder `csrf_validation_failed`-Antworten
- Die Rechtstext-Verwaltung arbeitet fail-closed: ungültige Statuswechsel, fehlendes `publishedAt` bei `valid` oder nicht reloadbare Neuanlagen liefern stabile `invalid_request`- bzw. `database_unavailable`-Antworten
- Die Inhaltsverwaltung arbeitet fail-closed: ungültiges JSON, fehlendes `publishedAt` bei `published`, nicht erlaubte Rollen oder nicht auflösbare Inhalte liefern stabile `invalid_request`-, `forbidden`- bzw. `not_found`-Antworten
- Geo-Hierarchie-Konflikte werden deterministisch diagnostiziert: `hierarchy_restriction` für wirksame Restriktionen, `instance_scope_mismatch` für Instanzverletzungen und `permission_missing` für fehlende Kandidaten

### Review-Governance fuer Studio-Foundations

- Review prüft bei neuen oder grundlegend überarbeiteten Formular-Flows explizit, ob der RHF-/`zodResolver`-Standard eingehalten wird.
- Review prüft bei HTTP-nahen Frontend-Tests explizit, ob `msw` statt Modul-Mocks verwendet wird.
- Review prüft für geänderte kritische Hotspots explizit, ob eine `fast-check`-Property ergänzt wurde oder eine belastbare Gegenbegründung vorliegt.
- Dokumentierte Ausnahmen bleiben nur zulässig, wenn Governance-Artefakt, Formularinventur und PR-/Arbeitskontext konsistent sind sowie Scope, Risiko und spaeterer Nachzieh-Trigger sichtbar benannt sind.

### Öffentlicher Abfallkalender: Accessibility und Embed-Konzept

- Auswahlfluss, Kalenderansicht und Modal folgen als Mindestziel WCAG 2.1 AA für Tastaturbedienbarkeit, semantische Rollen und sichtbare Fokusführung.
- Die reduzierte Bürgeroberfläche bleibt iFrame-tauglich: kein Studio-Layout, keine Auth-Abhängigkeit, keine versteckten Pflichtinteraktionen außerhalb des sichtbaren Bereichs.
- Export-Aktionen für PDF und iCal bleiben als globale Links außerhalb des Termin-Dialogs erreichbar, damit eingebettete Oberflächen keine Modal-Blockade für Primäraktionen erzeugen.
- Der Termin-Dialog nutzt `role="dialog"` plus `aria-modal="true"` und trägt seinen Titel über `aria-labelledby`.
- Der öffentliche Präferenzspeicher bleibt auf genau einen stabilen Standortschlüssel begrenzt; ungültige Cookies werden verworfen statt heuristisch repariert.

### Waste-Tourstatus und fail-closed Veröffentlichung

- `draft | published | archived` ist der gemeinsame fachliche Vertrag; `active` bleibt nur während der kontrollierten Expand-/Migrate-/Contract-Sequenz eine befristete Datenbankprojektion.
- Ausschließlich `published` darf Public-Waste, PDF, iCal, Reminder, Abdeckungsprüfung, Mainserver-Materialisierung oder die Quellauswahl der Folgejahrübernahme speisen. Unbekannte oder ungültige Statuswerte werden abgewiesen und niemals als veröffentlicht interpretiert.
- Statusänderungen arbeiten auf expliziten IDs und einem expliziten Zielstatus. Die Fachdatenbank sperrt und validiert die vollständige Auswahl, bevor sie atomar schreibt; Teilstände sind nicht zulässig.
- Der Bestands-Backfill bildet `active = true` deterministisch auf `published` und `active = false` auf `draft` ab. `archived` wird nicht aus dem alten Boolean geraten.

### Explizite Waste-Einsätze und Ortsvererbung

- Ein expliziter Einsatz gehört zu einer normalen Tour und besitzt ein Datum, einen optionalen gemeinsamen Hinweis sowie mindestens einen Abholort.
- Abfallfraktionen werden nicht am Einsatz dupliziert, sondern aus der Tourzuordnung übernommen; dadurch verwenden Kalenderansicht, PDF, iCal und Erinnerungen denselben Fraktionsvertrag.

### Date-only-Vertrag und Priorität von Waste-Tourverschiebungen

- Ursprungs- und Zieldatum einer Tourverschiebung sind Fachwerte im Format `YYYY-MM-DD` ohne Uhrzeit oder Zeitzone. Repositories lesen PostgreSQL-`DATE` ausdrücklich als Text und binden Schreibwerte mit `::date`.
- Eine jahresbezogene Ausnahme hat für Tour und konkreten Ursprung Vorrang vor der jährlichen Grundregel. Gleiche Spezifität ist durch partielle Unique-Indizes konkurrenzsicher ausgeschlossen und wird an der HTTP-Grenze als fachlicher `409 Conflict` dargestellt.
- Die gemeinsame Core-Auswahl expandiert jährliche Regeln mit UTC-Date-only-Arithmetik. Prozesszeitzone sowie Sommer- und Winterzeit dürfen das Kalenderdatum nicht verändern.
- Bei öffentlichen Abfragen gilt ein übergeordneter Einsatzort für seine konkreteren Straßen- und Adresskontexte. Die Auflösung erfolgt von der konkreten Auswahl zu ihren Vorfahren, nicht umgekehrt.
- Allgemeine `waste_location_tour_links` bleiben Eigentümer der Wiederholungslogik, sind aber keine Sichtbarkeitsvoraussetzung für explizite Einsätze.

### Fortschreibung 2026-04: IAM-Diagnostik als Cross-Cutting-Konzept

- Der heutige Bestand liefert bereits gute Einzelbausteine für `requestId`, `reason_code`, Schema-Drift und Provisioning-Drift.
- Die zentrale Folgearbeit besteht nicht primär im Sammeln neuer Rohdaten, sondern im Vereinheitlichen dieser Signale zu einem sicheren, öffentlichen Diagnosekern.
- Maßgeblicher Zwischenstand und offene Live-Triage sind in `../reports/iam-diagnostics-analysis-2026-04-19.md` dokumentiert.

### Fortschreibung 2026-04: Kanonische IAM-Projektion und driftblockierter Reconcile

- Read-Modelle für Profil, User-Liste und Rollenansicht werden fachlich aus demselben Projektionskern abgeleitet; UI-Hooks dürfen keinen separaten Identitäts- oder Rollenwahrheitskern aufbauen.
- Ersatzbilder wie leere Rollen, UUID-Anzeigenamen oder `Ausstehend` sind nur zulässig, wenn der kanonische Projektionskern genau diesen Fachzustand liefert.
- `IamHttpError` bleibt bis in die Browser-Schicht mit `classification`, `requestId` und `safeDetails` erhalten; relevante Klassen sind insbesondere `registry_or_provisioning_drift`, `keycloak_reconcile`, `auth_resolution`, `oidc_discovery_or_exchange`, `frontend_state_or_permission_staleness` und `legacy_workaround_or_regression`.
- Reconcile- und Sync-Berichte serialisieren deterministische Abschlusszustände und Aggregationen statt impliziter Erfolgssignale.
- Rollen-Reconcile materialisiert keine tenantlokalen Fachrollen mehr in Keycloak; technische Sonderrollen werden repariert, nicht-technische Keycloak-Rollen werden als Legacy-/Drift-Diagnose ausgewiesen.
- Tenant-Admin-abhängige Mutationen arbeiten fail-closed gegen blockerrelevanten Drift; ein grüner Basis-Health-Status überschreibt diesen Befund nicht.

### Fortschreibung 2026-04: Tenant-IAM-Status als öffentlicher Diagnosekern

- Die Instanz-Detailseite veröffentlicht für Tenant-IAM nur einen sicheren, kuratierten Diagnosekern; tiefe IdP- oder Laufzeitfehler bleiben im OTEL- und Serverlog-Pfad. Der Hook bewahrt strukturierte `IamHttpError` einschließlich Status, Code, Request-ID und sicheren Details für Detail-Laden, Preflight und Planung. Er deutet Datenbank- oder unbekannte Fehler nicht in Keycloak-Verfügbarkeit um.
- Die lokalen RHF-/Zod-Formulare für Anlage, Einstellungen und Einladungsvorlage verwenden Studio-Fehlerübersichten und Feldverknüpfungen. Vorlagen-Save/Reset baut den Request aus dem gespeicherten Instanzsnapshot und der Vorlagenrevision auf; der Settings-Draft bleibt unabhängig. Eine gemeinsame lokale Savesperre verhindert konkurrierende Requests. Fehler und Reauth ohne Seitenwechsel erhalten Entwurf und Secrets; erst ein erfolgreicher Settings-Save entfernt neue Secret-Eingaben. Es gibt keine zusätzliche Browser-Persistenz.
- Access-Probe- und Reconcile-Befunde nutzen stabile Fehlercodes wie `tenant_admin_client_not_configured`, `tenant_admin_client_secret_missing`, `IDP_FORBIDDEN` und `IDP_UNAVAILABLE`, damit UI, Runbook und Audit auf demselben Vokabular arbeiten.
- Die Access-Probe wird nie automatisch beim Seitenladen ausgeführt, um unnötige IdP-Last, irreführende Zeitpunktevidenz und verdeckte Schreibnebenwirkungen zu vermeiden.
- `seedIamBaseline` rekonstruiert ausschließlich `Core + zugewiesene Module` und erzeugt keine Rollenmitgliedschaften für den ausführenden Benutzer.

### Fortschreibung 2026-09: Negative Evidenz und Least Privilege

- `missing` setzt eine erfolgreiche, kausal zugeordnete Abfrage mit
  nachgewiesener Lesesicht voraus. `FORBIDDEN`, `UNAVAILABLE`,
  `MISCONFIGURED`, `UNKNOWN` und eine mehrdeutige leere Antwort dürfen nicht in
  `missing` umgedeutet werden.
- Tenant-IAM-Diagnosen tragen die logische Serviceidentität
  `sva-studio-tenant-iam`; Provisioning-Snapshots tragen
  `sva-studio-provisioner`. Tokens, Secrets und rohe Keycloak-Antworten bleiben
  aus Diagnosepayload und Audit ausgeschlossen.
- Der Rollenabgleich für Tenant-IAM ist ein exakter Sollvertrag: benötigte
  Leserechte werden ergänzt, das nicht erlaubte `manage-clients` wird explizit
  entzogen. Hinzufügen erfolgt vor Entzug, damit die Lesefähigkeit während der
  Migration erhalten bleibt.
- Wenn Keycloak den eingebauten Scope `kc-admin-api` bereitstellt, weist der
  bestätigte Provisionierungsabgleich ihn dem zugeordneten Tenant-Admin-Client
  als Standard-Scope zu und liest die Zuweisung zurück. Der Scope liefert die
  für die Admin REST API erforderliche Audience des Ziel-Realms.
- Nach dem Secret-Abgleich prüft der Worker bei neuen Realms mit technischem
  Tenant-Admin-Client den lesenden Admin-REST-Zugriff über dessen eigenen
  Service-Account. Der Provisionierungslauf wird erst bei `ready` erfolgreich
  abgeschlossen. Details stehen in der
  [Instanz-Provisionierung](../operations/instance-keycloak-provisioning.md#rollen--und-rechte-modell).

### Build-, Test- und Cache-Konzept der Frontend-App

- `apps/sva-studio-react` nutzt dedizierte Nx-Executor für Vite (`build`, `serve`, `preview`), Vitest (`test:unit`, `test:unit:ui`, `test:unit:routes`, `test:unit:hooks`, `test:unit:server`, `test:coverage`) und Playwright (`test:e2e`)
- `apps/sva-studio-react:verify:runtime-artifact` ist der verbindliche Final-Artifact-Check nach dem Build; er validiert den finalen `.output/server/**`-Vertrag gegen echte Health-Probes und klassifiziert Fehler als `artifact-contract-failed`, `dependency-failed`, `runtime-start-failed` oder `http-dispatch-failed`
- Cache-relevante Frontend-Konfigurationen werden über `frontendTooling` in `nx.json` explizit modelliert
- Environment-Einflüsse mit Build-/Serve-/E2E-Relevanz (`CODECOV_TOKEN`, `TSS_DEV_SERVER`, `CI`) werden explizit in die Nx-Hash-Bildung aufgenommen
- Pre-Build-Checks für i18n und Account-UI-Foundation bleiben als separate Nx-Targets vor dem App-Build erzwungen
- Die App-Unit-Tests erzwingen wegen Node-25-/`jsdom`-Instabilitäten einen einzelnen Vitest-Worker im Thread-Pool
- Der PR-Unit-Pfad darf bei isolierten App-Änderungen gezielt nur die betroffenen App-Slices ausführen; gemischte oder unklare Änderungen fallen bewusst auf das aggregierte `test:unit`-Target zurück
- Die verbleibenden PR-Unit-Projekte laufen in vier deterministischen Jobs. Weil die PR-CI die App in eigenen App-Unit-Jobs ausführt, verteilen sich die übrigen Projekte sortiert reihum auf alle vier Runner; ohne separate App-Jobs bleibt Shard 1 der App vorbehalten und die übrigen Projekte verteilen sich auf drei Runner. Gate und Aggregator berechnen die Verteilung mit derselben Auswahlfunktion; das Gate liest den App-Ausführungsmodus aus `CI_UNIT_APP_SEPARATE`, der Aggregator aus den erwarteten `unit-app-*`-Shards. Der Modus wird nicht als eigenes Evidenzfeld verglichen; eine Abweichung fällt über die dann unterschiedliche Projektverteilung auf, und `Unit` schlägt geschlossen fehl. Bei einem leeren Restplan sind beide Verteilungen identisch, sodass eine Abweichung dort folgenlos bleibt. Bestehende Nx-Targets und Cache-Verträge bleiben erhalten. Der stabile Required Check `Unit` validiert alle Shards gegen denselben Scope-Plan und die exakte disjunkte Projektmenge; Matrix-Fail-fast und pro Run/Shards stabile Artefaktnamen erhalten Fehler- und Teilwiederholungssemantik. Details: [Testing und Coverage](../development/testing-coverage.md#parallele-unit--und-coverage-ausführung).

### Studio-UI-Boundary und Design-System-Kapselung

- `@sva/studio-ui-react` ist der gemeinsame Kapselungspunkt für shadcn-/Radix-Primitives, semantische Design-Tokens und wiederverwendbare Studio-Komponenten.
- Host-Seiten und Plugin-Custom-Views verwenden dieselben Page-, Form-, State-, Table- und Action-Primitives, damit Accessibility, Fokusverhalten, Fehlermeldungen und visuelle Varianten nicht pro Fachpaket auseinanderlaufen.
- Fachplugins dürfen Domain-Wrapper bauen, wenn diese Studio-Primitives komponieren und keine eigenen visuellen Varianten, ARIA-Semantik oder Token-Schicht neu definieren.
- Spezialcontrols wie Rich-Text, Upload, Medienauswahl, Farbe und Geo-Auswahl werden erst bei nachgewiesenem pluginübergreifendem Bedarf in die gemeinsame UI-Basis aufgenommen; vorher bleiben sie bewusst fachnah und schmal.
- Enforcement erfolgt über Nx-`depConstraints`, ESLint-Importverbote und den CI-Check `pnpm check:plugin-ui-boundary`.
- Das IAM-Acceptance-Gate ist bewusst ein separates Nx-Target ohne PR-CI-Zwang, weil es reale Laufzeitabhängigkeiten gegen eine dedizierte Testumgebung prüft

### Redaktionelle Neuanlage und Fehlerdarstellung

- Die sieben redaktionellen Create-Seiten gewichten Titel und Kernaufgabe vor optionalen Ergänzungen. Der bestehende UI-Seitenrahmen hält ihre Speicheraktion beim Scrollen erreichbar; Edit und generische Inhalte behalten ihre Darstellung. Eine feste verantwortliche Identität erscheint kompakt, mehrere Identitäten bleiben auswählbar.
- Neue Orte und Veranstaltungen starten verborgen. Die fachlichen Plugins leiten Speicherwirkung, bedingte Push- und Umfrage-Ergebnisoptionen aus ihren vorhandenen Verträgen ab; es entstehen keine neuen Statuswerte. Ausblenden von Ergänzungen löscht keine Eingaben.

- Create-Onepager verwenden dieselben Feld- und Speicherverträge wie die tabbasierte Bearbeitung. Geschlossene Zusatzbereiche erhalten Eingaben; betroffene Bereiche werden vor dem Fehlerfokus geöffnet. Abschnittssprünge bleiben lokal und führen zu sichtbaren Überschriften beziehungsweise Klapptriggern.
- Hilfen, Fehler und zustandsabhängige Speicherhinweise kommen aus den de/en-Ressourcen des zuständigen Plugins. Neue Texte erklären ausschließlich belegte Wirkungen; Datum, Sichtbarkeit und Fachstatus werden nicht pauschal mit Veröffentlichung gleichgesetzt.
- Bestehende Fehler-, Retry- und Teilerfolgszustände bleiben erhalten; die Layoutmigration begründet keine allgemeine Fehlerbehandlungs- oder Recovery-Sanierung. Die acht Create-Editoren verwenden die gemeinsame wertfreie UI-Anbindung für den Host-Verlassensschutz: Pfadwechsel erfordern bei Änderungen eine Bestätigung, lokale Abschnittssprünge und das Öffnen des Medienpickers bleiben unbehelligt. Reload/Schließen nutzt den nativen Browserdialog. Eine erneute Router-Ladephase derselben URL, etwa nach abgebrochenem Browser-Zurück, entfernt den bestehenden Editor nicht zugunsten des Shell-Ladeskeletts. Der Guard bleibt während eines laufenden Saves aktiv; nur die bestätigte erfasste Revision darf den lokalen Dirty-Ausgangspunkt zurücksetzen. Spätere Eingaben bleiben auch beim Medien-Retry geschützt. Bestätigte Inhalts-IDs verhindern doppelte Anlage, auch wenn die Weiterleitung scheitert. Eine Wiederherstellungsgarantie für ungespeicherte Eingaben entsteht nicht.

### TypeScript-, Bundler- und Node-ESM-Vertrag

- Das Monorepo nutzt `moduleResolution: "Bundler"` für produktive Dev-Tooling-Pfade mit Vite, `tsx` und Vitest
- Diese Bundler-Auflösung ist bewusst nicht identisch mit der Laufzeitauflösung von Node-ESM für gebaute `dist/*.js`-Packages
- Serverseitig direkt von Node geladene Workspace-Packages müssen deshalb ESM-strikte relative Runtime-Imports mit expliziter Laufzeitendung (`.js`) verwenden
- Runtime-Imports auf andere Workspace-Packages bleiben nur dann gültig, wenn die jeweilige Dependency im lokalen `package.json` des importierenden Packages deklariert ist
- Der technische Schutz gegen Drift liegt im zentralen Guard `pnpm check:server-runtime`, der statische Source-Prüfung und `dist`-Smoke-Imports kombiniert
- `pnpm test:types` gilt dadurch zugleich als Typ- und Node-ESM-Kompatibilitäts-Gate für die serverseitigen Workspace-Packages und aggregiert die vorhandenen `test:types`-/`typecheck`-Targets workspaceweit

### i18n und Accessibility

- Core- und Plugin-UI-Texte werden über gemeinsame i18n-Ressourcen aufgelöst; Plugin-Namespaces folgen der Konvention `<pluginId>.*`
- Plugin-beigestellte registrierte Host-Identifier folgen einem einheitlichen Namespace-Modell:
  - `contentType` im Format `<pluginId>.<name>`
  - plugin-spezifische Admin-Ressourcen-IDs im Format `<pluginId>.<name>`
  - plugin-spezifische Audit-Event-Typen im Format `<pluginId>.<name>`
- Die technische Ownership liegt bei `PluginDefinition.id`; Plugins dürfen keine fremden oder reservierten Core-Namespaces wie `content`, `iam`, `admin` oder `core` belegen
- Core-Identifier wie `generic`, `legal` oder hosteigene Admin-Ressourcen wie `content` bleiben ausdrücklich außerhalb dieser Plugin-Namespace-Pflicht
- A11y wird pro Review/Template eingefordert, aber noch nicht zentral automatisiert
- Rollen-Statusindikatoren in `/admin/roles` verwenden i18n-Labels für `synced`, `pending` und `failed`
- Retry- und Reconcile-Aktionen bleiben über semantische Buttons und Testabdeckung tastatur- und screenreader-freundlich prüfbar
- Die neue `/content`-Verwaltung verwendet ausschließlich bestehende `shadcn/ui`-Kompositionen und orientiert sich visuell an vorhandenen Admin-Tabellen statt eine parallele Tabellenbasis einzuführen
- Plugin-Ansichten folgen denselben Shell-Konventionen für Fokus, Breadcrumbs, `document.title`, Heading-Hierarchie und `aria-live`-Feedback wie Core-Ansichten
- CRUD-artige Admin-Ressourcen folgen einer einheitlichen Navigationskonvention:
  - Liste unter `/admin/<resource>`
  - Erstellungsansicht unter `/admin/<resource>/new`
  - Detail- und Bearbeitungsansicht unter `/admin/<resource>/$id`
- Create- und Edit-Flows dieser Ressourcen werden nicht über lokalen Dialog-State der Listenansicht gesteuert; Listenaktionen navigieren immer auf die kanonische Zielroute
- Die technische Quelle dieser Navigationskonvention ist ein deklarativer Admin-Ressourcenvertrag im SDK; Packages liefern nur Bindings und Guard-Referenzen, keine eigene Admin-Shell oder abweichende Top-Level-Pfade
- Legacy-Einstiege dürfen nur als explizite Host-Aliase bestehen bleiben; für die Inhaltsverwaltung redirectet der Host `/content*` kontrolliert auf `/admin/content*`

### UI-Theming, Design-Tokens und Shell-Verhalten

- Die Shell verwendet semantische CSS-Tokens (`background`, `foreground`, `card`, `sidebar`, `primary`, `border`, `ring`, `destructive`) statt direkter Tailwind-Farbwerte
- Das Default-Light-Theme ist aktuell als KERN-2-nahe blau-graue Foundation umgesetzt; die grüne Linie bleibt als separate Instanzvariante `sva-forest` erhalten
- Light- und Dark-Mode werden über denselben Token-Satz aufgelöst; der aktive Modus wird im Frontend per `ThemeProvider` auf das Dokument angewendet
- Der initiale Theme-Modus wird zusätzlich schon im Root-Dokument per Bootstrap-Skript gesetzt, damit die Shell vor der Hydration nicht erst im Fallback-Farbschema rendert
- Theme-Varianten sind instanzfähig vorbereitet: `instanceId` kann eine Theme-Auswahl beeinflussen, ohne die Shell-Komponenten selbst zu verzweigen
- `@kern-ux/native` dient in Phase 1 nur als gebündelte Font-Quelle (`Fira Sans`), nicht als globaler CSS-Reset oder konkurrierende Komponentenlaufzeit
- Mobile Navigation nutzt ein zugängliches Drawer-/`Sheet`-Muster statt projektspezifischer Spezialinteraktionen
- Das überarbeitete Designsystem wird im bestehenden RGB-Tokenpfad und `@sva/studio-ui-react` umgesetzt; News nutzt gemeinsame Detail-Tabs mit optionaler Intent-Vorladung, ohne fachliche Speicherverträge zu verlagern
- `/ui-patterns` ist eine geschützte Host-Route für lokale Vite-Entwicklung und die Dev-Runtime. Der Server entscheidet anhand von `SVA_DEPLOYMENT_ENVIRONMENT` über die Registrierung und übermittelt die Entscheidung beim SSR an den Browser-Router. Staging und Production liefern für den Direktaufruf 404. Beispiele kombinieren produktive UI-Bausteine mit synthetischen Daten und lokalen Bedienzuständen. [Studio-Muster](../development/README.md#klickbare-studio-muster)
- Ohne gespeicherte Präferenz gelten Drawer unter 1024 px, Rail ab 1024 px und Sidebar ab 1280 px. Bestehende Collapse-Werte bleiben erhalten; automatische Breitenwechsel persistieren keine Präferenz
- Kollabierte Untermenüs bleiben als vorhandene zugängliche Flyouts erhalten. Der Organisationswechsel liegt ausschließlich im Kontomenü; neben der globalen Suche wird keine zweite Kontextauswahl angezeigt. Das Suchfeld hält am Desktop zusätzlichen Abstand zur Sidebar-Steuerung; sein zugänglich beschrifteter Submit-Button liegt optisch innerhalb der Suchfeld-Umrandung. Organisationsauswahl und Kontomenü verwenden eindeutige Control-IDs; Seitenköpfe richten sich nach tatsächlicher Inhaltsbreite

### Review-Governance

- Proposal-Reviews werden über einen dedizierten Proposal-Orchestrator konsolidiert
- PR- und Code-Reviews werden über einen separaten PR-Orchestrator konsolidiert
- Spezialisierte Review-Agents decken ergänzend Testqualität, i18n/Content, User Journey & Usability und Performance ab
- Relevante Bot-Kommentare von `Copilot` und `chatgpt-codex-connector[bot]` werden im normalen GitHub-Review-Prozess fachlich geprüft und nachvollziehbar abgeschlossen
- Zentrale und kritische Module werden zusätzlich über ein eigenes Komplexitäts-Gate mit Ticketpflicht überwacht
- Das Modulregister und die Schwellwerte liegen versioniert unter `tooling/quality/complexity-policy.json`
- Bekannte Überschreitungen bleiben nur dann zulässig, wenn sie in `trackedFindings` mit Refactoring-Ticket hinterlegt sind
- Das Register enthält nur aktuell gemessene Überschreitungen; nach einem Refactoring entfallen verwaiste `fileLines`-Einträge, während andere aktuelle Metriken getrennt getrackt bleiben
- Bei modularem IAM-Refactoring wird Restschuld am tatsächlichen Kernmodul (`core.ts` oder feingranulare Teilbausteine) und nicht am historischen Fassadenpfad dokumentiert
- Kritische Coverage-Hotspots werden in `tooling/testing/coverage-policy.json` als `hotspotFloors` geführt
- Gewöhnliche CI-Helfer werden im PR-Pfad über `tooling-testing` und affected abgesichert; zentrale `ci-gates-pr/main-shadow.yml`-Workflows und explizite Root-Konfigurationen behalten ihre konservative Voll-Coverage-/Quality-Eskalation gemäß `pr-scope`.
- Normative Accessibility und heuristische Nutzersicht sind bewusst getrennt:
  - `ux-accessibility.agent.md` für WCAG/BITV, Fokus, Tastatur und Screenreader
  - `user-journey-usability.agent.md` für Friktion, Verständlichkeit und Aufgabenbewältigung
- i18n/harte Strings werden als eigener Governance-Strang behandelt und nicht nur implizit im Code-Review geprüft
- Konflikte zwischen Review-Perspektiven werden auf Orchestrator-Ebene explizit gemacht, die Entscheidung bleibt beim Menschen

### Package-Boundaries und Runtime-Imports

- Neue Fachlogik wird direkt im Zielpackage umgesetzt: `@sva/auth-runtime`, `@sva/iam-core`, `@sva/iam-admin`, `@sva/iam-governance`, `@sva/instance-registry`, `@sva/data-client`, `@sva/data-repositories`, `@sva/plugin-sdk` oder `@sva/server-runtime`.
- Alte Sammelpackages begruenden keine neue fachliche Ownership; die fruehere Sammelfassade `@sva/sdk` ist aus dem aktiven Workspace entfernt.
- Nx-`depConstraints` und ESLint-Importverbote verhindern Rückfälle auf alte Sammelimporte in produktiven Consumer-Pfaden.
- Serverseitig von Node geladene Workspace-Packages verwenden explizite `.js`-Endungen für relative Runtime-Imports und bestehen `check:runtime`.
- Runtime-Imports auf andere Workspace-Packages stehen im lokalen `package.json` unter `dependencies`.

### Job-Fortschritt und Persistenzlast

- Strukturierter Laufzeitfortschritt bleibt ein generischer Host-Vertrag und wird über `StudioJobProgress` plus optionale `details` transportiert.
- Fachplugins dürfen zusätzliche Kurzsichtdaten wie `processedRows` und `totalRows` melden, müssen diese aber über denselben zentralen Jobstore und dieselben Host-Endpunkte veröffentlichen.
- Für zeilenreiche Importpfade werden Progress-Events blockweise persistiert und zusätzlich an fachlichen Phasenwechseln geschrieben; zeilenfeine Persistenz pro Datensatz ist kein Default.
- UI-Polling darf für explizit laufende Fachfälle enger takten als die generische Historienansicht, solange nur aktive Jobs betroffen sind.

### UI-Shell, Responsivität und Skeleton UX

- Die Root-Shell trennt die Bereiche Kopfzeile, Seitenleiste und Hauptinhalt explizit
- Ein Skip-Link ermöglicht direkten Sprung in den Contentbereich (`#main-content`)
- Skeleton-Zustände werden konsistent über alle drei Kernbereiche bereitgestellt
- Mobile-first Layout: Sidebar bleibt auf kleinen Viewports nutzbar, auf großen Viewports als feste Seitenleiste
- Das private SSR-Dokument rendert die Seitenleiste nach Prüfung von Sitzung, aktivem Organisationskontext und effektiven Rechten über die vorhandenen IAM-Handler. Beim Start des Browsers bleibt diese Navigation nur für den bestätigten Kontext sichtbar. Die regulären API-Prüfungen gelten unabhängig vom Menü.
- Das vor dem ersten Render ausgeführte Layout-Skript übernimmt die gespeicherte Seitenleistenbreite. Ohne gespeicherte Präferenz wählt CSS die kompakte oder ausgeklappte Darstellung passend zum Viewport.
- TanStack Router lädt asynchrone Studio-Seitenmodule vor der Hydrierung. Das bereits gerenderte Dokument bleibt dabei sichtbar. Ausstehende Fachdaten zeigen ihren Ladezustand im eigenen Seitenbereich.
- Im ausgeklappten Seitenleistenkopf steht der Tenantname groß vor dem kleineren App-Namen. Lange Tenantnamen verwenden Wortumbruch und die native automatische Silbentrennung der Oberflächensprache; überlange Einzelwörter können zusätzlich innerhalb des Wortes umbrechen; ohne Tenantname bleibt der App-Name der Titel.
- Am unteren Ende jeder Studio-Seite wird ein kompakter Runtime-Health-Indikator mit Polling für Postgres, Redis, Keycloak und den Autorisierungs-Cache angezeigt; ein Fehler beim Polling degradiert nur die Anzeige, nicht die restliche Shell

Referenzen:

- `packages/auth-runtime/src/runtime-routes.ts`
- `packages/auth-runtime/src/index.server.ts`
- `packages/iam-core/src/index.ts`
- `packages/iam-admin/src/index.ts`
- `packages/iam-governance/src/index.ts`
- `packages/instance-registry/src/index.ts`
- `packages/iam-core/src/authorization-engine.ts`
- `packages/server-runtime/src/index.ts`
- `packages/monitoring-client/src/otel.server.ts`
- `docs/adr/ADR-014-postgres-notify-cache-invalidierung.md`
- `docs/architecture/iam-service-architektur.md`
- `docs/architecture/iam-datenklassifizierung.md`
- `docs/development/complexity-quality-governance.md`
- `docs/development/iam-server-modularization.md`
- `docs/development/runtime-profile-betrieb.md`
- `docs/development/review-agent-governance.md`
- `docs/development/server-package-runtime-guards.md`
- `docs/development/iam-schluesselmanagement-strategie.md`
- `docs/governance/iam-governance-runbook.md`
- `docs/governance/iam-governance-freigabematrix.md`
- `docs/operations/iam-data-subject-rights-runbook.md`
- `docs/reference/iam-authorization-api-contract.md`
- `docs/reference/iam-service-api-dokumentation.md`
- `docs/operations/swarm-deployment-runbook.md`
- `apps/sva-studio-react/src/routes/__root.tsx`
- `apps/sva-studio-react/src/components/AppShell.tsx`
- `apps/sva-studio-react/src/providers/theme-provider.tsx`
- `apps/sva-studio-react/src/lib/theme.ts`
- `docs/development/ui-shell-theming.md`

### Ergänzung 2026-03: AuthProvider-Pattern und Permission-Checking

- Identitäts-/Session-Refresh, Browser-Refetch des effektiven Access-Snapshots und Session-Widerruf sind getrennte Operationen. Dieser Vertrag stellt keinen manuellen Permission-Cache-Reset bereit.
- `UiAccessRequirement` und `EffectiveAccessSnapshot` liegen framework-agnostisch in `@sva/iam-core`; React bindet sie ausschließlich im Host.
- Plattform- und Tenant-Scope sind diskriminiert. Tenant-Entscheidungen kombinieren vollständig qualifizierte Actions mit einem additiven Modul-Gate; technische Plattformrollen dürfen nicht als Tenant-Permission-Ersatz dienen.
- Ressourcenbezogene `own`-, Organisations- oder Geo-Rechte benötigen eine passende serverautoritativ gelieferte Capability. Globale Action-Mitgliedschaft allein gibt keine Datensatzmutation frei.
- Plugin-Actions, Navigation, Routen und Admin-Ressourcen deklarieren Access-Anforderungen. Der Host veröffentlicht daraus einen aufgelösten Session-Snapshot; Plugin-UI führt keinen eigenen Auth-Read aus.
- Verknüpfte Plugin-Beiträge werden vor Snapshot-Veröffentlichung gegen denselben Access-Vertrag geprüft: Jede Action und jede damit oder mit einem Server-Handler verknüpfte Route beziehungsweise Navigation benötigt eine explizite vollständige Anforderung; Action-Werte besitzen Mengen-Semantik, während Modus, Modul und Ressourcen-Kontext übereinstimmen müssen.
- Statische `resourceCapability`-Felder in Plugin-Deskriptoren werden vor Snapshot-Veröffentlichung abgewiesen. Ressourcenbezogene Evidenz stammt ausschließlich aus einem Host-Resolver, der validierten Request-Kontext und autoritative Fachdaten auswertet, und wird getrennt von der Plugin-Anforderung an den zentralen Evaluator übergeben.
- Die Lifecycle-Service-Token-Boundary verwendet `instance.pluginLifecycle.read` für das Readiness-Modell sowie getrennte Actions für `provision`, `readiness`, `reconcile`, `suspend` und `reactivate`. Die validierte Operation bestimmt die erforderliche Action; eine Lifecycle-Action deckt keine andere Operation ab.

- `AuthProvider` kapselt Session-Status zentral in der Root-Shell.
- UI-Bausteine konsumieren Auth-Daten ausschließlich über `useAuth()`.
- Route-Guards (`createProtectedRoute`, `createAdminRoute`) erzwingen Auth/Rollenprüfung vor Seitenrendering.
- Bei `403` in IAM-Hooks wird `invalidatePermissions()` ausgelöst, um Session-/Rollenkontext konsistent zu halten.

### Ergänzung 2026-03: CSRF-Strategie in IAM-v1

- Alle mutierenden IAM-Endpunkte prüfen serverseitig den Header `X-Requested-With: XMLHttpRequest`.
- Client-Hooks setzen den Header standardisiert über gemeinsame API-Utilities.
- Fehlercode bei Verstoß: `csrf_validation_failed`.

### Ergänzung 2026-03: Organisationsverwaltung und Org-Kontext

- Organisationspfade bleiben strikt instanzzentriert; `instanceId` ist führend, `activeOrganizationId` ist daraus abgeleiteter Session-Fachkontext.
- `GET/PUT /api/v1/iam/me/context` bilden den kanonischen Session-Contract; requestbasierte Org-Overrides sind im ersten Schnitt ausgeschlossen.
- Organisationsmutationen und Kontextwechsel folgen denselben CSRF-, Audit- und Logger-Leitplanken wie übrige IAM-v1-Schreibpfade.
- Browserseitige Kontext-Reads warten auf bereits laufende Organisationswechsel und lesen anschließend frisch; sie übernehmen keine vor dem Wechsel gestartete Singleflight-Antwort. Ein neuer Wechsel beendet die Ladephase älterer Reads, während Sequenz- und Identitätsprüfung weiterhin deren verspätete Ergebnisse verwerfen.
- Der Org-Switcher nutzt i18n-Keys für Label, Status und Fehlerzustände und kündigt Wechsel über `aria-live="polite"` an.
- Fehlercodes wie `invalid_organization_id`, `organization_inactive` und `csrf_validation_failed` bleiben stabil, damit UI, Audit und Betriebsanalyse konsistent korrelieren können.
- Organisations-Read-Models liefern Parent-, Typ-, Policy- und Zählerdaten serverseitig aus einem lesefähigen Modell, um N+1-Abfragen in der UI zu vermeiden.

### Ergänzung 2026-06: Strukturierte Permissions und Allow-only-Vererbung

- `iam.permissions` bleibt rückwärtskompatibel über `permission_key`, nutzt im Read-/Compute-Pfad aber strukturierte Felder (`action`, `resource_type`, `resource_id`, `scope`) als kanonisches Modell.
- Org-bezogene Vererbung wird nur innerhalb derselben `instanceId` ausgewertet; Parent-Scopes werden über die `hierarchy_path` des aktiven Zielkontexts gelesen.
- Effektive Permissions sind Allow-Grants; fehlende oder unpassende Allows bleiben fail-closed.
- Scope-Daten für Geo, Acting-As und Restriktionen werden in effektive Permissions übernommen und im Snapshot mitgeführt.
- Der Kompatibilitätspfad liest fehlende strukturierte Felder deterministisch aus `permission_key`, bis alle relevanten Alt-Daten migriert sind.

### Ergänzung 2026-04: Plugin-spezifische Permissions

- Produktive Fachplugins deklarieren eigene Rechtefamilien über `PluginDefinition.permissions`; die Permission-ID folgt `<pluginId>.<actionName>`.
- `content.*` bleibt ein Core-/Legacy-Content-Vertrag und darf nicht mehr als produktiver Guard für Fachplugins verwendet werden.
- Build-time-Validierung verhindert reservierte Plugin-Namespaces, doppelte Permission-IDs, fremde Namespace-Referenzen und nicht registrierte Guards.
- GenericItem-Fachplugins deklarieren zusätzlich ihren exakten Mainserver-`genericType`; die Registry weist leere oder doppelt beanspruchte Diskriminatoren fail-fast zurück. Ein separates, server-sicheres Ownership-Modul teilt dieselbe kanonische Deklaration mit dem Content-Type-Beitrag und verhindert, dass Serverpfade dafür Browser-Plugin-Entrypoints laden.
- Host-Bindings für Mainserver-Inhaltstypen stehen an genau einer Stelle: `apps/sva-studio-react/src/lib/mainserver-content-bindings.ts`. Die Tabelle ergänzt den SDK-`contentType` nur um Host-Fakten: REST-Segment unter `/api/v1/mainserver/`, Lese-Action, Upstream-Suchmodell, organisationsoptionale Lesegrants und deklarierte Payload-Filter. `MainserverContentType`, sichtbare Standardtypen, Projektions- und Mutations-Unions, Segmentauflösung, Such-Routing, Lese-Actions sowie die SQL-Payload-Filter (`payload_json ->> $key`) werden daraus abgeleitet; neue Listen und `switch`-Blöcke über diese Typen sind nicht zulässig, und Lese-Actions werden nicht per String-Konvention (`split('.')[0] + '.read'`) abgeleitet. Create- und Update-Actions folgen weiterhin der SDK-Konvention `<pluginId>.create` bzw. `<pluginId>.update`. Bei jedem Konfigurationsdurchlauf prüft der Host die Tabelle gegen die SDK-Registry (fail-fast): Lese-Actions müssen `studioContentType.requiredReadAction` entsprechen, und jeder Inhaltstyp mit `mainserverGenericType` braucht ein GenericItem-Binding. Anschließend konfiguriert er `@sva/auth-runtime` über `configureContentTypeAuthorization`, weil das Paket die App-Tabelle wegen der Modulgrenzen nicht importieren darf. Ohne diese Konfiguration lehnt `@sva/auth-runtime` Leseprüfungen ab (fail-closed), statt auf `content.read` zurückzufallen ([ADR-072](../adr/ADR-072-host-injizierte-lese-actions-fuer-mainserver-inhaltstypen.md)). Eine Abweichung zwischen Tabelle und Registry lässt jeden Durchlauf fehlschlagen und wird einmal pro Prozess protokolliert; weil der Registry-Snapshot zur Build-Zeit entsteht, sichert vor allem der Unit-Test gegen den echten Katalog ab. Die Registry-Prüfung umfasst außerdem die Payload-Filter: Jeder Filter muss als `contentUi.hostContentList.searchParams` des Plugins im gleichen Format deklariert sein. `@sva/sva-mainserver` führt seine Inhaltstypen ebenfalls an genau einer Stelle (`src/projection-content-types.ts`: Upstream-Sammlung, Ownership-Unterstützung `transfer`/`display`, projizierte Payload-Felder). Projektions-Unions, GraphQL-Listendefinitionen (eine je Upstream-Sammlung) und der Ownership-Vertrag leiten sich daraus ab; ob ein GenericItem zu einem Inhaltstyp gehört, entscheidet die Generic-Type-Registry der Plugins, die der Host auch an die Ownership-Routen übergibt. Die Ownership-Mengen in App-Server und Client lesen dieselbe Tabelle. Ein Unit-Test prüft die App-Tabelle gegen die Adapter-Tabelle in beide Richtungen, einschließlich GenericItem-Zuordnung und Payload-Feldern; nur Touren und statische Seiten sind reine Host-Typen. Damit fällt auch ein Mainserver-Typ mit eigenem Upstream-Modell ohne Binding auf ([#2466](https://github.com/smart-village-solutions/sva-studio/issues/2466)). Ein neuer Mainserver-Inhaltstyp braucht einen Eintrag in beiden Tabellen plus die typisierten Loader, die der Compiler über `MainserverContentType` einfordert.
- IAM speichert Plugin-Rechte als normale strukturierte Permissions mit `action` und `resourceType` aus dem Plugin-Namespace, zum Beispiel `news.update` und `news`.
- Navigation, Routing und Server-Fassaden prüfen dieselbe plugin-spezifische Permission; UI-Gates sind Komfort- und Transparenzschicht, die serverseitige Autorisierung bleibt maßgeblich.
- Die Rollenverwaltung gruppiert Plugin-Rechte fachlich, nutzt aber weiterhin den bestehenden Rollen-Permission-Vertrag.

### Ergänzung 2026-03: Gruppen und Geo-Provenance im IAM

- `EffectivePermission` erweitert die bisherige Rollentransparenz um `sourceGroupIds`; Clients erhalten damit direkte und gruppenvermittelte Herkunft ohne Zusatz-Queries.
- `MePermissionsResponse.provenance` fasst verdichtet zusammen, ob gruppenvermittelte Rechte oder Geo-Vererbung im aktuellen Snapshot enthalten sind.
- `AuthorizeResponse.provenance` benennt bei Hierarchieentscheidungen die wirksame Quelle (`inheritedFromOrganizationId`, `inheritedFromGeoUnitId`) sowie restriktive Gegenquellen (`restrictedByGeoUnitId`).
- `AuthorizeResponse.diagnostics.stage` bleibt eine allowlist-basierte Diagnosehilfe und exponiert keine internen SQL-, Cache- oder Policy-Dumps.
- UI- und API-Filter dürfen gruppenbasierte Herkunft nur auf Basis der strukturierten Felder (`sourceGroupIds`, `sourceKinds`) auswerten; implizite String-Heuristiken sind nicht zulässig.

### Ergänzung 2026-03: Multi-Host-Betrieb und Secrets-Handling

Das Image-Prüfwerkzeug bestimmt das Workspace-Sollinventar aus dem Host-Katalog des erwarteten Quellcommits. Es vergleicht diese Profilauswahl mit separat aus dem Image gelesenen Labels, Laufzeitmanifest, physischen Paketen und gehashten Chunk-Dateien. Die Prüflogik stammt aus dem aktuellen Checkout des Prüfwerkzeugs. Benannte Profile behalten die alphabetische Manifest-Reihenfolge. Custom verwendet die Katalogreihenfolge und bindet sie an den Fingerprint.

- **Instanz-Routing:** Eingehende Hosts werden über ein Subdomain-Modell (`<instanceId>.<SVA_PARENT_DOMAIN>`) auf `instanceId`s abgebildet. Im produktiven Multi-Tenant-Betrieb ist die zentrale Instanz-Registry die autoritative Freigabequelle; `SVA_ALLOWED_INSTANCE_IDS` bleibt nur als lokaler oder migrationsbezogener Fallback. Ablehnungen liefern identische `403`-Antworten (kein Host-Enumeration-Vektor).
- **Getrennte Ingress-Freigabe:** DNS-Auflösung, explizite Traefik-Regel, konkretes TLS-Zertifikat und aktive Registry-Zuordnung sind getrennte Gates. Eine Ingress-Regel autorisiert keinen Tenant fachlich; die Runtime prüft weiterhin exakt und fail-closed gegen die Registry.
- **Betriebsgrenze:** Tenant-Erstellung erhält keine Rechte auf den gemeinsamen Traefik und keine AutoDNS-Credentials. Neue Production-Hosts werden ausschließlich als versionierte Compose-Änderung über `Build` und `Promote` freigegeben.
- **Studio-Root und Auth-Hosts:** `SVA_STUDIO_ROOT_HOST` legt optional den Studio-Root unabhängig von `SVA_PARENT_DOMAIN` fest; ohne Wert bleibt die Parent-Domain der Root. Die Basisdomain ist bei getrenntem Root kein zusätzlicher Studio-Root. `studio` und `auth` sind als Tenant-Hostnamen reserviert. Root-Verwaltung und globale Plugin-Konfiguration bleiben an Root-Host und Plattformrolle gebunden. Tenant-OIDC-Flows verwenden ihre Registry-Konfiguration und Callback/Logout auf dem jeweiligen Tenant-Host. Auth-Cookies bleiben host-only, ohne gemeinsame Domain. Der öffentliche Keycloak-Host ist ein eigener Dienst und kein Studio-Auth-Callback. Siehe [eigenständige SSF-Installation](../operations/ssf-standalone-hosts.md).
- **Kanonische Runtime-Profile:** Die Betriebsmodi `local-keycloak`, `local-builder` und `studio` werden über `SVA_RUNTIME_PROFILE` sowie versionierte Profildefinitionen unter `config/runtime/` gesteuert. Die einheitliche Bedienoberfläche ist `pnpm env:*:<profil>`.
- **Secrets-Klassifizierung:** Vertrauliche Werte (Auth-Secrets, DB-Passwörter, Encryption-Keys) werden im Acceptance-Swarm als geschützte Stack-Umgebungsvariablen betrieben. Das Entrypoint-Skript (`entrypoint.sh`) validiert und normalisiert diese Werte, protokolliert sie aber nie. Nicht-vertrauliche Konfiguration bleibt ebenfalls als Stack-Umgebungsvariable versioniert beschrieben.
- **Startup-Validierung:** Lokale oder migrationsbezogene Fallback-Scopes über `SVA_ALLOWED_INSTANCE_IDS` werden beim Startup gegen ein Regex validiert (fail-fast). Ungültige Einträge oder IDN/Punycode-Labels führen in diesen Pfaden zum sofortigen Abbruch.

### Ergänzung 2026-06: Organisationsgebundene SVA-Mainserver-Integration

- Die Mainserver-Integration ist eine reine Server-Side-Integration; es gibt keinen generischen Browser-Proxy auf den externen GraphQL-Endpunkt.
- Fachadapter wie News stellen getypte, eng zugeschnittene Fassaden bereit; Browser-Plugins sprechen nur hosteigene HTTP-Endpunkte und importieren keine Mainserver-Servermodule.
- Events und POI folgen demselben Host-Fassadenmuster. Der Event-Editor bezieht POI-Auswahldaten über `/api/v1/mainserver/poi`, nicht über einen direkten Import von `@sva/plugin-poi`.
- Die Touren-Fassade prüft die effektive Modulaktivierung und `tours.read` in der aktiven Instanz. Im automatischen Modus gilt der gemeinsame IAM-Lesescope für Host-Liste und Direktaufruf. Eingeschränkte Scopes verlangen einen bestätigten DataProvider-Inhaber. Der instanzweite Scope erfasst den autorisiert gelieferten Bestand.
- Tourenänderungen verwenden die Standard-Capability `tours.update`. Studio prüft die effektive Berechtigung, Kontextbindung und Idempotenz. Rails lehnt Versionskonflikte und fremde Tour- oder Stations-IDs vor dem Schreiben ab.
- Die Stationsauswahl verwendet die POI-Liste im gewählten Mainserver-Principal. Studio bietet sichtbare Orte des schreibenden Datenanbieters an. Rails prüft neue Verweise vor dem Speichern erneut und erhält übrige Payload-Schlüssel. Das eigene Stationsbild wird unabhängig von Audio und weiteren Medien geändert.
- Hörbeiträge verwenden im Mainserver `mediaContents` bei Ort, Tour und Station sowie `contentBlocks[].mediaContents` bei Nachrichten. Eigenes Tour- und Stationsaudio fließt in die Revision ein. Der Schreibpfad behält Medien bei weggelassenem Feld. Eine leere Audioliste entfernt ausschließlich eigenes Audio. Die öffentliche Stationsabfrage verwendet geerbtes Audio nur, wenn die Station kein eigenes Audio hat und der verknüpfte Ort im aktuellen Mandanten öffentlich lesbar ist.
- Die Übersicht `/admin/content` nutzt `GET /api/v1/iam/contents` als host-geführten Read-Model-Vertrag. Browser-seitige Vollscans über mehrere Mainserver-Listen sind für diesen Pfad nicht zulässig; lokale IAM-Inhalte werden triggerbasiert in `iam.content_list_projection` gespiegelt und Mainserver-Typen serverseitig in dieselbe Projektion refresht.
- Die Sidebar-Unterpunkte der Inhaltsgruppe sowie die Schnellfilter für `Alle`, Nachrichten und Veranstaltungen setzen ausschließlich den kanonischen `type`-Search-Parameter dieser Übersicht. Weitere lesbare Typen bleiben im gemeinsamen Dropdown; Filterung und Sortierung erfolgen weiterhin vor der serverseitigen Pagination.
- Mainserver-Projektionen und ihre Sync-States sind scope-isoliert. Maßgeblich sind `instanceId`, `actorAccountId`, aktive Organisation und `contentType`; ein erfolgreicher oder fehlgeschlagener Snapshot eines Nutzers darf weder für einen anderen Nutzer noch für einen anderen Organisationskontext wiederverwendet werden.
- Die Serialisierung der Projektionsschreibvorgänge erfolgt pro Mandant und Inhaltstyp mit einem transaktionalen Datenbank-Lock. Der Überholvergleich berücksichtigt nur tatsächlich betroffene Konto- und Credential-Scopes sowie den reservierten Marker für mandantenweite Mutationen; dieser Marker begründet keinen lesbaren Snapshot ([ADR-065](../adr/ADR-065-mainserver-projektionsabgleich-ueber-scope-grenzen.md)).
- Der interne Projektions-Scope schließt zusätzlich Principal-Typ und Credential-Fingerprint in die Source-/Binding-Entscheidung ein. Es gibt weder Principal- noch Credential-Fallbacks; fehlende oder fehlerhafte Bindings bleiben fail-closed im bestehenden Compatibility-Modus und werden nur mit technischen Metadaten protokolliert.
- Schema-Mode-Erkennung und der einmalige Legacy-/Scoped-Retry liegen ausschließlich im Projektions-Repository. Nutzwerte bleiben gebundene SQL-Parameter; dynamisch zusammengesetzte Klauseln stammen nur aus intern kontrollierten Selektoren.
- Der primäre Frischepfad für `/admin/content` ist ein progressiver Hintergrund-Refresh: nach Login oder Session-Aufbau werden für alle sichtbaren Mainserver-Typen zuerst die jeweils neuesten 25 Datensätze geladen und persistiert, danach folgen ältere Seiten im Round-Robin-Verfahren.
- Mutations-Nachsynchronisation für News, Events und POI arbeitet gezielt statt typweit. Create- und Update-Pfade lesen den betroffenen Datensatz über typed Detailadapter nach; Delete-Pfade entfernen die Projektionszeile anhand der bekannten Quellidentität.
- `apps/sva-studio-react` bleibt bewusst Host für TanStack-`createServerFn`-Bindings, Request-Matching und die Dispatch-Reihenfolge im Server-Entry. Diese Transport- und Framework-Bindung ist keine fachliche Package-Ownership.
- Organisationsgebundene Mainserver-Credentials werden verschlüsselt in einem dedizierten IAM-Speicher gehalten; persönliche Keycloak-Credentials (`mainserverUserApplicationId`, `mainserverUserApplicationSecret`) bleiben nur Fallback bei `org_or_personal`.
- Die Studio-Datenbank hält nur instanzbezogene Endpunktkonfiguration (`graphql_base_url`, `oauth_token_url`, Prüfstatus) in `iam.instance_integrations`.
- Der Credential-Resolver verwendet ausschließlich den aktiven Organisationskontext aus der Session; es gibt keinen impliziten Fallback auf andere Mitgliedsorganisationen.
- Credential-Caching bleibt kurzlebig im Prozessspeicher; Access-Tokens werden ebenfalls nur in-memory und vor Ablauf mit Skew erneuert.
- OAuth-Token werden pro `(instanceId, keycloakSubject, activeOrganizationId, credentialSignature)` gecacht; eine Persistenz in Session, Redis oder Postgres ist ausgeschlossen.
- Downstream-Headers propagieren `X-Request-Id` und Tracing-Kontext, damit Studio- und Mainserver-Logs korrelierbar bleiben.

### Ergänzung 2026-07: FAQ als gefilterter GenericItem-Fachtyp

- FAQ-Fassaden autorisieren ausschließlich vollständig qualifizierte Aktionen `faq.read`, `faq.create`, `faq.update` und `faq.delete`. Der getrennte technische GenericItem-Pfad darf denselben Datensatz ausschließlich mit `generic-items.*` lesen und verändern.
- Der Server erzwingt den Discriminator `genericType: "FAQ"` bei Mutationen und beantwortet fremde IDs auf dem FAQ-Pfad nicht als GenericItem.
- Der FAQ-Leseweg protokolliert nur technische Kontextdaten. Antworten, Fragen und sonstige Payload-Inhalte sind keine Logfelder.

### Ergänzung 2026-08: Cockpit Cards als gefilterter GenericItem-Fachtyp

- Cockpit-Cards-Fassaden verwenden ausschließlich die Actions `cockpit-cards.read`, `cockpit-cards.create`, `cockpit-cards.update` und `cockpit-cards.delete`.
- Der Server erzwingt `genericType: "COCKPIT_CARD"`, eine Überschrift, genau eine Kategorie, optionale Bilder und höchstens einen HTTPS-Link; fremde Typ-IDs werden als nicht gefunden behandelt.
- Beobachtbarkeitsdaten des vollständigen Paging-Lesewegs enthalten nur technische Zähler und Laufzeiten, keine Überschriften, Texte, Kategorien oder URLs.
- Sprachcode, Sortiergewicht und Öffnungsverhalten sind kontrollierte `payload`-Schlüssel; unbekannte historische Schlüssel und die serverseitige `externalId` bleiben bei Updates erhalten. Kacheltext ist Klartext und wird vor dem Write gegen HTML geprüft.
- Linktext liegt als Beschreibung der einen Web-URL vor. Ohne Link werden weder Linktext noch Öffnen-in-neuem-Tab gespeichert.
- Die gemeinsame Medienauswahl zeigt für Kacheln nur den Alternativtext, behält jedoch die zentralen Read-only-Zustände sowie persistente Delivery-URLs und Media-References bei.

### Ergänzung 2026-08: GenericItems als technischer Vollzugriff

- Der Root-GenericItem-Vertrag richtet sich ausschließlich nach den Argumenten von `createGenericItem`. Das historisch lesbare Feld `GenericItem.teaser` wird nicht selektiert, typisiert oder als Fallback verwendet.
- Redaktionelle Einleitungen sind blocklokal und werden über `contentBlocks[].intro` transportiert. Featured Projects kontrollieren `intro` und `body` des ersten Blocks; weitere Blocks bleiben beim Read-Merge-Write erhalten.
- News verwenden denselben blocklokalen Textvertrag. `payload.teaser` und `payload.body` gehören nicht zum Studio-Modell und werden nicht als Legacy-Fallback in Content-Blocks umgewandelt.

- Das eigenständige Generic-Items-Modul filtert Liste, Details und Mutationen nicht nach `genericType` und verlangt ausschließlich die passende Action unter `generic-items.*`.
- Die gemeinsame Inhaltsübersicht löst den `genericType` dagegen vor der Autorisierung gegen den Build-time-Registry-Snapshot auf. Ein registriertes Fachplugin übernimmt die einzige Repräsentation; nur nicht übernommene Typen verwenden `generic-items.generic-item`.
- Die Mainserver-Grenze akzeptiert als Registry-Ziele ausschließlich unterstützte GenericItem-Projektionstypen. Gefilterte Listen werden über Upstream-Seitengrenzen hinweg aufgefüllt, damit fremde Diskriminatoren auf einer Seite weder leere Ergebnisse noch einen vorzeitig abgeschlossenen Snapshot erzeugen.
- Fachpfade bleiben getrennt, verlangen ihre eigenen Actions und erzwingen weiterhin ihre jeweiligen Diskriminatoren und Validierungen. Fehlende Fachrechte erzeugen in `/admin/content` keinen generischen Fallback.
- `generic-items.*` kann fachliche Validierung umgehen und soll deshalb regulären Live-Rollen nicht zugewiesen werden; diese Betriebsgrenze wird durch Rollenvergabe und nicht durch umgebungsabhängige Codepfade umgesetzt.

### Ergänzung 2026-03: IAM-Transparenz-UI und Privacy-Self-Service

- Transparenz-Views verwenden ausschließlich getypte Read-Modelle aus `@sva/core`; Roh-JSON aus Einzelquellen bleibt außerhalb des Standard-UI-Pfads.
- Diagnoseinformationen aus `POST /iam/authorize` folgen einer festen Allowlist; nicht spezifizierte interne Gründe, Stacktraces oder verschachtelte Rohdaten werden nicht exponiert.
- Der Zugriff auf `/admin/iam` und seine Tabs folgt einer abgestuften Rollenmatrix:
  - Route und Tabs `rights`/`dsr`: `iam_admin`, `support_admin`, `system_admin`
  - Tab `governance` lesend zusätzlich: `security_admin`, `compliance_officer`
- Der Tab `/admin/iam?tab=deletion-rules` ist tenantgebunden und bleibt Root-/Plattform-Accounts ohne aktive `instanceId` verborgen.
- `/account/privacy` verarbeitet ausschließlich das eigene Subjekt; der Client akzeptiert dort keine fremden User- oder Account-IDs.
- Die Konten-Löschregeln im Datenschutz-Cockpit erscheinen nur für Tenant-Accounts; Root-/Plattform-Accounts ohne Tenant-Scope sehen diese Box nicht.
- Self-Service-Inhaltspräferenzen dürfen nur für das eigene Tenant-Konto geschrieben werden und nur dann, wenn der Tenant `allowContentPreferenceOverride = true` gesetzt hat.
- V1 leitet Inaktivität für Tenant-Löschregeln ausschließlich aus `MAX(iam.activity_logs.created_at WHERE event_type = 'login' AND result = 'success')` pro `instanceId` ab; fehlgeschlagene Login-Versuche halten den Lifecycle bewusst nicht künstlich aktiv, und neue Aktivitätstelemetrie gehört nicht zu diesem Scope.
- Das DSR-UI verwendet ein kanonisches Statusmodell (`queued`, `in_progress`, `completed`, `blocked`, `failed`) und zeigt Rohstatus nur sekundär zur Betriebsdiagnose.
- Transparenzlisten laden tab-spezifisch, serverseitig paginiert und filterbar; Detaildaten und User-Timeline-Ereignisse werden on demand geladen.
- Neue IAM-/Privacy-Texte laufen vollständig über Translation-Keys in `de` und `en`; harte Strings in den neuen Views sind nicht zulässig.

### Ergänzung 2026-06: Karten-, Geocoding- und Media-Querschnitt

- Tenantkonfiguration für Karten/Geocoding liegt ausschließlich im Interface-Typ `mapGeocoding`; Browser-Code erhält nur normalisierte Laufzeitflags und eine Style-URL.
- Host-Observability für Geocoding loggt nur normierte Outcomes wie `success`, `no_result`, `provider_error`, `timeout` oder `rate_limited`; Roh-Providerpayloads, Secrets und unredigierte Volladressen bleiben aus Logs ausgeschlossen.
- Der POI-Editor behandelt Geocoding- und Upload-Probleme als lokale, nicht blockierende Teilfehler; manuelle Felder und der übrige Save-Pfad bleiben nutzbar.

### Ergänzung 2026-07: MCP-Maschinenidentität, Fehler und Observability

- Maschinenidentitäten werden per Keycloak-Service-Account und vollständig qualifizierten Action-IDs autorisiert; ein Tool-Name ist keine Sicherheitsentscheidung.
- Service-Tokens, Client-Secrets, Tenant-Secrets, Authorization-Header, Connection-Strings und Stacktraces werden zentral aus Antworten, stderr, Logs und Diagnose-Evidenz redigiert.
- Der versionierte Fehlervertrag trennt stabilen Code, Kategorie, Wiederholbarkeit, Folgeaktion und Korrelation. `internal_unclassified` bleibt eine eigene Klasse und wird nicht als Abhängigkeitsfehler geraten.
- OTEL-Metriken verwenden nur Action, Risikostufe, Ergebnis und stabilen Fehlercode. Instanz-ID, Token-Subject, Idempotency-Key und freie Fehlertexte sind keine Labels.
- Kritische Aktionen benötigen eine serverseitige, kurzlebige, einmalige und zustandsgebundene Challenge. Clientseitige Bestätigungsmarker allein sind wertlos.
- Die MCP-Create-Prozesskette korreliert HTTP-Eingang, Registry-Schritte, Queue und Keycloak-Worker über Request-, Instanz- und Run-ID im Log-Body. Stabile `step_key`-Werte benennen die technische Fehlerstufe; pro Fehler entsteht genau ein kanonisches Error-Event.
- PostgreSQL-Logs erlauben nur SQLSTATE, Tabelle, Spalte und Constraint. Rohe Meldungen, Details, Hints, Queries, Parameter, Stacktraces und Providerantworten bleiben ebenso ausgeschlossen wie E-Mail, Passwort, Token und Connection-String.
- Audit-Ereignisse bleiben fachlich und append-only; technische Diagnosedetails werden nicht in den Audit-Pfad verschoben. Der lokale stdio-MCP hält `stdout` für das MCP-Protokoll frei.

### Persönliche MCP-Schnittstellenverwaltung

Die Root-Verwaltung der Mainserver-Schnittstelle ergänzt die tenantgebundene Verwaltung über denselben kanonischen `iam.instance_external_interfaces`-Datensatz. Ihr HTTP-/MCP-Vertrag ist auf aktive Instanzen und einen einzelnen Zielmandanten pro Schreibaufruf begrenzt. `missing` bedeutet kein Datensatz, `disabled` einen deaktivierten Datensatz, `configured` einen aktivierten Datensatz und `error` einen fehlgeschlagenen Read. Öffentliche Endpunkt-URLs und Aktivierungsstatus sind die einzigen Schreibfelder; Credential- oder Provider-Readiness ist nicht Teil dieses Status. Audit-Daten enthalten weder Zugangsdaten noch URLs.

- Mainserver-Konfigurationen besitzen den dedizierten GET-/POST-Vertrag `/api/v1/interfaces/mainserver`. Actor-/Host-/Tenant-Bindung und `integration.manage` bleiben zuständig; POST delegiert öffentliche URLs und Aktivierungsstatus an den vorhandenen Mainserver-Speicherpfad. Browser-CSRF und persönliche Bearer-Prüfung bleiben erhalten; Save und Provider-Readiness sind getrennte Nachweise.
- Die Studio-Schnittstellenverwaltung akzeptiert bei internen `POST /_server/*`-Aufrufen den TanStack-Header `X-Tsr-Serverfn: true` als CSRF-Header, sofern `Origin` oder `Referer` vertrauenswürdig ist. Für `/api/v1/interfaces/*` gilt weiterhin `X-Requested-With: XMLHttpRequest`.

- Persönliche Schnittstellenaufrufe verwenden ausschließlich die explizit gewählte Tenant-API und den bestehenden `integration.manage`-Autorisierungs- und Instanzkontext. Die Listenprojektion enthält keine Mainserver-Übersicht; pluginverwaltete Interfaces bleiben außerhalb allgemeiner Tenant-Verwaltung.
- Schnittstellen-Secrets werden im MCP-Argument ausschließlich als lokale `secretRef` übergeben und pro Aufruf durch einen konfigurierten lokalen Resolver aufgelöst. Der Klartext wird nur im API-Request an den bestehenden verschlüsselnden Interface-Pfad weitergegeben und weder in MCP-Ausgaben noch Fehlern oder Logs ausgegeben.
- API-Fehler und Interface-Healthchecks geben keine rohen Verbindungsfehler oder Secretwerte in Logs zurück. Persönliche HTTP-Antworten verwenden die bestehende secretfreie Interface-Projektion ohne freie Healthcheck-Statusmeldungen.

## Backup-Sicherheitsvertrag

Der Promote-Vertrag trennt getrackte nicht-sensitive Remote-Profile von geschützten Override-Werten. Lokale `*.local.vars` sind keine Deployment-Quelle. Nicht-sensitive Werte stammen ausschließlich aus dem getrackten Profil; `secret-value`- und `secret-reference`-Werte stehen im geschützten `PROMOTE_CONFIG_OVERRIDES`. Für Staging werden die separaten GitHub-Environment-Secrets `FALLOW_BROWSER_INGEST_KEY` und `BEACON_API_KEY` vor der Validierung in das autoritative Bundle aufgenommen; in Dev und Production sind Beacon-Schlüssel verboten. Fehlende, unbekannte oder falsch klassifizierte Schlüssel stoppen vor jeder Remote-Mutation. `Promote` liest `APP_CONFIG` nicht mehr. Das umgebungsspezifische `REDIS_SNAPSHOT_HMAC_SECRET` wird als eigenständiges geschütztes GitHub-Environment-Secret geführt, vor jeder Mutation validiert und nur beim Stack-Render an die App gebunden. Strukturierte Promote-Fehler enthalten Phase, stabilen `PROMOTE_*`-Code, Retryklassifikation und nächste Aktion; GitHub-Annotation, Summary und JSON-Evidenz dürfen weder Secret-Werte noch deren Hashes oder Längen, vollständige Environment-Dumps, PII oder unredigierte Remote-Logs enthalten.

Für einen App-Rollback wird die versionierte nicht-sensitive Config-Revision beim erfolgreichen Promote als Service-Label `sva.config.revision` an das laufende Image gebunden. Zulässig ist ausschließlich das zuvor live erfasste Paar aus unveränderlichem Digest und exakt dieser Revision. Eine fehlende, ungültige oder nicht eindeutig zum Digest gehörende Bindung stoppt fail-closed; weder aktueller Git-Stand noch lokale oder rekonstruierte Konfiguration dürfen sie ersetzen. Geschützte Overrides und Secret-Werte werden nicht historisiert oder automatisch zurückgesetzt. Bei einer inkompatiblen Secret-Rotation gilt **STOP** bis zu einem separat geprüften Recovery-Plan innerhalb des bestehenden geschützten `Promote`-Pfads.

Die abgeschlossenen Live-Config-Übergänge besitzen keine aktive Autorisierungsschnittstelle mehr. Wenn eine gleichzeitig mit dem Live-Digest gelesene `sva.config.revision` in Staging oder Production fehlt oder ungültig ist, stoppen Standard und Recovery vor Backup und Mutation. Historische Evidence-v2-Artefakte dürfen weiterhin schema-kompatibel gelesen werden, können aber keinen Workflowzweig aktivieren. Neue Evidence-v2-Artefakte setzen `seedPreparation` und `seedAuthorization` ausdrücklich auf `null`. Eine Wiederherstellung benötigt einen neuen, separat geprüften Recovery-Change innerhalb des bestehenden geschützten `Promote`-Pfads.

Der Backup-Agent kombiniert GitHub-OIDC mit umgebungsspezifischen HMAC-Signaturen. OIDC ist auf Repository, Environment und freigegebene Workflows auf `main` gebunden. Requests sind höchstens zehn Minuten gültig und über ihre persistierte Request-ID vor Replay geschützt. HTTP-Antworten und terminale Fehler enthalten nur stabile Fehlercodes; Credentials, Connection-Strings, Datenbankinhalte und Shell-Traces werden nicht ausgegeben.

Der Restore-Vertrag erweitert diese Grenze action-spezifisch: Nur `database-restore.yml` darf `restore-and-verify-v1` aufrufen; Restore-HMAC, Restore-Principal, Bucket, Präfix, Host, Datenbank, App-Rolle und `pg_restore`-Optionen sind fest vorgegeben. Unbekannte Request-Felder, Pfadtraversal, fremde Umgebungen, aktive App-Sessions und Schemaabweichungen werden vor der Mutation abgelehnt. Request-, Sicherheitsdump- und Ergebnisevidenz liegen getrennt unter `control/restores/` und enthalten weder Secrets noch Datenbankinhalte.

Die syntaktische Requestprüfung ist in reine, einzeln testbare Grenzen zerlegt. Ihre diskriminierten internen Ergebnisse dienen ausschließlich der Testbarkeit; sie werden weder als zusätzliche HTTP-Information noch als frei steuerbare Konfiguration veröffentlicht. Die boolesche Fassade, die kanonische Signaturbildung und die aus der kompilierten Zielumgebung abgeleiteten Präfixe bleiben der verbindliche Vertrag. Der einmalige Waste-Import bleibt zusätzlich an seine feste Umgebung, Datenbank, Instanz, Objektidentität und SHA-256 gebunden.

Restore-Dumps werden bewusst ohne Owner- und Privilegübernahme behandelt. Deshalb ist die idempotente ACL-Reconciliation für den internen Runtime-Principal ein fester Bestandteil derselben Trust Boundary: Der Agent darf ausschließlich die kompilierten Grants für `sva_app` und `iam_app` gegen die feste Zieldatenbank anwenden. Freie SQL-Eingaben und App-Passwörter bleiben ausgeschlossen. Erfolgreiche Evidenz verlangt sowohl boolesche Datenbank-Privilegproben als auch nach dem Neustart einen authentifizierten IAM-Anwendungssmoke; Payloads, Benutzernamen und Berechtigungslisten werden nicht protokolliert.

Nach Mutationsbeginn gibt es keinen automatischen Retry und keinen automatischen Gegenrestore. Jeder weitere Versuch benötigt eine neue GitHub-Environment-Freigabe und Request-ID. Fehlende DB-, Health- oder Tenant-Nachweise halten die App fail-closed stillgelegt. Keycloak gehört nicht zur Datenbankmutation; IAM-Drift bleibt Aufgabe der vorhandenen Reconcile-Verträge.

### Ergänzung 2026-08: Waste-Datenbankgrenze

Waste-Fachdaten werden in einer eigenen Datenbank pro Studio-Instanz und nicht in der Governance-Datenbank `sva_studio` gespeichert. Datenbank und Rollen werden kollisionssicher aus der kanonischen Instanzidentität abgeleitet. Die External-Interface-Registry schützt alle Verbindungs-URLs als tenantgebundene Secrets; Owner, Migration, Studio-Runtime und öffentliche Runtime bleiben getrennt. Die normale App besitzt keine `CREATEDB`-/`CREATEROLE`-Rechte. Backups und Restore-Drills behandeln jede registrierte Tenant-Datenbank als eigene Sicherungs- und Wiederherstellungseinheit.

Der generische Plugin-Tenant-Lifecycle ändert diese Topologie nicht. Seine Waste-Readiness liest ausschließlich über die bestehenden instanzgebundenen Repository-Pfade und verlangt sowohl einen vollständig abgeschlossenen Waste-Provisionierungsdatensatz als auch ein aktiviertes, erfolgreich geprüftes Interface mit `ownerKind = plugin` und `ownerId = waste-management`. Es entstehen weder zusätzliche Fachtabellen noch ein alternativer SQL- oder Secret-Zugriffspfad.

Der reguläre Promote-Migrations-One-shot wendet neben den Goose-Migrationen für `sva_studio` ausstehende versionierte Migrationen auf alle registrierten `ready`- und `disabled`-Waste-Datenbanken an. Jede Waste-Datenbank protokolliert ihren Stand in `public.sva_waste_schema_migrations`; eine Migration wird pro Tenant in einer eigenen Transaktion ausgeführt und erst nach erfolgreicher Verifikation als angewendet markiert. Der Schema-Builder für Neuprovisionierungen ist ausdrücklich kein Reconcile-Vertrag für Bestandsdatenbanken. Destruktive Bestandsänderungen benötigen einen eigenen geprüften Migrationsschritt mit Preflight und expliziter Freigabe.

Der zentrale Migrationsprincipal darf nur das Registry-Inventar lesen; in der Fachdatenbank wechselt der One-shot transaktionslokal in die jeweilige abgeleitete Owner-Rolle. Abweichende Registry-Namen, fehlende Secrets, SQL- oder Verifikationsfehler rollen die aktuelle Tenant-Transaktion zurück und stoppen den Rollout vor dem App-Deploy. Damit bleibt der Schema-Lebenszyklus an Image-Digest, Backup-Gate und Environment-Freigabe gebunden, ohne dem App-Runtime-Principal Clusterrechte zu geben.

### Waste-Mainserver-Abgleichsstatus

- Die bestehende Transferaufbereitung vererbt Termine aktiver Abholorte ohne Straße oder mit der kanonischen Import-Sammelstraße `Alle Straßen` auf vorhandene aktive Straßen-/Hausnummernadressen desselben Orts. Bestehende Sammeladressen bleiben Transferziele. Eine gesetzte Quellregion begrenzt die Ziele auf deren eigene oder aus dem Ort abgeleitete Region. Konkrete Straßenzuordnungen bleiben lokal. Pro Datum, Abfallart und Adresse erhält der Mainserver einen Tagestermin mit sämtlichen bereinigten, semantisch deduplizierten Haltestellenhinweisen in stabiler Reihenfolge. Mehrere zusammengeführte Haltestellenhinweise werden für bestehende App-Textanzeigen in Klartext mit Zeilenumbrüchen übertragen; einzelne Hinweise behalten das bisherige Format. Der bestehende Sync-Schlüssel einschließlich Hinweis erkennt Änderungen; betroffene Alttermine werden vor der Neuanlage entfernt, da der Bulk-Endpunkt vorhandene Tagesidentitäten nicht aktualisiert. Das Quellmodell und der Mainserver-/App-Vertrag bleiben unverändert; siehe [Tourenreferenz](../reference/waste-management-tour-gueltigkeit.md#ortstermine-an-die-app-übertragen).
- Eine Singleton-Revision in der externen Waste-Tenant-Datenbank kennzeichnet relevante Änderungen an der Terminmaterialisierungsquelle. Statement-Trigger erhöhen sie transaktionsgebunden; der Runtime-Principal darf den Zustand lesen, aber nicht zurücksetzen.
- Die Trigger-Allowlist umfasst ausschließlich Tabellen, deren Daten der bestehende Mainserver-Sync liest. PDF-, Reminder-, Consent-, Token-, Outbox- und sonstige betriebliche Änderungen erzeugen keinen falschen Abgleichsbedarf.
- Der zentrale Jobstore bleibt die einzige Historie für Laufstatus und bestätigte Quellrevision. Es entstehen weder eine zweite Jobtabelle noch eine fachliche Mainserver-Kopie.
- Die Ableitung arbeitet fail-closed: Nur identische Revision und identisches Jahresfenster gelten als synchronisiert. Legacy-Ergebnisse, Erreichbarkeitsfehler und rückläufige Revisionen werden nicht als `clean` ausgegeben.
- Exakte Create-/Delete-Zahlen gehören zum echten Sync-Lauf. Der reine Seitenstatus führt keinen Dry-Run und keinen Mainserver-Aufruf aus.

### Partielle Mainserver-Snapshots

- `pagination.total` bezeichnet weiterhin die lokal verfügbare Trefferzahl. Bei partiellen Snapshots erlaubt dieser Wert die Navigation zwischen bereits materialisierten lokalen Seiten, ohne eine endgültige Gesamtseitenzahl oder weitere, noch nicht materialisierte Seiten zu behaupten. `totalCount` existiert nur bei einem vollständigen Snapshot; `isTotalFinal` macht die Semantik explizit.
- `payload_json` enthält die für Listenspalten und Fachfilter deklarierten Projektionsfelder. Der Host wendet die Filter auf die autorisierten und deduplizierten Zeilen vor Trefferzählung und Seiteneinteilung an.
- Ein Datensatz ohne stabile Quell-ID wird übersprungen und gezählt. Solange ein Upstream-Read Datensätze überspringt, finalisiert die Projektion keinen löschfähigen Vollsnapshot: Bereits materialisierte Bestandszeilen bleiben sichtbar, statt als Provider-Löschung fehlinterpretiert zu werden. Leere Zwischenpages mit `hasNextPage` werden weitergescannt; Transportfehler, fehlende Page-Metadaten und strukturell ungültige Pages stoppen nur den betroffenen Typ.
- Browser-Revalidation läuft nur für laufende, partielle oder veraltete Zustände, pausiert bei unsichtbarem Dokument, verwendet Backoff und beendet sich nach Finalisierung. Filter, Auswahl, Fokus, lokale Seite und Scrollposition bleiben Browserzustand.
- Rollback-Schalter ändern nur neue Läufe und Reads; additive Sync-State-Spalten bleiben erhalten.

### Permission-Katalog-Governance

- Permission-Keys bleiben vollständig qualifiziert und global eindeutig.
- Root-, Tenant- und Modul-Availability werden vor Deployment validiert; Modul-Keys müssen im Namespace ihres Moduls liegen.
- `system_admin` erhält die aktiven Tenant-Grundrechte und die Standardrechte aktivierter, zugewiesener Module. Der Modulabgleich berücksichtigt `systemAdminPermissionExclusions`. Bei aktivem SSF-Modul umfasst der Standardgrant auch `ssf.recording.access.transfer`. Der Abgleich entfernt frühere automatische Modul-Grants für ausgeschlossene Rechte und erhält manuelle Zuweisungen. Root-Permissions bleiben ausgeschlossen.
- Deprecation ist rein deklarativ und niemals ein Löschsignal. Destruktive Datenpflege benötigt eine eigene Migration und Freigabe.
- Auditdaten enthalten nur IDs, Request-Korrelation und Zählwerte, keine freien Permission- oder Account-Payloads.

## Einheitliche Content-Editoren

FAQ, Kacheln und GenericItems verwenden für Detailnavigation, Panel-Flächen, Formularfehler, Pagination und destruktive Bestätigungen die Primitives aus `@sva/studio-ui-react`. Die Kategorienverwaltung nutzt dieselben Feld-, Bestätigungs- und Fehlerprimitives für Statuskaskaden und Safe-Delete-Usage. News, Events und POIs nutzen denselben destruktiven Dialog- und Navigationsergebnisvertrag. Surveys verwenden ihn für lokale Entwurfsentfernungen; Waste zusätzlich für Einzel-, Bulk- und Reset-Löschungen unter Erhalt fachlicher Hürden wie des Reset-Bestätigungstokens. Die Plugins teilen damit die UI-Semantik, kopieren aber keine fachlichen Mapper, Feldpfade oder Mainserver-Verträge.

### Resilienz- und Erhaltungsvertrag

- Mainserver-Detaildaten bleiben bei Abweichungen optionaler Felder nutzbar; harte Identität und fachlich erforderliche GenericItem-Diskriminatoren bleiben fail-closed.
- Abweichungen enthalten nur normalisierte Schemafelder, Code, Phase, Behandlung und Wiederholbarkeit. Listenindizes, Rohwerte und freie Payload-Schlüssel sind ausgeschlossen.
- Feldmatrizen unterscheiden harte, kontrollierte, Passthrough-, nur lesbare und nicht erhaltbare Felder. Read-Merge-Write ist nur für typisiert gelesene und typisiert schreibbare Passthrough-Felder zulässig.
- Anzeige-Defaults sind keine Persistenzwerte. Eine beschädigte oder nicht rekonstruierbare Feldgruppe darf nicht durch einen Default überschrieben werden.

Listenparameter werden aus den URL-Search-Params normalisiert. Fachfilter, die die Treffermenge verändern, müssen vor Sortierung, Gesamtzahl und Pagination auf der vollständigen hostseitigen Teilmenge wirken. Bestätigungsdialoge sperren während einer laufenden Mutation sowohl Bestätigen als auch Abbrechen und zeigen Fehler innerhalb des Dialogkontexts.

### DataProvider, Principal und Scope

- Actor, Mutationsprincipal, Credential-Quelle, DataProvider-Inhaber und sichtbare Autorenanzeige sind getrennte Konzepte. Die stabile authentifizierte Identity-ID beweist die aktuelle credential-versionierte Principal-Bindung; Create und Same-Credential-Re-Read bestätigen anschließend nur deren Konsistenz zum Content-Inhaber.
- `contentAuthorPolicy` begrenzt nur den Create-Principal. IAM-Read-Scope und ressourcenbezogener Bestandsprincipal werden unabhängig davon ausgewertet; administrative Mutationen verwenden ausschließlich den persönlichen oder aktiven organisatorischen Principal.
- Unter `org_only` darf der persönliche Principal bereits vorhandene Inhalte bearbeiten, deren persönliche Inhaberschaft Studio bestätigt hat. Die fachlichen Rechte für Bearbeitung, Veröffentlichung und Zurückziehen gelten weiterhin. Folgeabrufe verwenden denselben gebundenen Principal.
- Eine globale Update-Berechtigung darf den für denselben Actor und aktiven Organisationskontext beobachteten Projection-Scope zur Auswahl der Credential-Quelle verwenden. Das ersetzt weder den Same-Credential-Pre-Read noch die Autorisierung durch den Mainserver; eingeschränkte Scopes bleiben an die exakte Ownership-Bindung gebunden.
- Der Self-Service-Organisationskontext ist die Browserquelle für die Create-Auswahl. Ist er noch nicht geladen oder passt `activeOrganizationId` zu keinem aktiven Eintrag, bleibt die Auswahl ausdrücklich nicht verfügbar.
- Ein tenantlokaler `system_admin` kann eine eigene aktive Organisation ausdrücklich als Session-Kontext wählen und wieder zum persönlichen Kontext zurückkehren. Ohne Wahl bleibt er persönlich; eine Default-Mitgliedschaft aktiviert für ihn keine Organisation automatisch. Content-Create folgt im gewählten Kontext der Organisationspolicy und dem gebundenen Mainserver-Principal; ausdrücklich persönliche Provisioning-Vorgänge verwenden weiterhin persönliche Credentials. Entzug einer Mitgliedschaft sowie Löschung oder Deaktivierung ihrer Organisation invalidieren die Sessions der betroffenen Accounts vor der Änderung.
- Beim Nachrichten-Create kann ein berechtigter Systemadministrator den vorhandenen Session-Kontext über das bestehende Feld „Erstellen als“ wechseln; es gibt dafür kein zweites Organisations-Dropdown. Der Editor bleibt dabei mit seinem ungespeicherten Entwurf gemountet; Speichern ist bis zur bestätigten Kontextauflösung gesperrt. Erst danach wird der Create-Principal aus der aktiven Organisation und ihrer Autorenrichtlinie neu bestimmt.
- Ein fehlgeschlagener Teilrefresh setzt `isTotalFinal = false`. Alte Snapshot-Zeilen dürfen sichtbar bleiben, werden aber zusammen mit einem zugänglichen Unvollständigkeitshinweis angezeigt.
- Fingerprints sind nicht reversibel und werden in Diagnoseansichten nur gekürzt angezeigt; API-Key, Secret, Token und rohe `/data_provider.json`-Antworten gelangen weder in Projection, Audit, Metriken noch Logs.
- Der Mainserver-Zielkatalog für Inhabertransfers darf aktive Principals mit verwendbaren Credentials und noch fehlender Bindung als `verification_required` anzeigen. Erst die ausdrückliche Transferbestätigung lädt für genau dieses Ziel `/data_provider.json`, persistiert die Beobachtung konfliktbewusst und löst die Bindung erneut auf; Listenabruf, Suche und Pagination erzeugen keine externen Identity-Aufrufe je Treffer.
- Beim Inhabertransfer autorisiert Studio den handelnden Principal und protokolliert ihn im Journal. Der Zugang des autorisierten persönlichen oder organisatorischen Principals führt die dedizierte Transfermutation an der Mainserver-Schnittstelle der Instanz aus. Studio liest anschließend mit dem Zielkontext und hält bei unklarem Ausgang den Journal-Eintrag offen.
- Der automatische Resolver verlangt für einen konkreten Inhalt die aktuelle konfliktfreie Bindung seines DataProviders. `own` erlaubt eigene Inhalte; `organization` erlaubt eigene Inhalte oder Inhalte der aktiven Organisation. Ein passender persönlicher oder organisatorischer Eigentumsnachweis genügt unabhängig von der Create-Policy und von einer fehlenden Bindung der anderen Read-Sicht. Ohne passenden Nachweis bleibt der Zugriff fail-closed; die Vollständigkeit der vereinigten Listensicht wird getrennt bewertet. `credential_visible_compatibility` bleibt bis zum ausgewerteten Cutover ausschließlich Shadow- und Rollbackpfad.
- Redaktionelle Listen für Jobs, Baustellen und Gutscheine nutzen die Host-Projektion. Die weiterhin erreichbare Gutschein-Collection und die Auswahl der Gutschein-Standorte prüfen ihre Kandidaten gesammelt über `filterMainserverItemsByResourceAccess` und `authorizeMainserverDataProviderAccessBatch`. Der Standortkatalog verlangt `poi.read` und `poi.update`; Detail und Mutation prüfen die konkrete Fachaktion am Datensatz.
- Eine konfliktbehaftete persönliche Bindung darf sich nur anlassbezogen selbst heilen, wenn frische Identity-Evidenz den aktuellen Benutzer bestätigt und alle konkurrierenden Principals endgültig gelöschte Benutzer sind. Für einen nach Hard Delete fehlenden Account verlangt die Runtime zusätzlich einen unveränderlichen erfolgreichen `user.deleted`-Nachweis aus `iam.activity_logs`; archivierte Logs werden nicht als Löschbeweis akzeptiert. Sie historisiert die Binding-Evidenz und verifiziert die aktuelle Bindung atomar; sie löscht keine Zeile, behauptet keinen Credential-Widerruf und führt bei aktiven, reversibel inaktiven, organisatorischen, verwaisten oder unklaren Konkurrenten keinen Übergang aus.
- Shadow-Kandidat, erzwungener Modus und Abweichung werden je Operations-ID getrennt persistiert. Dadurch ist die Aktivierung messbar und der Resolver ohne Datenverlust auf Kompatibilität zurückstellbar.
- Das Mutation-Journal ist technische Reconciliation- und Audit-Evidenz, keine zweite sichtbare History. Abgelehnte oder fehlgeschlagene Mutationen erzeugen keinen History-Erfolg.

### Globale Tabellenordnung und mobile Bedienung

- Paginierte Listen folgen verbindlich `Scope → Filter → deterministische Sortierung → Pagination`. Unbekannte externe Sortierfelder oder Richtungen werden mit `400 invalid_request` abgewiesen; SQL verwendet ausschließlich feste Feldzuordnungen.
- Fehlende Werte bleiben fachlich fehlend, stehen in beiden Richtungen zuletzt und werden lokalisiert gekennzeichnet. Gleichstände enden immer mit einer eindeutigen Zeilenidentität aufsteigend.
- Die Titelsortierung der Inhaltsübersicht (`GET /api/v1/iam/contents`) gilt für alle Inhaltstypen gleich und vergleicht nach der ICU-Regel `de-u-kn-true-ks-level2`, derselben Regel wie die Waste-Collation `public.sva_de_numeric`: Umlaute werden wie ihr Grundbuchstabe einsortiert (ä wie a, ö wie o, ü wie u), nur bei sonst gleichen Titeln steht die Form ohne Umlaut zuerst; Groß- und Kleinschreibung bleibt unberücksichtigt, Zahlen werden nach ihrem Wert verglichen. Zusätzlich übergeht die Read-Model-Fassade vor dem Vergleich führende Sonderzeichen; die Datenbank-Collation leistet das nicht und ist nur dort angelegt, wo die Waste-Migrationen gelaufen sind. Übergangen werden Satzzeichen wie gerade oder typografische Anführungszeichen, Symbole, Emoji einschließlich ihrer Variationszeichen, Leerraum und unsichtbare Formatzeichen. Ein leerer Titel ist kein fehlender Wert; Titel ohne Buchstaben oder Ziffern stehen aufsteigend am Anfang. Die Read-Model-Fassade sortiert die vollständige, deduplizierte Treffermenge vor der Pagination; angezeigte und gespeicherte Titel bleiben unverändert.
- Desktop-Sortierköpfe und die mobile Feldauswahl mit Richtungsschalter teilen genau einen kontrollierten Zustand. Externe Sortierung kennt keinen dritten unsortierten Zustand; die vorhandenen A–Z-/Z–A-Symbole bleiben rein visuelle Ergänzung der zugänglichen Labels.

- Im Abfallmodul trennen die Listen den Entwurf im modalen Filterdialog vom angewandten Listenzustand. Angewandte Kriterien und die Auswahl identifizierbarer Datensätze sind getrennte Zustände. Bei den Abholpunkten verwenden Ergebnisliste und Sammelauswahl dieselben Filter für die Stammdaten-IDs.

### Sichere Permission-Denials

- Öffentliche Denial-Details bestehen nur aus validierten fully-qualified Action-IDs, `allOf`/`anyOf` und einer festen Allowlist fachlicher Gründe.
- Rollen, Gruppen, konkrete Grants, Policy-Ausdrücke und interne Entscheidungsdaten bleiben Server- und OTEL-intern.
- Der Client vertraut weder URL- noch API-Daten blind. Er begrenzt, dedupliziert und validiert sie vor der Anzeige; ohne gültigen Kontext gilt der generische Fehlerpfad.

### Technische Accounts und Organisations-Provisioning

- `isTechnicalAccount` ist eine auditierte Klassifikation und kein Identitäts-, Rollen- oder Statusautomatismus. Unmapped Keycloak-Benutzer gelten als nicht technisch; lokale Klassifikationen bleiben bei Projektion und Reconcile erhalten.
- Accountlisten filtern technische Accounts serverseitig vor Gesamtzahl und Pagination. Die UI schließt sie standardmäßig aus, kann sie bewusst einblenden und kennzeichnet sie sichtbar.
- Der Inaktivitäts-Lifecycle prüft die aktuelle Klassifikation vor jeder Zustandsentscheidung. Das Flag restauriert keinen früheren Zustand; nach Entfernen nimmt der Account wieder regulär teil.
- Organisations-Provisioning ist über eine persistente Lease, Operationsreferenz und phasengenaue Zustände idempotent. Externe Side Effects beginnen erst nach Konfigurations- und persönlichem Credential-Preflight.
- Die `data_provider_id` der Create-Antwort und die Identität aus `/data_provider.json` sind zwei Evidenzwege desselben garantierten Mainserver-Vertrags. Konflikte werden nicht überschrieben, sondern benötigen Reconciliation.
- Geheimnisse bleiben write-only und verschlüsselt. Read-Models exponieren nur Vorhandensein, Status, Versuchszähler, sicheren Fehlercode und technische IDs.

### Keycloak-Audit und Secret-Grenze

- Der operative Studio-Instanz-Audit trennt read-only Erhebung und reine
  Bewertung durch einen kleinen typisierten Snapshot.
- Secret-Werte bleiben kurzlebige interne Vergleichsfakten. Die öffentlichen
  Befunde unterscheiden ausschließlich verglichen, fehlend und abweichend; sie
  enthalten weder Klarwerte noch Hashes, Längen oder Teile der Werte.
- Characterization-Tests verwenden ausschließlich synthetische Marker und
  prüfen deren Abwesenheit in der Ergebnisevidenz.
- Check-IDs, Titel, Zusammenfassungen, Detailfelder und Fail-/Warn-/Skip-
  Statuswerte bleiben gemeinsam mit der `kcadm`-Reihenfolge und dem
  temporären Cleanup vertraglich stabil.

### CI-Fast-Feedback und Cache-Vertrauen

- PR-Unit und PR-Coverage planen direkt geänderte Projekte vor dem disjunkten übrigen affected Scope. Nicht sicher zuordenbare Änderungen bleiben im konservativen Restlauf.
- Deterministische Test- und Policy-Fehler sind nicht retryfähig. Nur klassifizierte temporäre Infrastrukturfehler dürfen targetgenau wiederholt werden.
- Der Workspace verwendet keinen runnerübergreifenden Nx-Ergebnis-Cache. Geschützte `main`-, Release- und Deployment-Kontexte können daher keine PR-erzeugten Nx-Ergebnisse wiederherstellen; ein fehlender oder unbrauchbarer lokaler Eintrag führt zur Neuberechnung.
- Integration und E2E bleiben ungecacht. Coverage bleibt ohne targetbezogenen Fresh-/Restore-Paritätsnachweis ebenfalls ungecacht.
- `Unit` und `Coverage` bleiben stabile finale Required Checks. Ihre Aggregatoren akzeptieren ausschließlich vollständige, disjunkte, versionierte und Head-SHA-gebundene Teilresultate.
- Pull Requests führen kein vollständiges App-E2E aus. Automatische `main`-Läufe sammeln ohne deterministischen Retry alle Fehler; Nightly und manuelle Läufe bleiben reine Diagnose und können Staging nicht freigeben.
- Ausschließlich `pr-scope` erzeugt einmal pro PR-Head eine Scope-Evidenz mit Schema-Version, Base-SHA, Head-SHA, normalisierter Dateiliste, Gate-Modi und Fallback-Gründen. Alle PR-Gates konsumieren diese Entscheidung; sie führen keine zweite allgemeine Pfadpolicy. Fehlende Scope- oder Worker-Evidenz lässt die stabilen Unit-/Coverage-Aggregatoren fail-closed enden.
- Main und Nightly übernehmen weder PR-Scope noch PR-Cache und führen die nicht deploymentbezogenen Verträge vollständig aus. App-Build, Main-E2E und Promote bleiben außerhalb der konsolidierten Main-Topologie und behalten ihre bestehende Release-Ownership.
- Die abgeschlossene Shadow-Parität bleibt als historischer, Head-SHA-gebundener Nachweis unter `docs/reports/ci-gate-shadow-parity-2026-08.md` erhalten; produktive Workflows führen keine Paritätssammler oder Legacy-Scope-Berechnung mehr aus.

Die CI verteilt App-Unit-, Coverage- und E2E-Ausführung über isolierte Runner.
Freigaben entstehen ausschließlich nach validierter Vollständigkeit und
Base-/Head-Identität der Teilnachweise; instrumentierte Coverage wird pro
Projekt zusammengeführt. E2E hält einen Worker und einen eigenen Service-Stack
je Runner. Die externe Main-/Hotfix-Evidenz bleibt kompatibel. Identische
Unit-/Coverage-Kommandos dürfen auf Main einen gemeinsamen instrumentierten
Nachweis nutzen; abweichende Testkonfigurationen bleiben separat geprüft.
Die sieben App-Unit-Partitionen gelten auch im Main-Restlauf; der finale
Unit-Nachweis verlangt zusätzlich deren vollständige commitgebundene Manifeste.
Details und Rücknahmegrenzen stehen in der
[Testing-Dokumentation](../development/testing-coverage.md).

### Fail-closed Reihenfolge der ABAC-Regeln

- Die IAM-Engine wertet ABAC-Regeln explizit in dieser Reihenfolge aus: fehlender Geo-Pflichtkontext, Organisations- und Geo-Restriktionen, Geo-Freigaben, Zeitfenster, Acting-as und Force-Deny. Die erste blockierende Entscheidung bestimmt den bestehenden Reason.
- Geo-Unit-Freigaben haben weiterhin Vorrang vor dem Legacy-Geo-Scope-Fallback. Über-Mitternacht-Zeitfenster bleiben zulässig; ungültige vollständige Zeitfenster verweigern den Zugriff.
- Restriktionen sind grantbezogen: Ein anderer passender und zulässiger Allow-Grant kann weiterhin erlauben. Es existiert weder eine generische Rule-Registry noch ein zweiter Authorize-Pfad.
- Characterization-Tests sichern kollidierende Regeln, Provenance und das bestehende Force-Deny-Verhalten ohne permissiven Fallback ab.

### News-Kompatibilitäts-Snapshot

Der News-Editor hält historische Mainserver-Felder in einem internen Legacy-Snapshot: Nur ausdrücklich berührte Compatibility-Aliase mit passendem Laufzeittyp aktualisieren diesen Snapshot, während vereinfachte redaktionelle Felder und die bestehenden Publication-, Push- und ContentBlocks-Prioritäten führend bleiben.

### Waste-Datenprofil- und Datenschutzvertrag

- Import und Export verwenden dieselbe versionierte Feldquelle. `required`, `optional` und `defaultable` unterscheiden Pflicht, fachliche Abwesenheit und Create-Defaults; fehlende Updatefelder bleiben unverändert.
- Jedes bekannte Modellfeld ist enthalten oder mit stabilem Grund ausgeschlossen. Neue unklassifizierte Felder brechen den Coverage-Test.
- Operative E-Mail-Abodaten, personenbezogene Adressauswahlen, Consent, Token und Outbox sind positive Ausschlüsse. Fraktionsbezogene Reminder-Einstellungen enthalten keine Personen und bleiben Fachkonfiguration.
- Fachliche IDs werden erhalten; technische Zeitstempel und Zielidentitäten entstehen im Ziel. Der Austausch löscht keine zusätzlichen Zielzeilen und ist kein Tenant-Klon.
- JSON ist das kanonische Roundtrip-Format. Bestehende tabellarische Importe bleiben Legacy-Eingangsadapter, solange kein Verlustfreiheitsnachweis vorliegt.

### Folgejahrübernahme: Querschnittsvertrag

- Vorschau und Erstellung verlangen gemeinsam `waste-management.tours.manage` und `waste-management.scheduling.manage`; Mandant, CSRF und Eingaben werden serverseitig geprüft. Ein Zieljahr aus dem Client wird abgelehnt.
- 1.000 Touren und 100.000 kopierrelevante Beziehungen sind zentrale inklusive Grenzwerte. Eine Überschreitung liefert in Vorschau und Erstellung `batch_limit_exceeded` ohne Teilverarbeitung.
- Der Vorschau-Fingerprint schützt vor veralteter Bestätigung. Planungsrelevante Tabellen bleiben zwischen Revalidierung und Commit gegen konkurrierende Writes gesperrt. Inzwischen entfallene Ersatzressourcen werden bei der Revalidierung toleriert, damit `preview_stale` die aktualisierte Vorschau liefert. Stabile IDs ermöglichen Commit-/Response-Recovery und abweichend belegte IDs liefern `target_identity_conflict`.
- Genau ein datensparsames Audit-Ereignis fasst Quell- und Zieljahr, Erstellungs-/Bestandsmengen und technische Ressourcen-IDs zusammen. Namen, Termine und Adressdaten werden nicht protokolliert.

### Remote-Content-Vertrag der Anwenderdokumentation

- Die serverseitig konfigurierte HTTPS-Basis ist die einzige erlaubte Remote-Quelle. Redirects,
  fremde Origins, zu große Antworten und unerwartete Content-Types werden fail-closed abgelehnt.
- Upstream-Anfragen enthalten keine Cookies, Tokens, Mandanten-, Benutzer-, Datensatz- oder
  Search-Parameter. Logs enthalten nur Seiten-ID, begrenzten Fehlercode und HTTP-Status.
- Raw HTML ist deaktiviert. Bilder bleiben auf den Dokumentations-Origin begrenzt; Links verwenden
  sichere Protokolle und öffnen externe Ziele mit `noopener noreferrer`.
- Hinweisfeld, Overlay, Lade- und Fehlerzustände verwenden i18n-Schlüssel sowie die bestehenden
  Radix-/Studio-Primitives für Fokusfalle, Escape und Fokusrückgabe. ETag und begrenztes privates
  Browser-Caching vermeiden unnötige Abrufe ohne eine persistente Studio-Cache-Schicht.

### Pflegevertrag der lokalen Dokumentation

- Jede aktuelle Seite besitzt genau einen fachlichen Bereich und wird von dessen Index aus erreichbar gehalten.
- Änderungen an Architektur, Implementierung, Betrieb, stabilen Verträgen oder Governance aktualisieren im selben PR die jeweils führende Quelle.
- Bereichsindizes nennen Autorität und Pflege-Trigger; ein Link aus einem anderen Bereich erzeugt keine zweite Ownership.
- Maschinenlesbare API-Schemata sind gegenüber erläuternden Referenztexten führend. Kanonische ADRs sind gegenüber Legacy-Entscheidungsdokumenten führend.
- `docs/reports/`, `docs/pr/`, `docs/staging/`, `docs/changelog/` und `docs/superpowers/` sind Evidenz oder Historie, keine aktuellen Handbücher.
- `docs/user-documentation/` ist ein separater Integrations- und Synchronisationsbereich für die externe Anwenderdokumentation und wird nicht in die lokale technische Wissensbasis eingemischt.
- Die Wiki-Publikation folgt der versionierten Positivliste. Markdown-Dateien werden im Wiki-Root unter deterministischen bereichspräfixierten Slugs gerendert; interne Links und Anker werden auf diese Slugs transformiert.
- Home führt zuerst über konkrete Aufgaben, danach über kritische Einstiege und Bereiche. Die Sidebar bleibt auf kanonische Einstiege begrenzt; einzelne Unterseiten werden über Bereichsindizes erschlossen.
- Nicht-Markdown-Dateien und nicht publizierte Repository-Ziele werden als Quellartefakte gekennzeichnet und absolut auf das Repository verlinkt. Bilder dürfen als Raw-Assets eingebettet werden, gelten aber nicht als Wiki-Seiten.
- `pnpm check:docs` validiert die aktuelle Positivliste blockierend gegen relative Linkziele, Erreichbarkeit ab `docs/README.md`, ADR-Datei/Index-Parität, Slug-Kollisionen, transformierbare Wiki-Links und die erzeugten Einstiege. Historische sowie externe Bestände bleiben bewusst außerhalb dieses Gültigkeitsbereichs.
- `docs/` bleibt die einzige redaktionelle Quelle. Der Wiki-Sync ersetzt seine abgeleitete Arbeitskopie vollständig und bricht vor dem Push ab, wenn Transformation oder Navigation inkonsistent sind.
- Der Rolloutvertrag bleibt pfadstabil und ausschließlich unter `docs/guides/studio-rollout-process.md` normativ.

### Inhaberschaft, Autorisierung und Audit

Die gemeinsame Aktion `content.transferOwnership` gilt für aktivierte redaktionelle Typen mit bestätigtem Mainserver-Transfervertrag. Bei Baustellen und Stellenanzeigen bleiben Modulaktivierung und exakte Typzuordnung vor dem Provider-Write verbindlich. Gutscheine und ihr Einlöseort behalten beim Transfer denselben Datenanbieter.

- Zielsuche und Übertragung verlangen Read, Update und `content.transferOwnership` am selben aktuellen Quellinhalt. Bei Sammelaktionen wird jeder Datensatz neu geprüft. Update allein verleiht kein Transferrecht.
- Bei drei passenden Freigaben erlaubt Scope `all` den frisch gelesenen Quell-DataProvider ohne Lifecycle- oder Credential-Abhängigkeit vom bisherigen Principal; `own` und `organization` verlangen Bindungsevidenz nur zum Nachweis ihres engeren Source-Scopes.
- Der autorisierte Actor führt Pre-Read, Provider-Write und Source-Re-Read aus. Aktivstatus, eindeutige Bindung und verwendbare Credentials bleiben ausschließlich Anforderungen an den Ziel-Principal.
- Aktueller Inhaber ist der gegenwärtige Owner beziehungsweise Mainserver-DataProvider, niemals eine Rekonstruktion aus Audit oder Historie.
- Transferaudits verwenden die Coverage `studio_mutations` und technische Principal-, Provider-, Operations- und Binding-Referenzen ohne E-Mail-Adressen oder Secrets.
- Bestätigte Upstream-Erfolge werden durch lokale Folgefehler nicht als Rollback dargestellt.

### Gemeinsame Editor-Orchestrierung

- Frameworkfreie Verträge bleiben vom React-Lifecycle getrennt. Die einzige neue Richtung ist `@sva/studio-ui-react` zu `@sva/plugin-sdk/content-media`.
- Ein partieller Medienreferenzfehler speichert den bereits angelegten Inhalt nicht erneut. Der gemeinsame Controller hält ausschließlich den idempotenten Reference-Retry und räumt aufgelöste lokale Objekt-URLs auf.
- Map-Konfiguration wird für den globalen Host-Fetch dedupliziert; ein fehlgeschlagener Read wird nicht dauerhaft gecacht. MapLibre-Runtime und CSS bleiben bundlelokal.

### SSF-Runtime-Konfiguration: Security, Datenschutz und Aktualität

- Der interne Leseendpunkt akzeptiert nur ein Keycloak-Service-Token mit fester
  Audience und `ssf.runtime-configuration.read`; Browserzugriffe sind
  ausgeschlossen. Die angeforderte Instanz muss zum von SSF validierten Kontext
  passen.
- SSF-Benutzertokens verwenden `studio_tenant_id`, `ssf_roles` und
  `ssf_permissions`; Permissions sind autoritativ. Die Studio-Rootrolle
  `instance_registry_admin` wird nur an der Integrationsgrenze als SSF-
  `system_admin`, die tenantlokale Studio-Rolle `system_admin` als SSF-
  `tenant_admin` eingeordnet. Gäste bleiben im SSF-Sessionmodell. Access-Tokens
  gelten standardmäßig fünf und höchstens zehn Minuten.
- Die vier von Studio verwalteten SSF-Claim-Attribute müssen im
  Keycloak-Benutzerprofil eindeutig, mit korrekter Ein-/Mehrwertigkeit und
  admin-only Sicht-/Bearbeitungsrechten deklariert sein. Die Projektion erhält
  alle fremden Profilfelder und bestätigt deren semantischen Erhalt im
  Read-back. Readiness prüft den admin-only Vertrag erneut und bleibt bei Drift
  gesperrt, weil Keycloak nicht deklarierte Attribute bei Benutzerwrites
  verwerfen oder freigegebene Attribute Benutzern zur Bearbeitung anbieten kann.
- Ein aktivierter, exakt konfigurierter Bootstrap-Admin erhält `active` nur als
  Insert-Startwert. Reconcile und Konfliktpfade dürfen bestehende lokale
  Account-Status weder aktivieren noch herabstufen; alle anderen JIT-Accounts
  starten weiterhin `pending`.
- Konfigurations-Reads und -Writes prüfen die festgelegten
  `ssf.configuration.*`-Actions. Systemadmin und Mandantenadmin sind Personas
  mit Default-Grants; kundenspezifische Rollen werden nicht durch Prüfungen auf
  feste Rollennamen ausgeschlossen. Root-Reads verwenden die ausschließlich
  plattformverfügbaren Actions `ssf.configuration.tenant.inspect` und
  `ssf.configuration.tenant.provenance.inspect`; Tenant-Reads verwenden die
  getrennte tenantverfügbare Action `ssf.configuration.tenant.read`.
- Die Benutzerclaims `studio_tenant_id`, `ssf_authorization_revision`,
  `ssf_permissions` und `ssf_roles` sind seit der Produktentscheidung vom
  27.09.2026 als Voraussetzung für Gesprächszugriff **deprecated**. Der
  SSF-Consumer soll reguläre Keycloak-Nutzer ohne zusätzliche Benutzerprojektion
  zulassen und den Tenant aus dem verifizierten Aussteller und Login-Verzeichnis
  bestimmen. Umsetzung: [SSF #438](https://github.com/smart-village-solutions/smart-speech-flow/issues/438).
  Studio erzeugt die Legacy-Felder bis zur geprüften Consumer-Migration weiter;
  Runtime-Revisionsfelder, Service-Autorisierung und gesonderte Verwaltungsrechte
  bleiben bestehen. Diese Änderung verändert keine produktiven Readiness-Gates.
- Im bisherigen Kompatibilitätsbetrieb werden effektive tenantgebundene
  `ssf.*`-Permissions mit einer tenantweiten
  Revision aus Studio-IAM in den SSF-Client des gemeinsamen Tenant-Realms
  projiziert. Studio und SSF verwenden dort dieselbe Benutzeridentität und
  dasselbe OIDC-`sub`. Vor
  relevanten Änderungen bleiben Client und SSF-Readiness bis zu erfolgreichem
  Reconcile, Session-Widerruf und Verifikation gesperrt. Token- und Runtime-
  Revision werden vom bisherigen Consumer verglichen; dieser Benutzervergleich
  ist für Gespräche deprecated und entfällt mit SSF #438.
- Das installationsweite SSF-Service-Token wird im Studio-Root-Realm
  ausgestellt und trägt keine Tenantrevision. Es weist ausschließlich
  Backend-Identität, Audience und `ssf.runtime-configuration.read` nach; die
  bestätigte Tenantrevision liest Studio nach der hostseitigen Tenantbindung.
- Die V2-Installationsinhalte werden mit demselben Service-Recht vor der
  Mandantenbindung gelesen. Die V2-Runtime-Konfiguration verwendet die vorhandene
  hostseitige Tenantbindung und RLS; V2-Inhalte liegen in zusätzlichen JSONB-Feldern
  der SSF-System- und Mandantentabellen. System- und Mandantenbearbeitung verwenden
  die bestehenden, getrennten SSF-Verwaltungsrechte. HTML wird vor der Speicherung
  bereinigt; die ausgelieferte Antwort wird erneut validiert und auf 1 MiB
  beziehungsweise 4 MiB begrenzt.
- Dasselbe Service-Konto verwendet für das installationsweite
  Login-Mandantenverzeichnis die getrennte Action
  `ssf.admin-login-directory.read`. Der exakte hostseitige Pfad wird vor
  Plugin-Bootstrap und Plugin-Dispatcher autorisiert; `401` und `403` werden
  über das Plattform-Audit erfasst, über den öffentlichen Ingress bleibt er
  verborgen.
- Das Verzeichnis veröffentlicht nur aktive, vollständig loginbereite Registry-Einträge
  mit ID, öffentlicher Bezeichnung, Realm und der aus `primaryHostname`
  gebildeten HTTPS-Tenant-Studio-URL. Sein schreibfreier Readiness-Pfad baut
  auf der auch vom Runtime-Zugriff verwendeten technischen Prüfung von Lifecycle,
  Tenant-Grunddatensatz, Ressourcenclient, aktiviertem Browserclient und bestätigter
  Projektionsrevision auf. Nur das Verzeichnis verlangt zusätzlich mindestens ein
  wirksam SSF-berechtigtes Subject im persistierten bestätigten Projektionszustand.
  Eine revisionsgleiche leere Projektion bleibt dadurch unveröffentlicht, während
  gültige Gäste-Sessions die Runtime-Konfiguration weiterhin abrufen können.
  Directory- und Runtime-Requests lösen keine zusätzliche Keycloak-Benutzerauflistung
  oder Projektion aus.
  Der Lifecycle stellt zuerst Clients und IAM-Projektion her, bestätigt deren Read-back
  und provisioniert erst danach den Tenant-Grunddatensatz. SSF führt weiterhin
  den Login selbst aus; Studio stellt keinen zusätzlichen Login-Handler bereit.
- Plattformgebundene SSF-Actions erhalten ihren Default-Grant für
  `instance_registry_admin` ausschließlich im Root-/Plattformkatalog. Sie
  erscheinen weder im Tenant-Katalog noch in SSF-Tenant-Tokens.
- Studio liefert nur effektive Konfiguration. Benutzerlisten, E-Mail-Adressen,
  Gast-Token, Gesprächsinhalte, Einwilligungsdatensätze, Sessions und
  Auswertungsdaten werden über diesen Vertrag nicht ausgetauscht.
- Änderungen werden ohne Draft- oder Publish-Stufe beim nächsten Abruf wirksam.
  Die Inhaltsrevision ändert sich nur, wenn sich die effektive Antwort ändert.
- HTML-Texte schließen unmittelbar aktive Inhalte wie Skripte, Event-Handler
  und gefährliche URL-Protokolle aus. Externe Bilder bleiben nach bewusster
  Produktentscheidung zulässig; der veröffentlichende Mandant verantwortet
  Zulässigkeit und erforderliche Information der Betroffenen.
- Ist die Speicherung von Gesprächsinhalten nicht erlaubt oder die Frage
  tenantweit deaktiviert, darf SSF weder fragen noch Inhalte speichern oder
  nachträglich verarbeiten.
- Auditdaten enthalten Akteur, Scope, Feldnamen, Revisionen und Ergebnis, aber
  keine vollständigen HTML-Inhalte, Tokens oder Secrets. Erfolgreiche Abrufe
  erzeugen nur strukturierte Logs und Metriken mit Korrelations-ID.

Der vollständige V1-Vertrag ist unter
[Studio–SSF-Vertrag für Runtime-Konfiguration V1](../api/ssf-studio-runtime-konfigurationsvertrag-v1.md)
dokumentiert. Die IAM- und Runtime-Grenze ist in
[ADR-057](../adr/ADR-057-ssf-service-token-und-runtime-konfigurationsgrenze.md)
entschieden. Der normative Implementierungsabgleich liegt in den OpenSpec-
Changes `add-ssf-runtime-configuration-api` und
`add-ssf-iam-permission-projection`.

Der generische Verifier erzwingt bereits RS256, Issuer, Audience und `exp`.
Die SSF-spezifische Prüfung verlangt zusätzlich `azp = ssf-runtime` und die
Client-Action `ssf.runtime-configuration.read`, aber keine menschliche
Plattformrolle. Das Feature ist standardmäßig deaktiviert. PostgreSQL-Runtime-
Reads kombinieren transaktionslokales `app.instance_id`, erzwungene RLS und
explizite Repository-Prädikate; Zwei-Tenant-Negativtests belegen diese Grenze.

### Lokale Autorisierung und externe Realm-Rollen

Externe Keycloak-Rollen sind Interop-Daten und keine Studio-Permissions.
Lesen erfordert `iam.user.read` und `iam.role.read`, Schreiben
`iam.role.write`; alle Prüfungen erfolgen serverseitig. Built-ins, Client-,
Service- und Plattformrollen bleiben read-only. `system_admin` verwendet den
gekoppelten lokalen Sonderpfad. Auditdaten enthalten keine rohen Subjects,
Tokens, Secrets oder E-Mail-Adressen.

### Kasseler Provisioning-Invarianten

- Ein nichtterminaler Create-Lauf besitzt Lease, nächsten Wake-up und Deadline.
- Plugin-, OIDC- und Lifecycle-Sollzustand wird vor dem Workerstart vollständig
  persistiert; eine fehlende oder leere Composition ist ein terminaler Fehler.
- Retry und Redelivery sind idempotent und erzeugen einen langlebigen
  Lifecycle-Reconcile-Intent statt eines ausschließlich prozesslokalen Aufrufs.
- Schlägt ein Provisionierungsschritt fehl, wird seine Transaktion zurückgerollt.
  Erst danach speichert eine neue Transaktion unter dem Instanz-Lock den
  terminalen Fehler oder einen zulässigen Retry; dafür müssen Lease und
  Attempt-Generation weiterhin zum beanspruchten Lauf passen.
- Öffentliche Veröffentlichung bleibt statusgebunden. Nur die interne
  Lifecycle-Readiness darf eine `provisioning`-Instanz prüfen.
- Logs und Evidenz enthalten Korrelation, Stufe, Routername und Hash, aber keine
  Client-Secrets, Zugangsdaten oder ACME-Inhalte.

### Tenant-Readiness, Ownership und Retry

- Readiness unterscheidet Anlage, technische Bereitstellung und Aktivierung;
  `unknown` ist niemals gleichbedeutend mit `ready`.
- Keycloak-Artefakte sind nur bei vollständigen Markern für Studio, Instanz und
  Artefaktschlüssel automatisch veränderbar. Namensgleichheit genügt nicht.
- Plan-Fingerprints binden Vertragsversion, Sollzustand und Readback. Bereits
  eindeutig nachgewiesene eigene Schritte dürfen fortgesetzt werden, fremde
  oder nicht zuordenbare Drift nicht.
- API-, Persistenz-, Log-, UI- und MCP-Grenzen verwenden stabile Codes,
  redigierte Details und Run-/Request-Korrelation. Unbekannte Fehler bleiben
  ohne blinden Retry.

### Sichere Textvorlagen für Account-Einladungen

- Tenant-Self-Service ist an `iam.invitationTemplate.manage` gebunden.
  Navigation und Route blenden die Seite ohne Recht aus; GET und PATCH prüfen
  das Recht erneut serverseitig. Der Instanzkontext stammt aus der Session,
  nicht aus einem Client-Parameter.
- Vorlagen sind Text, kein HTML. Erlaubt sind nur `tenantName`,
  `passwordSetupLink`, `tenantHomepageLink` und `linkExpiresIn`; der
  Passwortlink muss genau einmal vorkommen.
- Freie URI-Schemata, Markup und unbekannte Platzhalter werden vor Persistenz
  abgewiesen. HTML entsteht ausschließlich serverseitig aus escaped Freitext
  und zwei kontrollierten Links.
- Logs und Audit enthalten nur Instanz, Revision, Ergebnis und sichere
  Fehlercodes, niemals Nachrichtentext, Empfänger, Action-Token oder Link.
- Bei Einladungen gilt die Instanzvorlage vor der allgemeinen Studio-Vorlage und
  anschließend der Text des aktiven Keycloak-Themes. Vererbungswerte müssen
  dafür nicht in den Instanzdatensatz kopiert werden.
- Speichern und Reset committen zunächst den revisionsgebundenen Studio-Stand.
  Der Abgleich überträgt die drei deutschen Einladungsschlüssel oder entfernt
  ihre Realm-Overrides für den Rückfall auf das aktive Theme.
- Bei Erstversand und erneutem Versand läuft derselbe Abgleich automatisch.
  Ein fehlgeschlagener Abgleich behält die Studio-Quelle. Erst ein bestätigter
  Zielstand gibt die konkrete E-Mail frei.
- Die systemweite Zielvorgabe ist vom Vorlagentext getrennt; `NULL` und
  Bestandskonten ohne gespeicherten Zweck bedeuten `studio`. Ein berechtigter
  Ersteller kann für ein neues Konto `studio` oder `ssf` auswählen. Rollen,
  Empfängeradresse und frei eingegebene URLs bestimmen das Ziel nicht.
- Für `ssf` stammt die exakte HTTPS-URI `/login` allein aus dem installierten
  OIDC-Plugin-Vertrag. Der Client im zugeordneten Tenant-Realm muss vor dem
  Versand bereit sein; sonst wird keine Einladung versendet.

### Build-Zeit-Plugin-Grenze

Laufzeitflags deaktivieren keine ausgelieferten Fähigkeiten. `studio` und `ssf` behalten ihre festen Build-Auswahlen. Ein manueller Build kann optional eine explizite Workspace-Plugin-Menge verwenden; daraus entstehen Katalog, Route, Server-, Job-, Mainserver- und IAM-Beiträge gemeinsam. Unbekannte, doppelte oder widersprüchliche IDs stoppen den Build. Die Auswahl wird im Manifest und OCI-Fingerabdruck gebunden; Image-Prüfung gleicht sie mit Chunk-Provenienz und Paketbestand ab.

### Waste-Plugin-Runtime-Grenze

- `@sva/plugin-waste-management` enthält Browser-UI und deklarative Beiträge. Serverseitige Waste-Handler, Fachoperationen, Datenquellen-/Provisionierungsadapter und Auditprojektionen liegen in `@sva/waste-management-runtime`.
- Die Studio-App komponiert am vorhandenen Snapshot-Ladepunkt explizite Hostfähigkeiten. Der Plugin-Handler erhält den vom generischen Dispatcher geprüften Actor-, Session- und Organisationskontext, statt Authentifizierung erneut aufzurufen.
- Authentifizierung, Tenantbindung, Berechtigungen, CSRF, Audit-Ausgabe, Queue und tenantgebundenes `withInstanceDb` bleiben Hostverantwortung. Die Waste-Runtime hält ihre Lifecycle- und fachlichen Zusatzprüfungen.
- Die Tour-Zuordnung hält ihren Entwurf während einer Access-Revalidierung passiv im Browser. Der bestehende Session-Access-Snapshot bindet die Wiederaufnahme an dasselbe Konto, denselben Mandanten, dieselbe Organisation und bestätigtes Leserecht sowie `waste-management.tours.manage`. Ein Kontextwechsel oder der Verlust dieser Rechte verwirft den Entwurf. Wechsel des Snapshots unterbrechen die nächsten Schritte eines laufenden Speichervorgangs. Jeder Schreibrequest durchläuft weiterhin die serverseitige Prüfung.
- Der Abholort-Editor bestätigt Zuordnungsänderungen über einen frischen Read der Ortsübersicht, nachdem alle zugehörigen Schreibanfragen abgeschlossen sind. Bei unklarem Ergebnis bleibt die nächste Aktion ein Read. Eine Wiederholung nach bestätigtem Teilerfolg schreibt nur die Änderungen, die im neu gelesenen Bestand noch fehlen.
- Allgemeine Instanz- und Jobpfade enthalten keine Waste-ID-Sonderfälle. Ein Profil ohne Waste muss deshalb ohne Waste-Pakete booten und generische Instanz-/Jobzugriffe bereitstellen können.

### SSF-Sprachkatalog und Ausfallverhalten

- Sprachoptionen der SSF-V2-Inhaltsverwaltung stammen aus dem serverseitig
  geladenen SSF-Endpunkt `/api/languages/supported`; der Browser ruft den
  Nachbarsystem-Endpunkt nicht direkt auf.
- Die Katalogantwort wird strukturell validiert und nicht in Studio persistiert.
  HTTP-Fehler, ungültige Daten und Zeitüberschreitungen führen zu einem
  expliziten nicht verfügbaren Katalogzustand, nicht zum Fehlschlag des gesamten
  Inhaltsreads.
- In diesem Zustand bleiben gespeicherte Sprachen und deren Texte erhalten und
  bearbeitbar; Änderungen und Ergänzungen von Sprachen sind deaktiviert.

## Bus-API-Key-Verwaltung

Bus-Key-Antworten einschließlich Fehlern sind `no-store`. Der Server projiziert ausschließlich bekannte Metadaten und filtert Labels exakt; nur die Erstellantwort enthält den einmaligen Klartext-Key. Kontakt-E-Mail, Key, Hash und Admin-Token werden nicht auditiert oder geloggt. Audit verwendet `instance_reconfigured` mit `area: bus_api_keys`, Aktion, Ergebnis, Key-ID sowie bestehender Akteur-/Request-ID. Der Browser hält Klartext nur im flüchtigen Komponentenstatus, verwirft ihn beim Schließen und Instanzwechsel und ignoriert alte Antworten auch bei A–B–A-Navigation. Writes haben keine automatischen Retries; unklare Ergebnisse führen zu Metadaten-Readback. Inklusive Datumswerte werden als UTC-Beginn des Folgetags berechnet; historische Zeitanteile bleiben exakt sichtbar.

## Autorisierungsgrenze und Diagnostik der stillen Credential-Recovery

Der CSRF-geschützte POST-Refresh darf als interne Reparatur ausschließlich dieselbe bereits organisationsgebunden verifizierte Credential-Version zurücksichern. Die vorhandene Content-Autorisierung und eine aktuelle aktive Membership sind erforderlich; ein Redakteur erhält dadurch weder `iam.org.write` noch die Möglichkeit, beliebige Werte, Zielaccounts oder Principals zu setzen. Aktive Organisation, technischer Account, Keycloak-Marker, gespeicherte Bestandteile und aktuell eindeutige Bindung müssen übereinstimmen. Historische oder widerrufene Versionen, komplette abweichende Bestände, ausstehende Freigaben und Schlüsselprobleme bleiben fail-closed unverändert.

Die Rücksicherung ist lokal atomar, verwendet die organisationsgebundene Verschlüsselung und schreibt den Auditnachweis im selben Commit. Sie ändert keine Rollen, Subjects, Ownership oder externen Credentials und behauptet keinen neuen Verifikationszeitpunkt. Ein bedingter Marker im vorhandenen Sync-State verhindert wiederholte automatische Reparatur über Tabs und Prozesse hinweg. Die normale Retry-Taktung und explizite manuelle Refreshmöglichkeit bleiben erhalten.

Supportangaben sind eine explizite Allowlist: Instanz, Funktion/Inhaltstyp, Zeitpunkt mit Zeitzone, stabiler Fehler-/Ursachencode, Request-Korrelation und Recovery-Ergebnis. Keine Credentialwerte, Tokens, Fingerprints, Account-/Subject-IDs, Rohantworten oder personenbezogenen Benutzerdaten. Die Oberfläche übersetzt die Ursache in de/en, hält zugängliche Status-/Fehlermeldungen und einen selektierbaren Clipboard-Fallback bereit und nennt `support@smart-village.solutions`. Versand und Upload werden nicht ausgelöst.

Die Credential-Recovery prüft nach der externen Lesephase Session und Organisationskontext erneut über die Auth-Middleware sowie das aktuelle Inhaltsleserecht über den bestehenden revisionsgebundenen Permission-Reader. Die gelieferte Revision wird in der gesperrten Credential-Transaktion vor dem Write verglichen; vor dem Inhalts-Retry werden Session, Kontext und Leserecht erneut validiert. Ein nicht belastbarer Nachweis verwirft die Fortsetzung.

Für den Credential-Commit werden die vorhandenen Instanz- und Benutzerrevisionszeilen in fester Reihenfolge mit `FOR SHARE` bis zum Transaktionsende gesperrt. Fehlende Zeilen werden vorher mit dem bisherigen impliziten Startwert `1` angelegt. Die bestehenden Revisions-UPSERTs für Rechteänderungen werden dadurch serialisiert: Ein früherer Rechteentzug führt nach dem Warten zum Revisionskonflikt und verhindert die Rücksicherung; ein späterer Rechteentzug kann erst nach dem Recovery-Commit abschließen. Die normalen Permission-Reads bleiben ohne zusätzliche Sperren. Keine Schemaänderung.

## Medien-Tags und Scan-Vertrauensgrenze

Der bei der Initialisierung gewählte Eingang bindet den Scan-Vertrag. Nur Uploads aus `.quarantine/` werden im Verarbeitungsjob gescannt und erhalten nach erfolgreicher Veröffentlichung unter einem separaten Original-Key `technical.scanStatus = clean`; das gilt auch nach späterem Abschalten des Upload-Schalters. Bereits ausgestellte öffentliche Uploads behalten beim regulären Übergang ihren bisherigen Lebenszyklus und erhalten durch den später aktivierten Schalter keinen Scan-Nachweis für einen noch überschreibbaren Original-Key. Für diese Medien bleibt die gewählte Sichtbarkeit auch nach Deaktivierung des Scanners unveränderlich; die vorhandene Metadaten-API weist einen Wechsel vor jedem Schreibzugriff ab. Ein neuer Upload mit anderer Sichtbarkeit bleibt möglich, ebenso normale Metadatenpflege. Bestandsmedien ohne diesen Nachweis behalten ihren bisherigen Änderungsvertrag (Produktentscheidung vom 21.10.2026).

Tags bleiben validierte globale Asset-Metadaten mit bestehender Instanz-/IAM-Grenze. Sie erweitern keine Berechtigungen; Tagwerte werden nicht geloggt. ClamAV bleibt als GPLv2-Dienst über das dokumentierte Scan-Protokoll vom EUPL-Code getrennt, ohne `libclamav`-Linking. Das Scan-Gate akzeptiert ausschließlich vollständig geprüfte Bytes mit bestätigter Signaturaktualität. Ein Scanner-Ping ist kein Aktualitätsnachweis; Detailregeln stehen in [ADR-068](../adr/ADR-068-clamav-als-virenscanner-fuer-medienuploads.md).

Der Dateibericht des Bestandsscans wird ausschließlich über den medienberechtigten Endpunkt ausgeliefert. Generische Job-Antworten beim Lesen und Löschen verwenden dieselbe Ergebnisredaktion; Monitoring-Rechte erweitern keine Medienrechte. Die Signaturaltersmetrik prüft dieselbe Übereinstimmung zwischen Aktualitätsnachweis und geladener ClamAV-Revision wie der Scan und meldet Ausfall oder Abweichung als Sperrwert.

### Lokale App-Kataloge: Scope, Korrekturen und Unveränderlichkeit

Feste Katalogtexte werden als globale oder kommunale Drafts gepflegt. Overrides gelten pro Sprache/Schlüssel; abweichendes kommunales Deutsch erzeugt keine anderen Overrides. Manuelle fremdsprachige Werte speichern ihren deutschen Quelldigest und dessen Bestätigung. Bei geändertem tatsächlichem Quelltext bleibt die Korrektur erhalten, neue Versiegelung verlangt aber ausdrückliche Bestätigung. Manifestimport übernimmt fehlende deutsche Defaults einmalig und überschreibt keine redaktionellen Werte.

Sessionfassade und Repository validieren Eingaben. Autorisierung/Scope stammen aus gespeicherter Session und bestehenden Guards, nicht aus Payload-Tenantwerten. Mutationen verlangen POST und CSRF, fehlende Rechte oder Berechtigungsdienste scheitern vor fachlichem DB-Zugriff. Die Repositorytransaktion ersetzt alle Instanz-/Org-/Plattformsettings lokal; RLS trennt Organisationskataloge und den Instanzkatalog. Letzterer setzt einen verifizierten Systemadmin ohne aktive Organisation und die jeweilige Katalogberechtigung voraus. Globale Drafts sind kommunal nicht lesbar. Fehlermeldungen enthalten sichere Codes statt Katalogtexte, Digests oder Secrets.

Draftänderungen vergleichen die erwartete Revision. Versiegelung sperrt die Draftzeile, prüft alle angebotenen Sprachen und legt genau einen vollständigen Satz mit gemeinsamer monotoner Revision an. Identischer Retry findet denselben Satz; Payload und Prüfsummen bleiben durch DB-Rechte und Trigger unveränderlich. Kein Netzwerkaufruf unter der Sperre. JSON verwendet ASCII-Keysortierung, unveränderte gültige Unicodewerte und sichere Ganzzahlen; unvollständige Sätze, ungültige Platzhalter und ungeklärte Korrekturen werden atomar abgewiesen. Lokale Versiegelung ist keine externe Veröffentlichung; die 90-Tage-Frist dynamischer Übersetzungen gilt hier nicht.

### Mehrsprachigkeit: lokale Modul- und Secretgrenzen

Kommunale Katalogoperationen verlangen zusätzlich zu Session, aktiver Organisation und Action den bestehenden `readConfiguredPluginTenantAccess`-Entscheid. Inaktivität, Suspendierung, fehlende/ungültige Evidenz und blockierte Bereitschaft verweigern Zugriff; Registryausfall scheitert geschlossen. Globale Standard-/Manifestoperationen benötigen weiterhin den Plattformguard und keine beliebige Tenantaktivierung.

Der DeepL-Key stammt ausschließlich aus `secret_config_ciphertext` des eigenen Schnittstellendatensatzes, verschlüsselt über den bestehenden Field-Protection-Pfad mit Datensatz-AAD. Browser und Pluginjobs erhalten nur Konfigurations-/Statusmarker. Key-/Tarifänderung verwirft den Prüfnachweis. Modulreaktivierung darf den weiterhin gültigen Nachweis derselben Zugangskonfiguration wiederverwenden. Eine verspätete Sprachenantwort kann nur ihre exakte Konfigurationsrevision aktualisieren; Modul-/Lifecycle- und Schnittstellensperren schützen Mutationen gegen gleichzeitigen Entzug oder Sprachwechsel. Der einzige externe Aufruf in 2E ist die ausdrückliche Sprachenabfrage; Fehlercodes sind begrenzt, Anbietertexte und Secrets werden nicht protokolliert oder ausgeliefert.

Der lokale Handler führt `provision`/`reconcile`/`readiness` sowie lokale `suspend`/`reactivate` für die Katalogbasis aus. Eine fehlende Schema-/aktive Instanzprüfung blockiert; ein fehlender Anbieterkey degradiert lokale Bereitschaft, ohne Einrichtung und vorhandene autorisierte Texte zu sperren. Lokale Suspendierung und Reaktivierung nutzen dieselben Generationen und Claims; erfolgreiche Reaktivierung mit gültigem Schema öffnet auch bei fehlendem Anbieter den Zugang zur Einrichtung. Ergebnisse sind als `localOnly` markiert; Remoteabschaltung ist damit nicht bestätigt. Vorhandene Lifecyclegeneration, Claim, Queue und Accessguard bleiben führend; kein zusätzlicher Statusautomat. Nach bestätigter Suspendierung erzeugt Modulabwahl keinen zweiten Pendingauftrag; Wiederzuordnung erhält den Suspendzustand bis erfolgreicher Reaktivierung. Die zugehörigen PostgreSQL-Tests nutzen kontrollierte Abschlussresultate, keine Remoteabnahme.

### Mehrsprachigkeit: Editor- und Transportgrenzen

Der lokale Editor verwendet getrennte kommunale Read-/Write-/Publishrechte und den bestehenden Root-Guard für Standards/Manifestimport. GET liest ausschließlich; POST verlangt CSRF, höchstens 1 MiB vor JSON-Parsing und eine Bindung an den zuvor gelesenen Sessionbereich (`X-SVA-Catalog-Scope`). Instanz/Organisation werden weiterhin ausschließlich aus der gespeicherten Session abgeleitet; Header und Payload können keinen Bereich wählen. Ein Kontextwechsel führt zu Konflikt vor Mutation.

Revisionskonflikte erhalten ungespeicherte Eingaben. Ein bewusster Neuladevorgang verwirft sie; Schlüssel-/Sprach-/Basiswechsel sind währenddessen gesperrt. Eigene Overrides, geerbte Werte und erlaubte Leerwerte bleiben unterscheidbar. Ein manueller fremdsprachiger Wert mit geänderter tatsächlicher deutscher Quelle blockiert die Versiegelung bis zur bewussten Bestätigung. Lokale Prüfstände werden unveränderlich und ohne Publikationsbehauptung angezeigt; spätere Drafts verändern sie nicht. Es entstehen weder neue Tabellen noch ein zweiter Release-/Workflowpfad.

### Deutsche App-Textbasis und Sprachverwaltung (Abschnitt 2D)

Kommunale deutsche App-Texte verlangen das optionale Host-Modul „App“ und `app-texts.catalog.read/write/publish`. Der gemeinsame Einstieg „App → App-Texte“ erlaubt auch reine Übersetzungsrollen mit aktivem Mehrsprachigkeitsmodul. Die Sprachwahl steuert die Bearbeitung. Jede Aktion verwendet weiterhin die bestehenden Rechte ihres Sprachpfads. Root pflegt unter `/admin/app-translations` ausschließlich deutsche Standards. Derselbe Katalogeditor/Repositorybestand liefert eine serverseitig begrenzte deutsche Projektion; Deutsch-only-Prüfstände benötigen keine Fremdsprachen. Der Pluginmodus bearbeitet ausschließlich aktuell freigegebene Fremdsprachen mit eigenen Pluginrechten und dem bestehenden Zugangsvertrag. Deutsch und Übersetzungen werden nicht dupliziert.

Seit Abschnitt 2E liegen Sprachwahl und Anbieterprüfung im bestehenden instanzgebundenen DeepL-Schnittstellendatensatz. Die Root-Sprachroute/-API und beide Sprachtabellen aus 0108 sind durch Migration 0109 abgelöst; Altzuordnungen bleiben als Rollbackdaten erhalten. Einrichtung erfordert `integration.manage`, aktuelle Instanz und zugewiesenes zugängliches Modul. Die Sprachabfrage ist ausdrücklich, begrenzt und an die exakte gespeicherte Konfigurationsrevision gebunden. Der API-Key bleibt verschlüsselt und serverseitig; feste offizielle Hosts und Redirectsperre verhindern eine frei wählbare Übermittlung. Es gibt keinen gemeinsamen Environment-Key. Neue abhängige Katalogmutationen verlangen eine geprüfte Konfiguration und ausgewählte technisch unterstützte Sprachen unter Transaktionssperre. Einrichtung und bestehende autorisierte Texte bleiben bei Providerstörungen erreichbar. Automatische feste Textübersetzung wird durch Abschnitt 2F ergänzt; Main-Server-/Appauslieferung und Studio-Lokalisierung bleiben offen.

Die DeepL-Sprachauswahl umfasst alle stabilen Ziele der aktuell geprüften instanzgebundenen Anbieterantwort, alphabetisch nach lokalisiertem Namen und nach BCP-47-Sprachstamm gruppiert. Je Sprachstamm wird genau ein Ziel gespeichert. Katalogkennungen sind kanonisch und auf 32 Zeichen begrenzt; Listen auf 500 Einträge. Der historische Pilotumfang ist keine Positivliste. Varianten außerhalb des bisherigen Umfangs behalten ihre exakte Kennung; vorhandenes `en` plus `englishVariant` bleibt kompatibel, ohne neue parallele Variantenablage oder Datenmigration. Die Anbieterbindung wird beim Speichern und bei abhängigen Katalogänderungen weiterhin serverseitig geprüft. Einrichtung und Auswahl sind noch kein Nachweis der späteren App-/HTML-/RTL-Auslieferung.

### Feste App-Texte per instanzgebundenem DeepL-Auftrag (2F)

Der bestehende Katalogentwurf erhält durch Migration 0110 nur die JSONB-Standardebene `machine_standard_values_by_locale`. `values_by_locale` bleibt die eigene Ebene. Quellart, Quelldigest und konkreter DeepL-Zielcode bestimmen die Frische; alte Korrekturen behalten ihre bisherige Bindung. Reset legt den Standard frei. Lokale Versiegelung prüft Frische und Vollständigkeit, verändert alte Releases nicht und liefert nichts an Apps aus.

`auth-runtime/src/app-translations-jobs.ts` verwendet vorhandene Studiojobs und Graphile; das Plugin registriert `app-translations.catalog-translate` mit dediziertem Start. Der Host injiziert nur den Ausführungscallback. Start und Enqueue sind atomar unter Draftsperre, Statusabfragen binden Instanz, Organisation und Vertrag. Die bestehende Queue serialisiert je Instanz. Gepinnt sind Actor, Scope, Draft, Manifest, unveränderliche Basis, Lifecycle, Credentialrevision und Zielabbildung; Queuepayloads tragen keine Texte oder Secrets. Rechte werden im Worker mit dem vorhandenen direkten SQL-Lesepfad innerhalb der aktuellen Transaktion erneut aufgelöst.

Vor Anfrage und Commit werden Claim/Attempt/Worker, Heartbeat, Abbruch, aktive Mitgliedschaft und Konfiguration erneut geprüft. DeepL-I/O liegt außerhalb der Schreibtransaktion. Werte, Revision und Jobcheckpoint committen gemeinsam; die bestehende Jobsteuerung bewahrt auch direkt gespeicherte Checkpoints nach Fehlern. Nach externem Edit kein Rebase. Maximal 50 Einheiten/100 KiB je Anfrage, 30 Sekunden, 4 MiB Antwort und drei Jobversuche. Platzhalter und literale Tags werden reversibel geschützt und positionsbezogen validiert; Arrays werden erst vollständig geschrieben. Vor Commit kann eine Wiederholung erneut Anbieterkosten verursachen; nach Commit werden fertige Batches nicht erneut angefordert.

### Technischer Main-Server-Übersetzungsaufruf

Der begrenzte Nachrichtendienst verwendet die gemeinsame JWT-Kryptoprüfung und prüft `azp`/konkretes `sub` gegen vertrauenswürdige Metadaten der bestehenden Main-Server-Verbindung. Eine menschliche Anmeldung, Clientname oder Request-Mandant genügt nicht; zusätzliche Übersetzungsrollen und eine parallele Bindingregistry entfallen. Der Adapter greift nur auf instanzgebundene Konfiguration zu und wählt keine Organisation aus. Die ausgehende Organisationsidentität wird nicht als eingehender Serviceaccount vorausgesetzt. Prüfung von Modul, Sprache und Konfiguration vor Anbieterarbeit und Antwort, begrenzte Requests/Deadline und die bestehende Bulk-Ratenbegrenzung schützen den direkten Dienst. Keine dynamischen Texte in Studio persistieren oder loggen. Vertragsdetails und noch offene Live-Evidenz stehen in [ADR-070](../adr/ADR-070-mainserver-uebersetzungsdienst-an-bestehender-verbindung.md).

Die Moduloperationen `provision`, `reconcile` und `reactivate` richten diese Bindung automatisch über die öffentliche, Keycloak-bestätigte Identitätsauskunft des administrativ zugeordneten Mainservers ein. Readiness bleibt lesend. Die Auskunft enthält ausschließlich technischen Principal und Studio-Ziel, keine Token oder Secrets. Studio prüft Public-HTTPS-Ziele, feste Audience und Instanz sowie die technische Route auf dem Instanzhost oder der zentralen `SVA_PUBLIC_BASE_URL`. Eine abweichende bestehende Bindung wird nicht überschrieben. Instanz-/Modulsperren, konkreter Lifecycle-Auftrag und `xmin`-Vergleich verhindern die Übernahme nach Widerruf oder Zuordnungswechsel. Reaktivierung darf nur innerhalb ihres beanspruchten Auftrags vorbereiten; der Dienst bleibt bis `active` gesperrt. Ein Zuordnungswechsel beziehungsweise die Deaktivierung entfernt die alte Freigabe. Kein neues Datenbankschema oder öffentlicher Pluginvertrag; die bestehende hostinjizierte Laufzeit übernimmt den Anschluss. Siehe [ADR-070](../adr/ADR-070-mainserver-uebersetzungsdienst-an-bestehender-verbindung.md).

## Gutscheinidentität und Save-Bestätigung

Bestehende Gutschein-Datenbank-IDs werden im verschachtelten Input erhalten; `payload.id` bleibt die ergänzende fachliche Identität für Rückzuordnung und Recovery. Die Vorbereitung ist an aktuellen Gesamtbestand, Formular und Principal-Kontext gebunden. Mit dem korrigierten Mainserver entfällt der Reset von Kontingenten und Einlösungen; die pauschale Anbietertyp-Sperre ist nicht mehr erforderlich. CSRF, Idempotenz und Operationsjournal bleiben im vorhandenen Host-Vertrag. Der vorbereitete vollständige Sollzustand bleibt serverseitig im bestehenden Idempotenzdatensatz. Recovery prüft ihn vor Referenzänderungen und Erfolgsbestätigung gegen den gelesenen Gesamtbestand; ausschließlich die beim Write neu erzeugten technischen Payload-Felder `studioUpdatedAt` und `studioUpdateId` sind ausgenommen. Eine eindeutige Ablehnung vor dem Write lässt den Editor korrigierbar, ein unklarer Schreibausgang bleibt gesperrt. Medienreferenzen und Core-Historie werden nach eindeutiger Rückzuordnung erhalten. Siehe [Gutscheinreferenz](../reference/vouchers.md).

Normale Ortsänderungen verwenden ausschließlich den typisierten POI-Write ohne `vouchers`. Bestehende Gutscheine, Kontingente und Einlösungen bleiben durch den aktuellen Mainserver-Vertrag erhalten; der Ortseditor reserviert keine Gutschein-Vorbereitung und schreibt keine Gutschein-Identitäten oder -Referenzen. Die bestehende Autorisierung von `poi.update` prüft den tatsächlichen Ortsanbieter statt einer zusätzlichen Gleichsetzung mit dem Anbieter des handelnden Administratorkontos. Eingeschränkte Konten erhalten dadurch keine zusätzlichen Rechte. Historische `X-SVA-Voucher-Reset-*`-Requests werden vor jeder Mutation mit `409 poi_editor_reload_required` abgewiesen. Gutschein-Inhaltsänderungen behalten ihren dedizierten Aggregatpfad mit Anbieterprüfung, vollständiger Rechteprüfung, Fingerprint und Readback. Die Lösch- und Ownership-Transfer-Sperren für Orte mit Gutscheinen bleiben bestehen.

Die endgültige Gutscheinlöschung läuft separat über `vouchers.delete` und den bestehenden Mainserver-`destroyRecord`-Vertrag. Sie prüft CSRF und den konkreten Datenanbieter-Principal, schreibt keinen POI-Gesamtbestand und wiederholt die Mutation nicht automatisch. Der Bestätigungsdialog weist auf mögliche Restdaten und verwaiste Verknüpfungen hin; diese akzeptierten Folgen sind keine Löschsperre. Allgemeine Core- und GenericItem-Pfade bleiben für Gutscheine gesperrt.

## Scopegebundene UI-Revalidierung und lokale Mainserver-Readiness

Identität, Organisation und Effective Access werden als getrennte, aber generationstreue Zustände geführt. Ein alter Snapshot kann bei einem Benutzer- oder Organisationswechsel keine Aktion freigeben. Beim Wiederaufnehmen invalidiert Studio den Snapshot vor der Revalidierung; `/auth/me.permissionActions` ist keine Rechtequelle. Ein Ressourcen-`403` verursacht keinen globalen Login- oder Permission-Refresh. Explizite Snapshot-Stale-Codes invalidieren nur den zentralen Browser-Snapshot.

Die lokale Principal-Projektion enthält für persönliche und organisatorische Credentials ausschließlich `ready`, `missing_credentials`, `partial_credentials`, `verification_pending` oder `unavailable`. Sie enthält weder Secret noch Fingerprint und ruft den Mainserver nicht auf. Nicht bereite Principals können keinen Create-Schreibvorgang starten; Serverprüfung bleibt führend.

Bei `stale_mainserver_context` löscht das Plugin-SDK sein betroffenes Binding und wiederholt keinen Write. Der Core-Content-, News- und Event-Editor invalidiert die zugehörigen Freigaben, lädt Kontext und Detail nach ausdrücklicher Recovery-Aktion erneut und bewahrt den Formularentwurf. Der Nutzer startet einen weiteren Write ausdrücklich.

### News-Speicherergebnis und geschützter offener Entwurf

News hält pro Save eine stabile Operationskennung; Create verwendet diese auch
für den vorhandenen Idempotenzvertrag. Nach Transportverlust, unbekanntem
Providerergebnis oder partieller Mutation ist ein neuer Inhaltswrite gesperrt.
Die rein lesende News-Operationsroute filtert das bestehende Journal nach
Session-Instanz, Account, aktiver Organisation und konkretem Principal und prüft
aktuelle Aktionsrechte. Ein fehlender Eintrag oder HTTP-4xx beweist keine
Nichtausführung. Nur ausdrücklich vor dem Providerwrite abgelehnte Versuche
sind sicher erneut speicherbar. Ein bestätigtes Ergebnis erlaubt ausschließlich
den vorhandenen Medienreferenzabschluss; sein Retry wiederholt keinen Contentwrite.
Keine neue Persistenz oder globale Exactly-once-Garantie entsteht.
Der gemeinsame Medien-Save-Pfad erhält `not_applied` auch für nachweislich
vorgelagerte lokale Eingabe-, CSRF-, Kontext- und Autorisierungsablehnungen der
übrigen Content-Plugins. Allgemeine Provider-/4xx-Fehler tragen diesen Nachweis
nicht; ihre Uploads bleiben vor destruktiver Bereinigung geschützt.

Die bestehende Host-Leave-Boundary schützt Erstellen und Detailbearbeitung.
Bei Sessionverlust behält sie einen ungespeicherten Editor im Dokument, sperrt
und verbirgt dessen Controls und unterbindet die automatische Auth-Navigation. React `Activity` erhält dabei auch lokalen Dialogzustand und pausiert die Portal-/Fokuseffekte; ein verstecktes Fieldset allein würde Dialogportale nicht sperren.
Die Authentifizierung und ihre Rechte werden weiterhin verworfen. Anmeldung
in neuem Tab und ausdrücklich geprüfte identische Identität/Instanz/Organisation
(einschließlich abschließend publiziertem Kontext) ermöglichen die Wiederaufnahme.
Ressourcen-Principal-Reloads behalten bereits gemountete Formulare deaktiviert.
Neue Eingaben während Save/Ergebnisprüfung werden nicht als gespeichert quittiert
oder zurückgesetzt. Entwürfe bleiben ausschließlich im geöffneten Dokument;
Neuladen/Schließen besitzt keine zusätzliche lokale Draft-Persistenz.

### Integrität und Rechte für Waste-Tour-Fraktionen

UUID-Fremdschlüssel sichern Tour- und Fraktionsbezug innerhalb derselben Tenant-Datenbank. Verwendete Fraktionen sind löschgeschützt; Tourlöschung entfernt ausschließlich deren Zuordnungen. Runtime-Rollen erhalten nur SELECT auf `waste_tour_fractions`; der öffentliche Principal besitzt keine Ausführungsrechte auf den Schreibfunktionen. Während Expand schreibt ein nicht öffentlich ausführbarer Definer-Trigger die Relation, nach Contract die explizit freigegebene Definer-Funktion mit festem `pg_catalog`-Search-Path und vollständig qualifizierten Tabellen. Schema-Verifikation prüft neben Tabellenexistenz auch Typen, Fremdschlüssel, Eindeutigkeit und Revisions-Trigger. Die bestehenden Audit- und Autorisierungsgrenzen bleiben unverändert.

### Sicherheitsgrenzen der Studio-Mailvorlagen

Root-Mutationen benötigen Plattformzugriff beziehungsweise `instance.update`
und Session-CSRF. Für das Speichern und Zurücksetzen der allgemeinen Einladungs-
und Bestätigungsvorlage genügt die bestehende gültige Sitzung; diese redaktionellen
Änderungen benötigen keine zusätzliche Fresh-Reauth. Instanzgebundene
Mailvorlagen-Mutationen der Plattformadministration einschließlich Übertragen und Übernehmen behalten
Fresh-Reauth. Die Tenant-Editoren für Einladung und Bestätigung nutzen dieselbe bestehende
Sitzungs-, Actor-, CSRF- und Rate-Limit-Prüfung und bleiben auf die
Session-Instanz und `iam.invitationTemplate.manage` begrenzt. Instanz-ID und
Realm-/Credential-Zuordnung kommen ausschließlich aus der autorisierten Registry;
ein globaler Keycloak-Credential-Fallback ist ausgeschlossen. RLS schützt die
Quellen zusätzlich. Audit und Logs enthalten nur Metadaten, keine Vorlagentexte,
Empfänger, Secrets oder Action-Tokens.

Allgemeine Vorlagen werden per CAS im bestehenden serverweiten Vorlagenbestand
gespeichert; ihre RLS erlaubt Tenant-Lesen und ausschließlich globale Änderungen
aus dem Plattformkontext. Für beide Anlässe haben Instanz-Overrides Vorrang. Ein
globaler Abgleich prüft dies erneut innerhalb der Instanzsperre, bevor er Keycloak
liest oder schreibt. Quelle und Synchronisierungsmetadaten sind getrennt: Netzwerkfehler dürfen eine
Bearbeitung nicht zurückrollen. Monotone Revisionen schützen auch Reset und
anschließende Bearbeitung gegen veraltete Schreibzugriffe. Explizite Konfliktlösung
prüft beide aktuellen Textsnapshots und den kompilierten Kommunenkontext unter dem
Instanz-Lock. Keycloak bietet dafür keine atomare externe CAS: Eine direkte
Admin-Änderung zwischen letzter Prüfung und Write kann nicht vollständig verhindert
werden. Readback und der erneute Vergleich beim Versand erkennen abweichende
Ergebnisse; während des Rollout-Abgleichs sind parallele direkte Realm-Edits auszusetzen.

## SSF legal text and recording authority

`legalTexts` is optional editorial content in the v2 runtime configuration. Separate groups preserve the distinction between consent for processing and release of a recording section, including distinct guest and staff wording. Editing these texts cannot change storage mode, retention, or recording authorization. Missing translations remain explicit; draft identifiers and unresolved contacts are preserved. Existing tenant permissions and HTML sanitization apply. SSF must implement the actual interaction and evidence separately; a text revision is not a consent record. Before downgrading to an older strict content schema, restore the previous JSON without the new block.

## Baustellenplugin

Für Baustellen bleiben unbekannte Payload- und Relationsmetadaten erhalten; nicht wiederherstellbare Daten blockieren den Write. Ausdrücklich akzeptiert ist allein der Entfall nicht mehr gelesener deaktivierter Kategoriezuordnungen. Sichtbarkeit verwendet Host-Lifecycle-Rechte; Dateiverknüpfungen verwenden die vorhandene Medienverwaltung. Der ausschließlich auf Baustellen gefilterte Kategorie-Lookup wird mit `construction-sites.read` oder `construction-sites.create` autorisiert und verwendet bei expliziter Auswahl den bestehenden Principal-Resolver; ungefilterte Abfragen und Kategorienverwaltung behalten ihre eigenen Rechte. Siehe [Baustellenreferenz](../reference/construction-sites.md).

## Stellenplugin

Jobs bewahren unbekannte Payload- und Relationsfelder. Nicht vollständig wiederherstellbare Daten und möglicherweise verborgene deaktivierte Kategorien sperren Updates. Der Anstellungsarten-Lookup benötigt Job-Lese- oder Erstellrecht und verwendet exakt `generic_item_job` als Tag. Fachliche Schreibsperren schützen auch bei deaktiviertem Modul vor generischer Anlage, Umtypisierung, Statusänderung, Löschung und Ownership-Umgehung. Der Kategorien-Lookup prüft Lese- oder Erstellrechte für den ausgewählten Actor. Veröffentlichung bei Neuanlage sowie Medienrechte bei Write und Recovery werden für den aufgelösten Mutation-Actor geprüft; der bestehende Host-Scope-Vertrag bleibt maßgeblich. Jobs-Anlage, Update und Löschung serialisieren Kollisionsprüfung und Provider-Mutation über denselben vorhandenen Lock pro DataProvider; verschachtelte Locks sind dafür nicht nötig. Die Jobs-Löschverifikation liest Management-Rollennachweis und Objektabwesenheit in derselben GraphQL-Anfrage. Fehler des anschließenden Projektions-/Historienrefreshs bleiben im vorhandenen Jobs-Antwortvertrag als Teilerfolg mit Recovery erhalten. Die Jobs-Reservation enthält die ursprüngliche Sichtbarkeit, damit Update-Recovery das Lifecycle-Recht des ursprünglichen Übergangs erneut prüft, auch wenn der Provider bereits den Zielzustand meldet. Operationsmarker sind an Instanz, Account, Organisation, Principal und Credential gebunden; der Browser persistiert keine Formulardaten. Siehe [Stellenanzeigenreferenz](../reference/jobs.md).

## Recording policy, competence and authentication assurance

Recording retention is a bounded duration, not unlimited storage or an archive
migration command. The 720-hour fallback applies only to recording policy;
tenant enablement, legal text and decryption grants are separate decisions.
Studio preserves disabled/null legacy fields only for versioned compatibility.

Managed `competenceLanguages` is distinct from self-service UI locale and cannot
grant review or sworn status. Directory eligibility uses authoritative active
account state and effective tenant-wide permissions, including role/group
validity and restrictions. Labels are Unicode-bounded to the SSF contract;
identity and grant data remain strict. Backend source errors fail closed rather
than returning a stale or truncated list of eligible identities.

Authentication policy is generic Core/IAM data. Optional ordinary-login MFA and
fresh sensitive-action MFA are different requirements. UI state distinguishes
desired policy from independently verified application in Keycloak; stale jobs
cannot attest a newer request. Neither editorial wording nor an administrative
role alone is evidence that recording or a second factor is active.

See [ADR-071](../adr/ADR-071-recording-policy-and-tenant-authentication.md).

### Geometriegrenzen im Studio

Baustellengeometrien werden als versionierte GeoJSON-FeatureCollection unter einem reservierten Payload-Schlüssel geführt. Unabhängige Client-/Studio-Server-Verträge prüfen Zahlenbereiche, Normalisierung, Mengen-/UTF-8-Grenzen und Polygon-Selbstüberschneidungen; gemeinsame Verhaltensfälle sichern beide Vertrauensgrenzen. Standortpunkte und unberührte Payload-Felder bleiben erhalten. Fremdversionen blockieren reduzierte Writes. Der Mainserver speichert das vollständige Studio-Payload unverändert über seinen bestehenden Ersetzungspfad; eine zusätzliche Geometrievalidierung oder Legacy-Erhaltung im Mainserver ist nicht Teil dieses Umfangs. Lokale Fixtures beweisen keinen produktiven Roundtrip.

### Archivierte Instanzen endgültig löschen

Die lokale Instanzlöschung verlangt Root-Admin-Zugriff, CSRF-Schutz, frische Anmeldung
und die ausdrückliche Bestätigung der Instanz-ID. Die SQL-Funktion prüft Archivstatus,
bestätigten Änderungsstand, RLS-Scope, aktive Aufbewahrungssperren und ausstehende
Arbeit unter dem bestehenden Instanz-Lock. Lokale Daten und Secrets werden atomar
entfernt; globale Kataloge, andere Tenants und externe Systeme bleiben erhalten.
Ein Plattform-Audit-Eintrag überlebt die Tenant-Löschung. Der lokale Host-Cache wird
erst nach erfolgreicher Transaktion geleert. Details und verbleibende externe
Ressourcen beschreibt [der Instanzbetrieb](../operations/instance-keycloak-provisioning.md#archivierte-studio-instanz-endgültig-löschen).

### HTTP-, Token- und Browsergrenzen

Der Public-Waste-Adapter zählt tatsächliche Body-Bytes unabhängig von `Content-Length`, lehnt Übergrößen mit 413 vor dem Runtime-Handler ab und hält den Socket nur für die zustellbare Ablehnung offen. DOI-Links enthalten Rohsecrets; nur deren neu berechneter SHA-256-Hash wird nachgeschlagen. Signierte Abmeldelinks bleiben getrennt.

Studio-HTML erlaubt standardmäßig Framing nur aus derselben Origin. Der ivCampus-Pilot liefert in der Staging-Sandbox eine getrennte, öffentliche Widget-Antwort mit eigener CSP. Die Route erfordert eine wirksame Modulzuweisung und erlaubt genau die konfigurierte Campus-Origin als einbettenden Host. Das Widget übermittelt nur feste Studio-Zielpfade. Identität und Berechtigungen werden in der geöffneten Studio-Seite geprüft. Der bestehende lokale Builder-Vorschaumodus erlaubt dessen Frame-Origins profilgebunden. Der öffentliche Kalender unterstützt weiterhin Cross-Origin-iframes (`frame-ancestors *`, kein ergänzter `X-Frame-Options`-Header) sowie die zusätzliche Shadow-DOM-Einbettung und behält credential-freies API-/Asset-CORS. Tokenhaltige Auth-Antworten und öffentliche Kalenderantworten verwenden `no-referrer`, normale Studio-Antworten `strict-origin-when-cross-origin`; strengere vorhandene Policies bleiben bestehen. Die vorbereitete Script-CSP erlaubt eigene Skripte, requestbezogene SSR-Nonces und den festen Hash des Layout-Skripts ohne `unsafe-inline` oder `unsafe-eval`. Sie ist ausdrücklich Report-Only bis zur Browser- und Betriebsabnahme.

## Berechtigungen und Zustände der Mainserver-Suche

`search.read` erlaubt die Nutzung der Suche; fachliche Typ- und Ressourcenrechte bleiben unverändert. DataProvider-Gleichheit und Organisationsmitgliedschaft sind kein eigenständiges Leserecht. Die bestehende Credential-Policy bestimmt den Leseprincipal automatisch; die Auswahl wird pro Request ohne Credential-Werte gehalten und bei der abschließenden Kontextprüfung frisch verglichen. Die explizite Detailautorisierung bleibt bestehen, ein fehlgeschlagener Read führt nicht zum Ausprobieren eines anderen Principals. Trefferangaben und Facetten stammen nur aus autorisierten Detailzugriffen; die bewusst freigegebene aggregierte Ablehnungszahl enthält keine Einzelangaben. Nicht auflösbare oder technisch fehlgeschlagene Kandidaten werden nicht als Berechtigungsablehnung gezählt. Suchantworten sind privat und nicht cachebar; Schlüssel, Suchbegriffe und Dokumentinhalte gelangen nicht in technische Logs. Native Formulare, vorhandene Design-System-Controls, de/en-Texte und Status-Live-Regionen tragen die zugängliche Oberfläche. Das bestehende IAM-Modell aus Abschnitt 04 wird dabei nicht erweitert.

## Kommunaler Anwendungsarbeitsplatz

Das optionale Plugin `application-workspace` ergänzt einen Einstieg „Anwendungen“ in der Kopfzeile. Alle angemeldeten Nutzer einer wirksam aktivierten Instanz erhalten denselben instanzweiten Katalog; einzelne Zielanwendungen prüfen ihre Rechte selbst. Die Übersicht `/plugins/application-workspace` verwendet die bestehende Shell ohne Seitenleiste, während die Einstellungsseite das normale Layout behält. Die Studio-Kachel ist fest an erster Stelle und führt nach `/`.

Die ausdrücklich gemeinsame Tabler-Icon-Auswahl liegt in `@sva/studio-ui-react`, aufgebaut auf vorhandenen Popover-, Input- und Button-Primitives. Sie verwendet Outline-Icons mit Kontur 2, stabile Kennungen, Suche, Vorschau, Tastatursteuerung und semantische Tokens für alle Studio-Themes. Die Glyphen werden erst bei tatsächlicher Anzeige geladen; die Kopfzeile benötigt sie nicht. Der erste Verbraucher ist der Kacheleditor. [Figma-Komponente](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=262-5037) und Code decken neun Zustände ab.

Kacheltexte sind kommunale Inhalte mit Pflichtwerten auf Deutsch und feldweisem Sprach-Fallback; feste UI-Texte nutzen den vorhandenen Übersetzungspfad. Externe Links sind HTTPS-Ziele ohne eingebettete Zugangsdaten und öffnen mit `noopener noreferrer`. Der Arbeitsplatz teilt keine Studio-Tokens oder Cookies mit Zielanwendungen und ruft diese nicht serverseitig ab.

Der Anwendungsarbeitsplatz wird als externes Paket `@sva/plugin-application-workspace` aus einem eigenständigen Repository konsumiert. Header-Einstieg und Content-only-Layout stammen aus validierten Plugin-Beiträgen; der gemeinsame IconPicker und der instanzgebundene Speicher-/Audit-Adapter bleiben Host-Eigentum. Die bisherige Workspace-Kopie entfällt.

## Qualität eigenständiger Plugins

Der gemeinsame Vertrag QS-01 bis QS-09 im Plugin-Guide gilt unabhängig vom Repository. Externe Quellwurzeln werden ausdrücklich an die vorhandenen Boundary-, UI-, Coverage-/Regressions-, New-Code- und Komplexitätsprüfer übergeben; leere Globs, fehlende Berichte und nicht erfasste produktive Quellen sind kein Erfolgsnachweis. Strenge externe Prüfungen ändern den bisherigen Warnmodus der Workspace-Boundary-Prüfung nicht stillschweigend. Review-pflichtige Runtime-Signale werden einzeln begründet, ohne private Imports freizugeben.

Das Referenz-Plugin erzeugt öffentliche SDK-/UI-Peers aus einem festen Studio-Commit und hält deren Digests fest. Der Kandidat wird einmal gepackt, außerhalb beider Quellbäume installiert und danach mit identischen Bytes über die normalen Studio-Paket-/Katalogpfade geprüft. Die Host-Nachweise verwenden echte Redis-Sitzungen und disposable PostgreSQL-Daten; Browser-Fixtures ersetzen dabei keine API-Autorisierungsprüfung. Ein optionales Plugin darf keine feste Studio-Quellcodeabhängigkeit erzwingen.

## Datenschutz und Zugriff bei Waste-E-Mail-Auswertungen

`waste-management.email-reminder-monitoring.read` schützt Navigation, Route und `GET /api/v1/waste-management/email-monitoring` unabhängig von allgemeinen Monitoring-/Waste-Leserechten. Die geschützte tenantlokale Rolle `system_admin` erhält das Recht automatisch über den bestehenden Permission-Sync. Für andere Rollen ist die gesonderte Zuweisung erforderlich. Die Runtime verwendet ausschließlich die authentifizierte Instanz und ihre bestehende Datenquellenauflösung; ein fremder `instanceId`-Queryparameter kann den Mandanten nicht wechseln.

Die serverseitige Projektion maskiert beide Adressteile und liefert weder Rohadressen, Tokens, Hashes, vollständige Payloads noch freie Provider-Fehlertexte. Ort, Fraktion und Zeitpunkte bleiben für die berechtigte Diagnose sichtbar; die stabile Abo-ID steht im ausgewählten Abo unter den nativen, zunächst geschlossenen Zusatzangaben. Die kompakte Oberfläche erklärt Abo- und Versandzustände über den bestehenden `wasteManagement`-Übersetzungsnamensraum auf Deutsch und Englisch; das Ergebnis bleibt personenbezogen und ist keine Anonymisierung. Filter und Pagination werden begrenzt validiert, Antworten erhalten `Cache-Control: no-store`, UI-Zustände werden beim Identitäts-/Instanzwechsel verworfen. Die vorhandene Outbox liefert den aktuellen gespeicherten Versandstand, kein lückenloses Versandjournal oder Empfangsnachweis. Die paginierte Abo-Projektion ergänzt je sichtbarem Abo höchstens eine letzte gesendete und eine laufende beziehungsweise nächste vorgemerkte Nachricht; sie überträgt dafür nur Art, Status und UTC-Zeitpunkte und verändert weder Versandablauf noch Schema.

## SSF editor integrity and compatibility

Administrative revisions hash raw scope-bound configuration, including explicit
overrides and the relevant template. They are distinct from runtime effective-content
revisions and from representation ETags containing remote catalogue data. The
existing common transaction lock makes the check and write atomic; a single-query
tenant snapshot prevents mixed template/override reads.

Page projections preserve unchanged explicit override leaves, including equal
values inside edited feedback/legal objects. Language and tab switching preserve
drafts; hidden invalid fields are exposed before focus. The enhanced host guard
is opt-in for SSF editing routes. Unrelated authorised module navigation remains
available, and existing flat plugin contracts retain their defaults.

Legacy administration APIs and exclusive helpers are retired after explicit user
confirmation that no existing consumers remain. Stored service data is preserved.
No recording authority, installed translation models, schema or archive expiry
changes are implied. See [SSF administration](../development/ssf-v2-inhaltsverwaltung-ui.md).

## Bestätigte Fraktionslöschung und parallele Erinnerungsplanung

Vor dem Ausführungssnapshot sperrt die Löschtransaktion zuerst `waste_tours` in `EXCLUSIVE MODE`.
Das schließt auch reine Relationswriter mit `FOR UPDATE` aus, ohne danach Zeilensperren
aufzuwerten. Gewöhnliche Lesezugriffe bleiben möglich.

Vorschau und Ausführung der Fraktionslöschung erfordern den serverseitigen Tenant-Kontext,
`waste-management.master-data.manage` und den bestehenden CSRF-Schutz. Ein SHA-256-Fingerprint
bindet Variante, Quelle, Ziel und den relevanten Datenstand an die Bestätigung. Die Ausführung
prüft die Vorschau unter tenantlokalen exklusiven Tabellensperren erneut. Sie sperren
reguläre DML-Schreiber auch gegen neue Tour-, Termin- und Erinnerungsdatensätze. Nach der
Tourtabelle werden die weiteren Sperren mit `NOWAIT` angefordert: Bei einer belegten Tabelle
rollt nur die Löschung sofort zurück, ohne einen bestehenden Writer beim Sperrupgrade zu blockieren.
Auch ein Lock-Timeout führt zum Rollback und zur erneuten Vorschau. Der vorhandene relationale Schreibvertrag und
ON DELETE RESTRICT bleiben erhalten. Quelle, Touränderungen und Outbox-Stornierungen committen
zusammen oder gar nicht. Konfliktfreiheit wird bei nicht vollständig prüfbaren Zeiträumen verweigert.

Der bestehende Erinnerungsplaner hält vom Lesen der Fachdaten bis zum Eintragen beziehungsweise
Abgleichen der Outbox eine Transaktion mit einer exklusiven tenantlokalen Advisory-Sperre
gegenüber anderen Erinnerungsplanern und Fraktionslöschungen. Reguläre Tourbearbeitung verwendet
diese Sperre nicht. Dadurch kann
eine Löschung nicht zwischen alter Planung und späterem Enqueue committen. Bereits beanspruchte
externe Zustellungen blockieren die betroffene Löschung; ein Datenbankrollback kann eine E-Mail
nicht zurückrufen. Vorschau und Audit enthalten keine Empfängeradressen oder Token. Der bestehende
Mainserver-Sync folgt erst nach dem lokalen Commit und hat einen getrennten Erfolgsstatus.

Der Monitoring-POST akzeptiert die Suchadresse im Request-Body und wendet den bestehenden CSRF-Schutz an. Die Anwendung hält Adresse und Suchhash aus URL, Antwort und Anwendungslogs heraus.

### Sicherheitsgrenze des Release-Changelogs

`GET /api/studio/releases` verlangt pro Anfrage eine gültige Studio-Anmeldung, aber keine
administrative Permission. Der Repository-Endpunkt ist fest vorgegeben, Redirects sind
verboten. Timeout, begrenztes Lesen der Antwort, Schema-Prüfung sowie Cache und gemeinsame
laufende Anfrage beschränken den externen Datenzugriff. Nur veröffentlichte stabile
`studio-vX.Y.Z`-Releases werden ausgegeben. Fehlerdetails und personenbezogene Werte gelangen
weder in die Antwort noch in das technische Warnereignis.

Release Notes bleiben nicht vertrauenswürdiger Markdown-Inhalt: rohes HTML und Bilder werden
nicht gerendert, Links werden auf HTTP(S) ohne Zugangsdaten beschränkt. Die Seite hat keine
Schreibaktionen, keine Tenant-Konfiguration und keinen eigenen Release-Workflow.

## Datums- und Zeitsemantik in Studio-Oberflächen

Gemeinsame Eingaben im UI-Paket und frameworkfreie Formatter/Validatoren im Plugin-SDK unterscheiden Kalendertage, Uhrzeiten, lokale Datum-/Uhrzeitwerte und absolute Zeitpunkte. Lokalisierung ist eine Darstellungsfrage; Kalendertage und Uhrzeiten werden nicht in UTC umgerechnet. Absolute Zeitpunkte werden in der bestehenden Redaktionszeitzone `Europe/Berlin` bearbeitet. Unveränderte Referenzwerte erhalten Präzision und Winterzeit-Eindeutigkeit; nicht existente Sommerzeitwerte werden abgewiesen.

Die API-Grenze bleibt beim bestehenden fachlichen Adapter: Er verantwortet Offset-/UTC-Format, optionale Werte und inklusive/exklusive Grenzen. Das betrifft insbesondere die exklusive Ablaufzeit eines Bus-API-Schlüssels und die polymorphen Stringfelder generischer Inhalte. Details, Verbraucher und Nachweise stehen in [Datumseingabe](../development/datumseingabe.md). Es entsteht kein zweites Datenmodell und keine neue Package-/Provider-Schicht.

### Standard Redakteur

`standard_editor` gewährt datensatzbezogene redaktionelle Rechte im Scope `organization`: aktive eigene Organisation oder persönlicher Eigentümer, stets innerhalb des aktuellen Mandanten. Ohne aktive Organisation gilt persönliches Eigentum. Alle verfügbaren Inhaltsmodule verwenden dieselbe Scope-Klassifikation; breite Provider-Credentials und Kompatibilitäts-/Shadow-Modi dürfen die exakte Prüfung nicht umgehen. Medien und Kategorien sind bewusst mandantenweit; bestehender Medien-Referenzschutz und Mainserver-Kategorienvertrag bleiben zuständig. Die Rolle ist löschbar, besitzt keine automatische Benutzerzuweisung und keine Administrationsrechte. Der einmalige Backfill verändert vorhandene Rollen/Mitgliedschaften nicht; abweichende Identitäten oder Profile stoppen die Migration. Details: [IAM-Baseline](../development/iam-baseline-seeding.md#standard-redakteur).

Generische Core-Inhaltsaktionen prüfen für jeden konkreten Inhaltstyp zusätzlich die bestehende Modulaktivierung; Core-Grants erlauben keinen Zugriff auf deaktivierte Module. Bei Berechtigungsauflösung ohne aktive Organisation werden explizite `own`-/`organization`-Datensatzgrants auf persönliches Eigentum reduziert, ohne Organisationsbedingungen aus bloßen Mitgliedschaften zu übernehmen. Legacy-Grants ohne expliziten Datensatzscope bleiben unverändert.

Der bereits registrierte Core-Inhaltstyp `GENERIC_CONTENT_TYPE` (`generic`) benötigt kein Plugin-Modul und bleibt von der Modulabfrage ausgenommen; seine normalen Core-Permissions und Ownership-Grenzen werden unverändert geprüft. Diese exakte Core-Ausnahme erlaubt keine beliebigen unbekannten Inhaltstypen.

### SSF local passphrase file policy

The existing SSF v2 recording policy includes `passphraseFileEnabled`: a strict boolean resolved from an explicit tenant override, then installation defaults, then `false`. Old policies without the field stay valid. The setting participates in the effective configuration revision and uses the existing recording administration permissions and JSON content storage. Studio transports only this policy flag; local plaintext passphrase TXT handling belongs to SSF. It does not change recording enablement, archive authorization, or private-key storage.

### Mapstick-Ressourcen und lokale Stilpräferenzen

Mapstick bleibt eine externe Schnittstelle ohne Einbettung seiner App-Oberfläche.
Die automatische Einrichtung ist ein Betreiber-Opt-in über
`SVA_MANAGED_MAPSTICK_URL`, keine technische Zugriffssperre am öffentlichen Dienst.
Bei einer vorhandenen Mapstick-Schnittstelle genügt eine Leseabfrage. Nur die
Ersteinrichtung sperrt den Mandantendatensatz und prüft den Bestand unter der Sperre erneut.
Die eigenen Remote-Profile `config/runtime/remote/{dev,staging,prod}.vars` setzen
den Wert über den bestehenden autoritativen Konfigurationsvertrag. Der reguläre
Promote-Pfad reicht ihn in `compose.yaml` an App und Provisioner weiter. Ohne
expliziten Wert bleibt er leer; generische Installationen und Standalone besitzen
keinen Service-Default. Die eigenen Portainer-Profile `studio` und `demo` setzen
ihren Wert ebenfalls. Der Remote-Builder prüft die HTTPS-/Zieladressengrenzen vor
jeder Mutation. Beim Provisioner verwendet die verwaltete Einrichtung dieselbe
bestehende IAM-URL-Auflösung wie die Instanz-Registry: eine explizite URL oder die
kodierten App-Datenbankkomponenten, unabhängig vom späteren App-Entrypoint.

Kartenressourcen verwenden die vorhandene mandantengebundene Leseautorisierung;
auch die bestehenden Verbraucher Jobs und Baustellen dürfen ihre Karte lesen.
Es gibt keine freie Proxy-Ziel-URL: Der Host löst ausschließlich eine feste
Ressourcen-Grammatik gegen die gespeicherte externe Mapstick-Style-Adresse auf.
Die generische Speicher-API darf Mapstick-Ziele weder neu anlegen noch ändern;
sie erhält provisionierte Style-/Photon-Adressen unverändert und erlaubt weiterhin
Runtime-Schalter, Timeout und Rate. Gespeicherte Style-Adressen müssen HTTPS ohne
Zugangsdaten, Query oder Fragment sowie einen bekannten Style-Pfad verwenden.
Öffentliche HTTPS-Ziele werden mit `fetchPublicHttps` am Socket geprüft;
Weiterleitungen werden verweigert. PMTiles erfordert einen geschlossenen einzelnen
Bytebereich mit höchstens 8 MiB und eine passende 206-/Content-Range-Antwort. Auch
chunked Bodies sind auf 8 MiB und Abrufe auf 15 Sekunden begrenzt. Antworten sind
nur privat cachebar. Geocoding nutzt weiterhin das bestehende Requestbudget.

Der Kartenstil wird optional unter einem konto- und mandantengebundenen
LocalStorage-Schlüssel gespeichert. Gesperrter Speicher und unbekannte Werte
verhindern die Kartenbenutzung nicht. Stiländerungen ändern keine Fachkoordinaten,
keine Marker und keine Geometrien; die nativen Auswahlfelder sind benannt und der
Popover gibt den Fokus beim Schließen zurück.

## Schlüsselmaterial und Sitzung

Private Organisationsschlüssel und entschlüsselte Inhaltsschlüssel werden im Browser verarbeitet. Download und temporäre Druckansicht sind bewusste Exporte. Das Gateway erhält öffentliche Metadaten, verschlüsselte Umschläge und einen an die konkrete Challenge gebundenen HMAC. Dieser bestätigt den Besitz des Organisationsschlüssels. Die lokale Prüfung jeder Quellsignatur und des vorbereiteten Umfangs sichert die Zuordnung der Inhaltsschlüssel. Die persönliche Richtlinie `passphraseFileEnabled` bleibt separat.

Eine gültige Mandantensitzung reicht für alle berechtigten SSF-Aufzeichnungsaktionen. Passwortlogin bei optionaler MFA und Sitzungen mit älterer MFA sind zulässig. Das Ende einer Vorbereitung verlangt eine neue Challenge, das Ende der Sitzung einen normalen Login.

## Statische Seiten

Für statische Seiten autorisiert der Host Update und Delete unabhängig voneinander anhand der bestätigten Varianten-IDs und der Studio-Seitenzuordnung. Ein Transfer ändert Inhaber und Variantenbindung gemeinsam im IAM-Datensatz. [Fachreferenz](../reference/static-pages.md)

### Plugin-Version und Freigabe

Plugin-SemVer bezeichnet den ausgelieferten Paketstand. Reine Versionssprünge ändern die Revision der Mandanten-Aktivierungsrichtlinie nicht. Änderungen der Richtlinie oder des Lifecycle-Vertrags werden weiterhin über deren eigene Revisionsmerkmale abgeglichen.

## Schreibgrenzen bei Messstellen

Eine aktive Organisationsmitgliedschaft ist keine allgemeine Zugriffsvoraussetzung. Für die Ersteinrichtung und Neuanlage muss die Eigentümerorganisation eindeutig feststehen. Bei eingeschränkten Sammlungsrechten prüft der Host die Mitgliedschaft in der aktiven Organisation. Auch bei instanzweitem Zugriff müssen Konto, Messnetz und Messstelle zur Instanz sowie Netz und Messstelle zur selben Organisation gehören.

Das Studio verwaltet kommunale Entwürfe. Geräte sind je ThingsBoard-Server und Mandant höchstens einmal aktiv zugeordnet. Gerätewechsel bleiben gesperrt. Der Host gleicht öffentliche Änderungen mit der gespeicherten Revision und dem letzten Abruf ab. Zur Kartenkopie gelangen nur Bezeichnung, Koordinaten, Beschreibung, Nutzung, Vegetation, Messhinweis, Bildkennung und Alternativtext. Sensor, Installation, Wartung und Betriebsstatus bleiben im Studio. Direkte ThingsBoard-Zugriffe sind auf GET begrenzt.

Nur eine fest konfigurierte Entwicklungsinstanz darf an die lokale Kartenkopie auf Port 18081 oder die fest benannte, geschützte Quantum-Demo Änderungen senden. Im zentralen Dev-Betrieb sind die feste HTTPS-Adresse der Quantum-Demo, die Instanz `de-teststadt-dev`, die öffentliche Dev-Basisadresse und die Deployment-Umgebung gemeinsam maßgeblich. Lokal müssen der erlaubte ThingsBoard-Ursprung und der Kartenursprung der HTTPS-Adresse entsprechen. Der Host prüft öffentliche DNS-Ziele und lehnt Weiterleitungen ab. Der Demo-Server beschränkt den Schlüssel auf vier fiktive Endgeräte, die boolesche Freigabe und Bodenarten bei 10, 30 und 60 cm. Er serialisiert Aufträge, prüft den Ausgangswert und filtert die beiden öffentlichen Dateien nach Gerät, Attribut und Kanal. Die lokale Kopie nutzt intern das lokale ThingsBoard-Demokonto. Die Quantum-Kopie hat eine eigene isolierte Datenbank, ein eigenes internes ThingsBoard-Konto und getrennte Zugänge für Betrachter und Studio. Ein administrativer Direktzugriff auf ThingsBoard umgeht diese Sperre. Für einen Betrieb außerhalb der isolierten Vorführung fehlen ein exklusiver Schreibzugang und eine gesonderte Betriebsfreigabe.
