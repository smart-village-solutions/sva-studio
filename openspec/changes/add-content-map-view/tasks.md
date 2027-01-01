## 1. Gemeinsame Datenbasis

- [x] 1.1 Je Inhaltstyp die tatsächlich projizierten Koordinaten prüfen. Tests für ungültige, fehlende, mehrfache und numerisch als Text gelieferte Positionen ergänzen.
- [ ] 1.2 Kompakte Kartenantwort in der bestehenden Listenquelle implementieren. Treffer-IDs und Zähler gegen die gefilterte Tabelle über mehrere Seiten prüfen, einschließlich Modulgrenzen, Organisationswechsel, fehlender Rechte und partieller Synchronisation.
- [ ] 1.3 Gleichzeitige Filterwechsel, verspätete Antworten und Zugriffsverlust testen. Vollpayloads und Detailabrufe ausschließen.

## 2. Oberfläche

- [x] 2.1 Ansicht im typisierten Routenstatus, gemeinsame Filter, Rücknavigation und deutsche sowie englische Texte umsetzen. Seitenerhalt und Zurücksetzen nach Filteränderung testen.
- [x] 2.2 Einmal zufällig zugeordnete, fest hinterlegte Typfarben über Sitzungen, Geräte, Sprachen und neu registrierte Typen hinweg, Kürzel, Legende, Ergebniszahlen, Lade-, Leer- und Fehlerzustände umsetzen und prüfen.
- [ ] 2.3 Bestehende Kartenintegration mit Clustern, Einzelpunkten und zugänglicher Trefferliste verbinden. Stilwechsel, Tastatur, Fokus und mobile Bedienung prüfen.

## 3. Abnahme

- [ ] 3.1 Mit 5.000 verteilten Punkten, 500 identischen Positionen und einer gemischten Gruppe prüfen. Gruppensummen mit verorteten Treffern abgleichen, jeden Treffer erreichbar halten und Wiederverwendung geladener Bereiche prüfen. Bei schnellem Zoomen und Verschieben Abbruch und Antwortreihenfolge testen.
- [x] 3.1a Serverseitige Gruppierung mit höchstens 400 Objekten, Zellgrenzen, Abdeckung, Filterparität und Detailabruf bei Auswahl prüfen. Keine Tabellen- oder Einzelabfragen beim Kartenstart.
- [ ] 3.1b Je 20 Aufrufe mit kaltem und warmem Browsercache bei 5.000 sowie 25.000 Treffern über mehrere Typen messen. Realistische Payloadgrößen und Fachfilter einbeziehen. Testgerät, Abfrageplan, Antwortgröße, Serverzeit und Zeit bis zur bedienbaren Karte gegen die vorgeschlagenen Ziele dokumentieren. Fehlenden Projektionsstand separat prüfen.
- [x] 3.2 Betroffene API-Dokumentation und arc42 05, 06 und 08 aktualisieren. Gezielte Unit-, Typ- und erforderliche Runtime- und Zugriffsprüfungen ausführen.

## Lokaler Nachweis am 01.01.2027

Die Kartenansicht nutzt die serverseitige Projektion vor der Tabellenpagination. Adressen gehen dem Einzelstandort und danach der Standortliste vor. Für Veranstaltungen und POIs wird der Einzelstandort mit der nächsten Projektion übernommen. Der generische Mapper berücksichtigt Adressen und Standortlisten. Typen ohne diese Felder zählen als ortslos. Keine Standortableitung aus Freitext, reinen Verweisen, Linien oder Flächen.

Die anfänglich bis zu 400 Gruppen überlappten bei dichtem Besatz. MapLibre fasst die Servergruppen für die Anzeige zusätzlich bei weniger als 46 Pixel Abstand zusammen. Im lokalen Chromium-Test auf Desktop und bei 390 Pixel Breite waren die Zahlen anschließend getrennt lesbar. Ein Gruppenklick führte von Zoom 7,34 zu 10,73. Bei 500 gleichen Positionen öffnete sich die Liste mit 25 Inhalten pro Seite, auch die zweite Seite wurde geladen.

### Isolierter Geschwindigkeitstest

Chromium Headless Shell auf macOS arm64, 1280 × 800, lokal ausgelieferte React-Kartenansicht und MapLibre mit einfarbigem Hintergrund. Synthetische Daten aus fünf Inhaltstypen, lokale HTTP-Antwort mit der Server-Gruppierungsfunktion, gzip, 10 Mbit/s und 80 ms Latenz. Pro Fall 20 Seitenaufrufe, p95 als 19. sortierter Wert bis zum ersten MapLibre-idle mit sichtbaren Punkten.

| Treffer | p95 leerer Cache | p95 warmer Cache | komprimierte Übersicht | p95 Gruppierung im Speicher |
| --- | ---: | ---: | ---: | ---: |
| 5.000 | 1.434 ms | 602 ms | 2.810 Bytes | 5,24 ms |
| 25.000 | 1.384 ms | 640 ms | 3.170 Bytes | 4,92 ms |

Die Werte gelten für den isolierten Test mit simulierten Host-Abhängigkeiten. Sie schließen reale Datenbankzugriffe, Anmeldung, Fachfilterkosten und das Laden produktiver Mapstick-Kacheln aus. Die Ende-zu-Ende-Ladezeit einer realen Instanz steht aus.

### Nachprüfung nach dem Review

- [x] Reguläre paginierte Projektion mit 5.001 Einträgen bis zur Karte, über 10.000 generische Quellzeilen, Abbruch bei Seitenwiederholung sowie Positionsübernahme prüfen.
- [x] Fortlaufende Anzeige bei gleichen Zwischenständen, wachsende Ausdehnung und exakte Auswahl zusammengefasster Zellen prüfen.
- [x] PostgreSQL 17 lokal über Unix-Socket mit 25.000 synthetischen POI-Zeilen, Koordinaten und je 600 zusätzlichen Zeichen prüfen. EXPLAIN ANALYZE mit Instanz- und Typfilter ergab in zwei Läufen 49–51 ms für die Übersicht und 34–36 ms für einen Ausschnitt mit 99 Treffern. Der Scan verwarf vor der Übertragung 24.901 Zeilen. Die Gruppierung konkurrierender Quell-IDs benötigt weiterhin einen Scan. Die reduzierte Testdatenbank enthielt keine Rechte- oder Bindungsdaten.

### Prüfstand

- 31 Server-Tests, 149 UI- und Routentests sowie 26 Tests des Routing-Pakets bestanden. Der Projektionstest prüft unter anderem die Organisationsgrenze für Übersicht und Detailseite mit einer simulierten Datenbank.
- App-Typprüfung, Server-Runtime, OpenAPI, Dateiplatzierung und strikte OpenSpec-Prüfung bestanden.
- ESLint meldet für den bestehenden statischen Mainserver-Import in `app-route-pages.tsx` eine Nx-Grenzverletzung. Gegen den unveränderten Stand reproduziert.
- Für die offenen Teilprüfungen fehlen insbesondere eine angemeldete Instanz mit mehreren Berechtigungsständen, ein realer Stilwechsel, Messungen mit realen Datenmengen und Berechtigungen sowie die vollständige Abnahme bei schnellen Kontext- und Filterwechseln.
