## 1. Vor dem Coding

- [x] 1.1 Iststand von #2649, Wasserkarte, ThingsBoard, Host-Registry, Inhaltsprojektion und Studio-UI einordnen.
- [x] 1.2 Proposal und Risikonachweise fachlich prüfen, streng validieren und Befunde einarbeiten.
- [x] 1.3 Konkretes Proposal einschließlich Schutzgrenzen freigeben lassen.
- [ ] 1.4 Eingeschränkten Zugang, exklusiven Schreibweg, konkrete Kindgerätezuordnung sowie Export und Aktualisierungsnachweis an der lokalen Kopie absichern. Fehlende Voraussetzungen sperren nur die jeweils betroffene Schreibfunktion.

## 2. Package und Verbindung

- [x] 2.1 Plugin-Katalog, Package-Übersicht, Einstellungen, Rechte und instanzbezogene Aktivierung über vorhandene Standards einbinden. Host-Vertrag für Geheimnisse mit minimalen Rechten nachweisen.
- [ ] 2.2 ThingsBoard in der Schnittstellenregistry anbinden. Lesen und Schreiben getrennt prüfen. Ungeprüfte Rechte und Ausfall unterscheidbar machen.
- [ ] 2.3 Gezielte SDK-, IAM-, Schnittstellen- und Runtime-Tests einschließlich Fremdmandant, unzulässiger Ziele und deaktiviertem Modul und HTTP-Fehler ohne Rohdaten oder Geheimnisse in Logs ausführen.

## 3. Messstellen und Übersicht

- [ ] 3.1 Vor Migration beide Studio-Schemadokumente erneut prüfen. Identität, Zuordnung, Vorgangsstand, Constraints, RLS und Rückbau implementieren. SQL und Markdown aktualisieren, Migrations- und Isolationstests ausführen.
- [ ] 3.2 Geräte und Kanäle paginiert abgleichen. Kandidaten auswählen, Zuordnung und Wechsel transaktional absichern. Parallele Zugriffe zweier Stationen über verschiedene Verbindungsaliase desselben Geräts prüfen. Mehrkanal-, Doppelanlage-, Ausfall- und Temperaturtest ausführen.
- [ ] 3.3 In der Host-Inhaltsliste mit StudioDataTable, StudioPagination, URL-Filtern und lokalem Lesestand implementieren. Suche, Handlungsbedarf, Filterrückkehr und langsame Quelle prüfen.

## 4. Detail und Rückschreibung

- [ ] 4.1 StudioDetailTabs, StudioDetailCard, StudioSaveButton, useStudioSaveFeedback und vorhandenen Verlassensschutz nutzen. Host-Historie einbinden und autorisiertes Lesen sowie einmalige Fortschreibung nach Wiederanlauf prüfen. Eingaben client- und serverseitig validieren, Übersetzungen sowie Tastatur- und Fokusführung prüfen.
- [ ] 4.2 Bodenprofil und Vorschau gegen Originalberechnung prüfen. Änderungen mit Vorgangsstatus, Vergleich, Readback und Audit absichern. Konflikt, Timeout, Teilfehler und Wiederanlauf mit verspätetem Erfolg und gesperrtem Gerätewechsel testen.
- [ ] 4.3 Erst nach erfolgreichem Einzeltest Freigabe mit getrennter Kartenbestätigung und dem Einstieg Anwendungen → Wasserkarte verbinden. Öffentliche Feldliste, zusätzliche interne Attribute, fremden Kanal, Rechte bei veröffentlichten Änderungen, Entzug, verzögerte Sichtbarkeit, fehlende Einbettung und Ausfall prüfen.

## 5. Abnahme

- [ ] 5.1 Lokale Browserabnahme mit berechtigtem Fachkonto, Lesekonto und getrenntem Administrator. Stadtpark und Testfeld aus #2649 einschließlich Fehlerfällen nachstellen. Alle vier Einstiege auf Übersetzungen, Tastatur, Fokus und zugänglich angekündigte Fehler einschließlich ausstehendem Entzug prüfen. Messnetz, sichtbare Zahl und letzten bestätigten Zeitpunkt in der Anwendung kontrollieren. Reale Zeitersparnis separat mit der Wassermeisterei erheben.
- [ ] 5.2 arc42 05, 06 und 08, Plugin-Dokumentation und Betriebshinweise einschließlich Deaktivierung und Wiederanlauf aktualisieren. Pflichtprüfungen nach DEVELOPMENT_RULES §5.2 und Dateiplatzierung dokumentieren.
- [ ] 5.3 Gesonderte Betriebsentscheidung für die eigene Kartenkopie dokumentieren. Keine produktive Auslieferung im Pilotauftrag.


## Prüfstand des lokalen Piloten

- [x] Optionale Paketaktivierung, Host-Inhalte mit Historie, Einstellungsroute und Karteneinstieg registriert. Die Schnittstelle speichert den API-Schlüssel verschlüsselt und verlangt beim Wechsel der Adresse Ersatz.
- [x] Der Leseadapter hat am lokalen Testbestand mit dem vorhandenen Demo-Login aus 13 Geräten vier passende Endgeräte mit je drei Messkanälen ermittelt und einzeln nachgelesen. Ein eingeschränkter API-Schlüssel ist damit noch nicht getestet.
- [x] Die isolierte Datenbankprüfung belegt die eindeutige Gerätezuordnung bei Konkurrenz, den Revisionskonflikt, genau einen Historieneintrag und die Trennung von Instanzen und Organisationen. Migration 0131 wurde in beide Richtungen getestet. Der vollständige Rückbau bis Version 0 scheitert auch beim unveränderten Basisstand in Migration 0001.
- [x] React-Tests prüfen die Erstellung eines Entwurfs, die Navigation und die Leseansicht. Die Vorschau für Stadtpark liefert 84,62 und 23,53 Prozent. Sie schreibt keine Attribute.
- [ ] Durchgängige Abnahme mit eingeschränktem ThingsBoard-Zugang und einer Studio-Testsitzung. Der Abruf ist manuell. Die Liste ermittelt den Handlungsbedarf aus dem ältesten gemeldeten Kanal. Die Filterrückkehr im Browser ist noch zu prüfen. Ein Gerät ist höchstens einer Station zugeordnet. Wechsel und geteilte Geräte bleiben gesperrt.
- [x] Lokale Vorführung über den Plugin-Handler, temporäres PostgreSQL und den geschützten Demo-Server mit vier Geräten. Bei simulierter verlorener Antwort wurde derselbe Vorgang abgeschlossen. Playwright bestätigte vier Marker und 23,53 Prozent bei 14 Vol.-% sowie nach Rücknahme drei Marker und 84,62 Prozent. Die Studio-Sitzung, die Schnittstellenauflösung und der Audit-Logger waren im Test ersetzt.
- [x] Separate Tests für den letzten bestätigten Stand, die Sperre während offener Änderungen, die Validierung boolescher Werte, fehlende Kartenbestätigung und die explizite Übernahme der Vorschau.
- [x] Freigegebene, geschützte Quantum-Kopie mit eigenem ThingsBoard-Mandanten, getrenntem Vorführkonto, Datenbank und internem Schreibweg eingerichtet. Die Studio-Entwicklungsinstanz kann nur bei exakter Konfiguration schreiben. Die HTTPS-Abnahme mit temporärer Studio-Datenbank und Browser zeigte vier Marker bei 23,53 Prozent sowie nach Rücknahme drei bei 84,62 Prozent. Studio-Anmeldung und Schnittstellenauflösung waren simuliert.
- [x] Im Dev-Container die feste Teststadt-Bindung prüfen. Negative Tests für einen fremden Tenant, falsche Basisadresse, Fremdziel, Staging, Production und fehlende Deployment-Umgebung.
- [ ] Echte Studio-Sitzung und fachliche Abnahme stehen aus. Keine Freigabe für regulären Produktionsbetrieb.

## Erweiterung um Redaktion und Inhaltskarte

- [x] OpenSpec-Erweiterung am 1. Januar 2027 freigegeben.
- [ ] Gemeinsame Inhaltskarte mit bestehenden Koordinaten, Filterwechsel, Detailnavigation und Zugriffsschutz prüfen.
- [ ] Redaktionelle Felder, Medienauswahl und Standortkarte mit Tastatureingabe und Abbruch im vorhandenen Editor integrieren.
- [ ] Berechtigte Veröffentlichung über bestehende Brücke, Konfliktprüfung, öffentliche Feldauswahl, sichere Anzeige und Rücklesen testen.
- [ ] Vier fiktive Standorte unterschiedlich ausstatten und interne Karte, Wasserkarte sowie Rücknahme einer Standortänderung in Teststadt prüfen.

## Korrektur der Bestandsberechtigungen

- [x] Gemeinsame Zugriffsprüfung, bestehende Messstellen, Geräte und Kartenstatus einschließlich Fehleranzeige korrigieren.
- [x] Berechtigungen und Negativfälle aus dem Design prüfen. Die erstmalige Anlage und bestehende Bindungen unverändert lassen.
- [x] Plugin-Leitfaden, Entwicklungsregeln und arc42 Bausteine, Laufzeit und Querschnitt aktualisieren.
