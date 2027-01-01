# Umsetzungsplan für Seiten und Navigation

[Auftrag #2183](https://github.com/smart-village-solutions/sva-studio/issues/2183) · [Fachkonzept und Abnahme](../../../docs/reference/app-seiten-und-navigation.md#10-fachliche-abnahme) · [Technischer Entwurf](design.md) · [Verbindliche Szenarien](specs/app-navigation-configuration/spec.md)

**Reihenfolge.** Mit 0 beginnen und auf dessen Ergebnis in 1a aufbauen. 1b und 1c verwenden denselben Lese- und Speicherweg aus 1a. 1c kann unabhängig vom Seiteneditor entwickelt werden. Vor 1d müssen die betroffenen Verwendungen aus Navigation und Startseite prüfbar sein. 2 folgt für freigegebene Seiten nach der zentralen Pflege. Die Nummern beschreiben Arbeitsschritte und Abnahmen. Sie geben keine Anzahl an PRs vor.

**Vorhandener Stand.** Variantenlisten, exaktes Lesen, Revisionsprüfung, Rücklesen und Plugin-Rechte bestehen für andere Konfigurationen. Die Bestandsansicht, die beiden Fachbeiträge und die Einzelveröffentlichung fehlen. Die verlinkten Teilaufgaben benennen die benötigten Erweiterungen. Bestehende Wetter- und Veranstaltungsseiten dienen als Referenz. Den Nachweis unter „Abschluss“ pro Abschnitt führen.

## 0. Bestand lesen

**Ziel.** Einen vorhandenen Mandanten ohne Einrichtung in Studio öffnen und die Seiten der gewählten App-Version bis zum Originalverweis nachvollziehen. Dieser Abschnitt schreibt weder in Studio noch im Mainserver Konfigurationsdaten.

- [ ] **0.1 Testbestand vorbereiten.** Den [synthetischen Bestand](design.md#prüfbestand-für-die-entwicklung) im bestehenden Vitest-Test für den Mainserver-Service nachbilden. Erwartete Verwendungen für 4.5.0 und 5.0.0 festhalten. Zusätzlich zwei Mandanten, ein fehlendes Recht und eine fehlerhafte Quelle testen. Für die spätere Dev-Abnahme die [Umgebungsnachweise](../../../docs/reference/app-seiten-und-navigation.md#entscheidungen-und-nachweise-je-abschnitt) einholen.
- [ ] **0.2 Zugang und Einstieg.** Navigationsbeitrag nach dem bestehenden Plugin-Muster registrieren. Aktivierung und eigene Lese- und Schreibrechte im Katalog und in der Rollenverwaltung abbilden. In `app-configuration-access.ts` die Beiträge unter „Seiten & Navigation“ von der automatischen Modulliste ausnehmen. Route, Sidebar und Breadcrumbs in `packages/routing` und `apps/sva-studio-react` prüfen. Direktaufrufe ohne Freigabe müssen scheitern.
- [ ] **0.3 Quellen lesen.** [Host-Aufgaben 8.0 bis 8.2](../add-shared-app-configuration/tasks.md#8-erweiterung-für-seiten--navigation) und [Versionsauswahl 3.9 und 3.10](../add-app-version-selection/tasks.md) umsetzen. Die App-Version im Seitenkopf und die wirkende Variante je Quelle getrennt zeigen. Weder der neueste Dateistand noch ein anderes Plugin bestimmt die App-Version.
- [ ] **0.4 Verweise auflösen.** Die [Verbraucher und Pfade](design.md#welche-verweise-die-app-auswertet) im vorhandenen Mainserver-Paket auswerten. Auch inaktive Quellen und Kandidaten ohne Einstieg erfassen. Den Host auf zulässige Antworten für eingeschränkte Rollen testen. Keine vollständigen Mandantendaten an den Client geben.
- [ ] **0.5 Übersicht ausgeben.** Unter „Navigationsseiten“ die lesende Baumansicht nach [Abschnitt 5.1](../../../docs/reference/app-seiten-und-navigation.md#51-übersicht-als-baum) mit Quellpfad, Rückweg und Lücken anbieten. Erneut laden, Mandant und Version wechseln. Beim Öffnen und Aufklappen dürfen weder Mutationen noch Einzelabfragen je Link entstehen.

**Abnahme.** Bei 5.0.0 vier explizite Treffer und eine offene Stelle, bei 4.5.0 ein Treffer und drei offene Stellen. Verdeckte Inhalte bleiben auch in Fehlerantworten verborgen. App-Vorgaben, Kandidaten und bestätigte Dokumente sind unterscheidbar.

## 1a. Bestehende Navigation

**Ziel.** Die Redaktion kann ein Menü umsortieren und einen individuellen Tab ändern. Modus, Tabstruktur und Seitenbestand bleiben geschützt.

- [ ] **1a.1 Schreibumfang festlegen.** In `packages/sva-mainserver/src/app-configuration-register.ts` und `app-configuration.ts` die [Felder und Dokumentbereiche](design.md#feldregister-navigation) nach [Modulvertrag](../add-app-configuration-module-contract/specs/app-configuration-module-contract/spec.md) ergänzen. Für jeden bearbeitbaren Pfad Quelle, Plugin, Aktion und Mindestversion prüfen. Aktivierung, Leserecht, Änderungsrecht und reine Arbeitsbereichsrechte auch im direkten Host-Aufruf testen.
- [ ] **1a.2 Gemeinsamen Editor anbinden.** [Host-Aufgaben 8.3 bis 8.6](../add-shared-app-configuration/tasks.md#8-erweiterung-für-seiten--navigation) für diese Quellen umsetzen. Formular, JSON und Vergleich teilen einen Entwurf. `app-configuration-reconciliation.ts` muss fremde Pfade, manipulierte Listenursprünge und unzulässigen Elternersatz zurückweisen. Gezielte Rohtextreparatur nur im vollständig freigegebenen Bereich.
- [ ] **1a.3 Hauptnavigation anzeigen.** `tabNavigation`, `navigation`, `about` und `homeAbout` getrennt öffnen. App-Vorgaben, Rückfall, leere Listen, inaktive Bereiche und das unterschiedliche Verhalten vor 4.1.0 abdecken. Standardnamen, Dreierleiste, unbekannte Tabs und `Screen` unverändert erhalten.
- [ ] **1a.4 Einträge bearbeiten.** Individuelle Beschriftung, Screenreader-Text und Icons gemäß Mindestversion bearbeiten. Drawer und Informationslisten einspaltig bedienen. Redaktionelle Einträge mit bestätigten Zielen hinzufügen, ändern, verschieben und entfernen. Pflichtfelder, doppelte Titel, Originalschlüssel und angehängte App-Einstellungen testen. Für Tabziele und -reihenfolge bis 1d jede Änderung serverseitig ablehnen.
- [ ] **1a.5 Speichern.** Auswirkungen aller betroffenen App-Versionen einschließlich inaktiver Navigation anzeigen. Pro Quelle Berechtigung, Auswahl und Revision frisch prüfen. Mit `expectedRevision` schreiben, separat per ID lesen und neu auflösen. Bei Teilfehler oder Timeout ausstehende Eingaben erhalten. Keine bereits bestätigte Quelle erneut schreiben.

**Abnahme.** Auf Dev „Kontakt“ verschieben und einen Tab umbenennen. Öffentliche Wirkung vorab bestätigen. Daraufhin die unveränderten Parameter und die neue Reihenfolge per ID, in der laufenden Test-App nach Abruf und nach Neustart prüfen. Paralleländerung, geschützte Felder und unbestätigtes Rücklesen nachstellen.

## 1b. Navigationsseiten

**Ziel.** Vorhandene Kacheln und Listen am Original pflegen. Die Bearbeitung einer Verknüpfung verändert keine Zielseite.

- [ ] **1b.1 Auswahl und Seite.** Die Übersicht aus 0 um Suche, Filter, wiederhergestellte Position und den dreispaltigen Editor ergänzen. Für jede Verwendung dieselbe wirksame ID öffnen. Bei gemeinsamer Nutzung vor dem Speichern die betroffenen Einstiege zeigen.
- [ ] **1b.2 Einträge.** Arrays, `children` und Begleitdokumente nach [Abschnitten 5 und 7](../../../docs/reference/app-seiten-und-navigation.md#5-navigationsseiten) dem Register zuordnen. Erstellen, Duplizieren, Ändern, Sortieren und Entfernen je Zeile mit Zusatzfeldern testen. Bei einer Kopie keinen alten Ursprung wiederverwenden. Eigenständige Seitenkopien folgen in 1d.
- [ ] **1b.3 Ziele.** Den Zieldialog aus 1a für Seiten, Inhalte, Listen, Module und URLs erweitern. Formular und JSON in beide Richtungen prüfen. Die Vorschau unterscheidet echte Treffer, Beispieldaten und unbekannte Wirkung. Abbruch lässt den Eintrag unverändert. Ein geänderter Link aktualisiert nach Rücklesen beide Verwendungslisten.
- [ ] **1b.4 Darstellung.** Vorhandenen IconPicker und Mediendialog anbinden. App-Symbole, Bibliotheksreihenfolge, Bildkacheln, externe URLs und Abbruch prüfen. Das Entfernen eines Bildverweises löscht kein Medium. Die Bibliothekskonfiguration bleibt bei Design.

**Abnahme.** Im Prüfbestand einen der beiden Wege zu `formulare` entfernen und erneut laden. Ziel und zweiter Weg bleiben erhalten. Einen Sonderparameter im JSON ändern und den Eintrag im Formular verschieben. Nur der beabsichtigte Unterschied darf nach dem Rücklesen verbleiben.

## 1c. Startseite

- [ ] Die [Arbeitsschritte für die Startseite](../add-app-home-configuration/tasks.md) durchführen. Übernahme des Standards, Wiederholungen und die Wirkung eines Moduswechsels mit denselben Quellen wie in 0 prüfen. Der Startseitenbeitrag muss auch ohne aktives Navigationsplugin funktionieren.

## 1d. Strukturänderungen

**Ziel.** Jede der folgenden Aktionen ist einzeln freigabefähig. Unsicherheit sperrt die betroffene Aktion in Formular, JSON und Direktaufruf. Es gibt keine automatische Änderung anderer Dokumente.

- [ ] **1d.1 Auswirkungen berechnen.** [Versionsaufgabe 3.11](../add-app-version-selection/tasks.md) umsetzen. Vorher und nachher pro Versionsbereich Einstiege, Verwendungen, Rückfälle und aktive Startseitenabschnitte vergleichen. Änderungen seit der Vorschau erzwingen eine neue Prüfung. Auch abweichende Ergebnisse nach dem Schreiben melden.
- [ ] **1d.2 Navigationsart wechseln.** Zielkonfiguration separat speichern und bestätigen. Danach nur `globalSettings.navigation` ändern. Abbruch, fehlendes Ziel, inaktive aber anderweitig öffentliche Quelle und ausgebliebene Bestätigung des Modus testen.
- [ ] **1d.3 Tabstruktur ändern.** Start, Deep-Links über `Stack0`, `targetTabIndex` und Positionsansagen vor Verschieben, Ersetzen oder Entfernen prüfen. Bei neuer oder geänderter Anzahl vier oder fünf gespeicherte und ebenso viele wirksame Tabs verlangen. Eine unbekannte Position oder ein verändertes Indexziel verhindert den Vorgang.
- [ ] **1d.4 Seite anlegen oder kopieren.** Das vorhandene Variantenrecht zusätzlich zur fachlichen Berechtigung prüfen. Kacheln mit `[]`, Listen mit `{"title":"…","children":[]}` oder vollständige autorisierte Kopie anlegen. Namen und Version auf Kollision prüfen, `preserveName` anbinden. Neue ID, exakten Namen, Version und Inhalt zurücklesen. Ausgehende Ziele der Vorlage beibehalten. Keine eingehenden Links umhängen oder weitere Dateien automatisch mitkopieren. Den Bedarf für die neue Begleitquelle anzeigen.
- [ ] **1d.5 Variante löschen.** Verweise zuerst einzeln entfernen oder neu zuordnen. Verwendungen aller betroffenen Versionen, Rückfälle und Aktualität vor der gezielten Löschung erneut prüfen. Den [Schutz vor konkurrierenden Änderungen](design.md#grenzen-beim-schreiben) auch im bisherigen Variantenweg nachweisen. Nur bestätigte Abwesenheit und der erneut geladene Bestand schließen die Aktion ab.

**Abnahme.** 1d.2 bis 1d.5 je einmal mit Erfolg, veralteter Vorschau und fehlender Berechtigung prüfen. Ein gescheiterter zweiter Schritt darf keinen bereits bestätigten Schritt wiederholen. Die jeweilige App-Wirkung getrennt vom Speichern belegen.

## 2. Dezentrale Pflege

**Ziel.** Zwei Gemeinden können auf gemeinsam verlinkten Seiten ausschließlich eigene Einträge bearbeiten und einzeln veröffentlichen. Zentral gepflegte Bereiche bleiben geschützt. [Abschnitt 3](../../../docs/reference/app-seiten-und-navigation.md#3-organisationsrechte-und-veröffentlichung) beschreibt die Bedienung. Für die Umsetzung gilt der [Entwurf zu Identität und Veröffentlichung](design.md#dezentrale-pflege).

- [ ] **2.1 Fachliche Entscheidungen bestätigen.** Zuweisung aller bestätigten Seitenvarianten, Umgang mit Rücknahme, Wechsel der Gemeinde und begrenztes Recht für kommunale Seitenaktionen mit der Produktverantwortung festlegen. Die Entscheidung in den bestehenden Szenarien festhalten. Bis dahin keine Delegation aktivieren.
- [ ] **2.2 Identitäten und private Ablage.** Bestehendes Studio-Schema und SQL-Referenz prüfen. Kleinste erforderliche Erweiterung für Zuordnung, Entwurf, Revision und offenen Veröffentlichungsversuch umsetzen. Mandantentrennung und Migration prüfen. Sortieren, Umbenennen, Duplizieren, mehrere Varianten und extern geänderten Bestand ohne falsche Zuordnung testen.
- [ ] **2.3 Rechte.** IAM und vorhandenen Host um organisationsbezogene Prüfung erweitern. Lesen öffentlicher Ziele, Bearbeiten, Veröffentlichen, Seitenaktionen und Zuweisung getrennt prüfen. Direkte Aufrufe, JSON, bisherige Variantenaktionen, Konfliktantworten und Entzug bei offener Sitzung einschließen.
- [ ] **2.4 Entwürfe.** Anlegen, Bearbeiten, Verschieben, Verwerfen und Vorschau eines einzelnen Eintrags umsetzen. Ein geänderter veröffentlichter Eintrag bleibt in der bisherigen Fassung öffentlich. Ein privates Ziel darf keine öffentliche Verknüpfung erhalten. Offene Entwürfe verhindern einen ungeklärten Organisationswechsel oder eine Löschung.
- [ ] **2.5 Einzelveröffentlichung und Rücknahme.** Genau eine Änderung mit aktueller Revision in die öffentliche Variante übernehmen. Bestätigung unabhängig lesen. Paralleländerung, zweimaliges Auslösen, Timeout vor und nach dem Schreiben sowie Neustart vor privater Bestätigung prüfen. Fremde und weitere eigene Entwürfe bleiben unberührt.
- [ ] **2.6 Übergabe.** Zuweisung und Entzug an zwei Gemeinden, einer zentralen Rolle und unberechtigtem Zugang prüfen. Das [Kreisbeispiel](../../../docs/reference/app-seiten-und-navigation.md#2-durchgängiges-beispiel-einer-kreisapp) bis zur Entfernung des zweiten Links durchspielen. Öffentliche App-Antwort und eingeschränkte Studio-Sicht getrennt kontrollieren.

## Abschluss je Abschnitt

- [ ] Die betroffenen [fachlichen Prüffälle](../../../docs/reference/app-seiten-und-navigation.md#10-fachliche-abnahme) und OpenSpec-Szenarien mit Soll, Ist, Commit, Testumgebung und verbleibenden Sperren im jeweiligen Umsetzungs-PR belegen. Keine privaten Inhalte oder Zugangsdaten übernehmen.
- [ ] Gezielte Vitest-Nachweise über die betroffenen Nx-Projekte, Typprüfung und Lint nach `DEVELOPMENT_RULES.md` Abschnitt 5.2 ausführen. Bei Server-, Auth- und Datenbankänderungen die jeweiligen Pflichtprüfungen einbeziehen. `pnpm check:file-placement`, `pnpm check:docs` und strikte Validierung der betroffenen OpenSpecs durchführen.
- [ ] DE/EN, Tastatur, Fokus, Screenreader, schmale Ansicht und Fehlerzustände prüfen. Testmandant, Rücklesen und tatsächliche Mobilwirkung je freigegebenem Build getrennt dokumentieren. Schreibtests nur mit freigegebenen Testeinträgen.
- [ ] Bearbeitbare Pfade in der [JSON-Referenz](../../../docs/reference/static-jsons-mainserver-app.md), betroffene arc42-Abschnitte und Benutzerhilfe nachziehen. Den bisherigen Pflegeweg erst nach [nachgewiesener Bestandsabdeckung](../../../docs/reference/app-seiten-und-navigation.md#ablösung-des-bisherigen-pflegewegs) ablösen.
