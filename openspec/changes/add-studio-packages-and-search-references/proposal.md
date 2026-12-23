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
- Die Änderung und ihr Indexauftrag entstehen in derselben RLS-Transaktion. Der Worker verarbeitet aktuelle Revisionen pro Verweis in Reihenfolge, wartet die Meili-Aufgabe ab und kann wiederholen. Fehlgeschlagene Indexabfragen werden als unvollständig ausgewiesen. Reguläre Suchergebnisse bleiben sichtbar.
- Nur ausgelieferte Plugins haben Versionshinweise aus dem vorhandenen Endpunkt und können im Rahmen ihrer IAM-Verträge zugewiesen werden. Katalogdaten, Berechtigungsprüfung, URL-Filter und gemeinsame Ergebnispaginierung werden gezielt geprüft.

## Release-Notes-Entwurf

- Studio: Unter „Packages“ stehen eine gruppierte Kartenansicht, eine kompakte Tabelle und Details zu verfügbaren und geplanten Packages bereit.
- Suche 0.0.3: Eigene Suchverweise lassen sich im Package „Suche“ pflegen und bei passenden Anfragen in der Studiosuche finden.
