# Paketkatalog und Suchverweise im Studio

## Motivation

Studio-Betreiber benötigen einen Einstieg, der den Zweck und die Verfügbarkeit eines Packages erläutert. Beim Package Suche benötigen sie eine Möglichkeit, relevante Ziele über selbst gewählte Suchbegriffe auffindbar zu machen.

## Umfang

- Der bestehende Einstieg für Packages bietet gruppierte Karten, eine kompakte Tabelle und Details mit Übersicht, Einstellungen und Versionshinweisen, soweit das konkrete Package sie anbietet.
- Alle 52 Kandidaten des Figma-Entwurfs stehen als lesbare Planungsvorschau bereit. Die vorhandene Root-Zuweisung und die Mandantenberechtigungen gelten für ausgelieferte Pakete.
- Das Such-Plugin verwaltet mandantengebundene Entwürfe und veröffentlichte Suchverweise. Die Studiosuche sortiert, filtert und paginiert passende Verweise gemeinsam mit bestehenden Treffern.
- Betroffen sind Host-Routing, Paketkatalog, Such-Plugin, IAM und der bestehende Job-Runner. Der Verweisindex liegt auf dem bereits für den Tenant angebundenen Meilisearch-Dienst. Sein eingeschränkter Schlüssel wird in derselben Schnittstelle verschlüsselt gespeichert.

## Invarianten und Nachweise

- Der aktive Tenant aus der Autorisierung begrenzt Speicherung, Indexabfrage und SQL-Auflösung. Der getrennte Meilisearch-Index enthält nur Schlüssel, Tenant, Revision und Suchbegriffe. Bei der Auflösung prüft PostgreSQL zusätzlich Veröffentlichungsstatus und Indexrevision. Tests decken Fremdtenant, Rücknahme und veraltete Treffer ab.
- Die Änderung und ihr Indexauftrag entstehen in derselben RLS-Transaktion. Bei der Anlage verwendet das Formular für Wiederholungen dieselbe Verweis-ID. Der Worker prüft die aktuelle Revision, speichert die Meilisearch-Aufgaben-ID im bestehenden Studio-Job und fragt sie bei einem Retry weiter ab. Die Datenbank bestätigt nur die weiterhin aktuelle Revision des zugehörigen Jobs. Fehlgeschlagene Indexabfragen werden als unvollständig ausgewiesen. Reguläre Suchergebnisse bleiben sichtbar.
- Nur ausgelieferte Plugins haben Versionshinweise aus dem vorhandenen Endpunkt und können im Rahmen ihrer IAM-Verträge zugewiesen werden. Katalogdaten, Berechtigungsprüfung, URL-Filter und gemeinsame Ergebnispaginierung werden gezielt geprüft.

## Architekturbezug

Die Änderung ist in der [Kontextabgrenzung](../../../docs/architecture/03-context-and-scope.md), der [Bausteinsicht](../../../docs/architecture/05-building-block-view.md) und der [Verteilungssicht](../../../docs/architecture/07-deployment-view.md) dokumentiert.

## Release Notes

Der [Changelog zu PR #2605](../../../docs/changelog/entries/pr-2605.json) enthält die Studio-Release-Notes und die Versionshinweise für Suche `0.0.3`.
