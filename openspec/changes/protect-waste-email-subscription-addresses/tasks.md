[Tracking in GitHub Issue #2383](https://github.com/smart-village-solutions/sva-studio/issues/2383)

## 1. Abo-Ende und Versandgrenze

- [x] Waste-Schema, Migration und Abo-/Outbox-Verbraucher auf nullable Adressdaten für beendete Abos prüfen. Schema-SQL und Schemareferenz aktualisieren.
- [x] Aktivierung an Token, Status und gültigen Ablaufzeitpunkt im atomaren Update binden. Die Pending-Bereinigung ausschließlich nach der gespeicherten Gültigkeit auslösen.
- [x] Versandclaim, Abo-Widerruf und Ablaufbereinigung am Abo serialisieren. Erfolgsantwort, Rollback, begrenzten Versandversuch und Wiederaufnahme nach Prozessabbruch lokal prüfen.
- [x] Adresse und Adresshash in der Abmelde-Transaktion entfernen. Persistierte Aufträge einschließlich bereits gesendeter Einträge und freier Fehlertexte auf die benötigten Metadaten reduzieren.
- [x] Altbestandsentscheidung festhalten. Für #2383 wurde am 24. Dezember 2026 bestätigt, dass kein zu bereinigender Altbestand vorliegt. Der produktive Bereinigungslauf entfällt.

## 2. Suche im vorhandenen Monitoring

- [x] Vollständige Adressen im POST-Body validieren und Normalisierung und Hashbildung mit der Anmeldung teilen. Die bestehende Monitoring-Autorisierung und den Methodenschutz verwenden.
- [x] Paginierte Treffermenge und Trefferzahl mit exakt demselben Hash- und Aktivprädikat abrufen. Maskierte Antwort mit `Cache-Control: no-store` ausgeben.
- [x] Das Suchformular in der vorhandenen Ansicht umsetzen. Bei Suchänderung, Wechsel des Mandanten oder Verlust des Zugriffs keine alte Antwort ausgeben.

## 3. Nachweise und Dokumentation

- [x] PostgreSQL-Tests für Ablaufgrenze, gleiche Zeitstempel, Aktivierung gegen Abmeldung, laufenden und abgestürzten Dispatcher sowie wiederholten Widerruf ausführen.
- [x] Über alle gespeicherten Versandzustände prüfen, dass Adresskopien nach Ende des Abos entfernt sind. Abmeldelink wiederholen und anschließend denselben Hash vergeblich suchen.
- [x] Nachweisen, dass mehrere aktive Treffer möglich sind. Pending vor und nach DOI, abgemeldet, abgelaufen, anderer Mandant, unvollständige Adresse, direkter Request ohne Recht und Abbruch eines UI-Requests abdecken.
- [x] URL, API-Fehler und den lokalen Diagnosepuffer mit synthetischer Adresse und Digest prüfen.
- [x] In der Zielumgebung Anwendungslogs und Telemetrie mit einer autorisierten Testadresse und deren Digest prüfen. Den Nachweis auf den bereitgestellten Stand beziehen.
  - Am 24. Dezember 2026 um 23:17 Uhr MEZ lieferte die Suche im Staging-Mandanten `de-studio-sandbox` mit einer synthetischen Testadresse HTTP 200, `Cache-Control: no-store` und keine Treffer. In den 192 Loki-Anwendungslogzeilen von 23:16 bis 23:21 Uhr MEZ und in den verfügbaren Traefik-Metriken erschienen weder die Testadresse noch ihr Digest.
  - Der laufende Image-Digest war `sha256:75f490fecb51e49d68238a719027ef4a6860be9f072a042c1cf3ec5312c1855f`. Das [Staging-Profil](../../../config/runtime/remote/staging.vars) setzt `ENABLE_OTEL=false`. Der Nachweis deckt die aktiven Telemetriepfade des Profils ab.
- [x] [Bausteinsicht](../../../docs/architecture/05-building-block-view.md), [Laufzeitsicht](../../../docs/architecture/06-runtime-view.md) und [Querschnittskonzepte](../../../docs/architecture/08-cross-cutting-concepts.md) beim bestehenden Monitoring- und Dispatchpfad aktualisieren.
