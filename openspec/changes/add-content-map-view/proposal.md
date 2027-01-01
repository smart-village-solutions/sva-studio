# Inhalte auf einer Karte erkunden

## Ziel und Umfang

Redakteurinnen und Redakteure sollen in der Inhaltsübersicht räumliche Schwerpunkte erkennen und einzelne Inhalte öffnen können. Die Tabelle bleibt der Standard. Die Karte umfasst alle verortbaren Treffer der aktiven Filter über sämtliche Tabellenseiten hinweg. Ein Wechsel der Ansicht erhält Filter und Tabellenposition, soweit die Filter unverändert bleiben.

Betroffen sind die Route für Inhalte, die gemeinsame Listenabfrage und ihre serverseitige Projektion, die vorhandene Kartenintegration, Übersetzungen und Tests. Die Karteneditoren behandeln einzelne Datensätze. Der abgeschlossene Mapstick-Wechsel regelt die Hintergrundkarte. Für die räumliche Übersicht fehlt bisher ein gemeinsamer Vertrag.

Ausgeschlossen sind das Bearbeiten von Standorten auf der Karte, automatisches Geocoding, neue Kartendienste, Änderungen von Zugriffsrechten und Massenaktionen in der Karte.

## Umsetzung und Nachweise

- Die Filter aus `-content-list-table.tsx` für beide Ansichten oberhalb der Ergebnisse anbieten. Den typisierten Routenstatus und die Abfrage aus `-content-list-page.tsx` gemeinsam verwenden. Die Rückkehr aus einem Detail erhält die Ansicht.
- Im bestehenden Listenpfad die Sichtbarkeitsregeln, Deduplizierung und Filter aus `iam-content-list-projection-read.server.ts` vor der Gruppierung anwenden. Die Gesamtauswahl zur Inhaberübertragung ist ein eigener Berechtigungspfad und für die Karte ungeeignet. Keine Tabellensortierung, Inhaberanzeige oder vollständigen Inhaltsdaten für die Karte aufbereiten. Bereits beim Lesen aus der Projektion nur die für Position, Filter und Zugriff notwendigen Felder auswerten. Insbesondere bei typspezifischen Payload-Filtern die Gleichheit zur Tabelle nachweisen.
- Pro Inhalt zuerst die erste gültige Adresskoordinate, dann einen gültigen Standort verwenden. Die Zuordnung je Typ anhand realer Listenverträge prüfen, insbesondere `addresses[].geoLocation` und `locations[].geoLocation`. Zahlen und vollständige numerische Zeichenketten im gültigen Wertebereich akzeptieren. Leere Werte, reine Adressen und bloße POI-IDs ergeben keinen Punkt. Damit zählen auch Inhalte mit mehreren Adressen nur einmal.
- Jedem stabilen technischen Inhaltstyp einmalig bei der Entwicklung eine zufällig ausgewählte, gut unterscheidbare Design-System-Farbe zuordnen. Die geprüfte Zuordnung bei der Typdefinition fest hinterlegen. Neue Typen ergänzen, ohne frühere Farben neu zu verteilen. Keine Abhängigkeit von Browserdaten, Sprache, Mandant, Benutzer, Theme oder Reihenfolge. Legende und Kürzel ergänzen die Farbcodierung.

## Ladezeit und große Treffermengen

- Tabellenansicht ohne zusätzliche Kartenanfragen und ohne Laden der Kartenbibliothek. Beim Wechsel MapLibre mit Mapstick und die Übersicht parallel laden. Vorhandene lokale Projektion verwenden, Synchronisation im Hintergrund belassen. Kein gleichzeitiges Laden von Tabellenzeilen für die Karte.
- Erster Abruf für die gesamte gefilterte Menge mit geografischen Grenzen, Typzahlen und höchstens 400 Kartenobjekten als vorgeschlagenem Budget. Einzelpunkte enthalten Referenz, Typ und Position. Gruppen enthalten Mittelpunkt, Anzahl, Ausdehnung und Typ bei einheitlicher Belegung. Keine Mitgliederlisten oder Titel im Erstabruf. Details erst bei Auswahl laden, bei Gruppen seitenweise und mit erneuter Zugriffsprüfung.
- Serverseitig in einem am Kartenraster ausgerichteten Gitter aggregieren. Die Auflösung so wählen, dass das Objektbudget auch bei weit verstreuten Punkten eingehalten wird. Dazu Zellen zusammenfassen, niemals Treffer abschneiden. Bei kleinen Mengen Einzelpunkte direkt liefern, nahe Punkte weiterhin bündeln. Gleichartige Gruppen tragen die Typfarbe, gemischte Gruppen eine neutrale Farbe mit Anzahl. Keine einzelnen DOM-Marker pro Inhalt.
- Bei Auswahl einer Gruppe auf ihre Ausdehnung zoomen. Nach Ende der Bewegung nur bei fehlender Abdeckung oder benötigter höherer Auflösung nachladen. Ausschnitt und Zoom serverseitig validieren. Überholte Abfragen abbrechen, verspätete Ergebnisse verwerfen. Bereits geladene Bereiche nur für identische Filter, Auflösung, Datenstand und bestätigten Zugriffskontext wiederverwenden. Bei identischen Positionen oder maximalem Zoom eine blätterbare Trefferliste öffnen.
- Vorgeschlagene Messziele bei verfügbarem lokalem Datenstand, 10 Mbit/s und 80 ms Netzwerklatenz sind höchstens 100 KiB komprimierte erste Inhaltsantwort und höchstens zwei Sekunden vom Wechsel bis zur bedienbaren Übersicht mit Hintergrundkarte und Treffern im 95. Perzentil. Das sind zu prüfende Ziele. Serverzeit, Übertragung, Kartenressourcen und Darstellung getrennt messen. Eine kleine Antwort allein belegt keine schnelle Datenbankabfrage.
- Den vorhandenen Synchronisationsstatus einschließlich der verbleibenden Schutzgrenzen für unpaginierte Quellen und Legacy-Adapter berücksichtigen. Keine stillen Kürzungen. Gesamtzahl, verortete und ortslose Treffer stets auf denselben zugänglichen Datenstand beziehen. Bei unvollständigem Stand nur bekannte Zahlen ausweisen.

## Betroffene Architektur

Bei Umsetzung die Bausteinsicht (arc42 05), Laufzeitsicht (06) und Querschnittskonzepte (08) für gemeinsame Filterung, Zugriffsschutz und Kartenbetrieb prüfen und aktualisieren.

## Korrekturen nach Review

Die Freigabe zur Überarbeitung priorisiert alle verortbaren, lesbaren Inhalte. Der reguläre Slim-Abgleich muss die erste gültige Position übernehmen. Für paginierte Standortquellen ersetzt bestätigter Seitenfortschritt den pauschalen Abbruch bei 5.000 Zeilen. Das Budget für generische Rohdaten gilt je Abschnitt. Die Auswahlgrenze für Inhaberübertragung bleibt unverändert. Ohne bestätigtes Ende, bei fehlendem Fortschritt, Fehlern oder ungültigen Zeilen darf kein vorhandener Bestand bereinigt werden. Tests prüfen Fortsetzung, Ressourcenbegrenzung und Verlustschutz.

Ein laufender Abgleich zeigt die bekannte Trefferzahl mit unbestimmtem Fortschritt. Die Anzeige bleibt auch über unveränderte Zwischenstände aktiv. Die Detailauswahl einer Gruppe wird durch ihre tatsächlichen Rasterzellen bestimmt. Fachfilter müssen sichtbar und rücksetzbar sein.
