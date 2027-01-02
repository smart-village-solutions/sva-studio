# Manuellen Mainserver-Abgleich sofort bestätigen

## Why

Wer in der Inhaltsübersicht auf „Aktualisieren“ klickt, wartet heute auf die erste Seite jedes angefragten Typs. Bei einer langsamen Quelle kann die Oberfläche minutenlang keine Annahme bestätigen. Gleichzeitig kann eine leere Antwort entweder einen laufenden Erstabgleich oder einen tatsächlich leeren Bestand bedeuten.

## What Changes

Der autorisierte manuelle Refresh bestätigt die lokale Annahme mit HTTP 200 und `accepted` oder einen bereits laufenden Abgleich mit `already_running`. Der reguläre Listenabruf zeigt gespeicherte Seiten sofort, meldet den erfolgreichen Hot-Refresh nach dem Speichern der priorisierten Seiten und weist die endgültige Trefferzahl nach vollständigem Abgleich aus. Ein abgeschnittener oder teilweise ungültiger Bestand erhält einen erkennbaren Abschlussgrund. Vorhandene autorisierte Zeilen bleiben nutzbar.

**Kompatibilität.** Der Zeitpunkt der Standardantwort ändert sich. Aufrufer, die gespeicherte Inhalte benötigen, müssen den Fortschritt aus der Listenabfrage auswerten. Der Rollback mit `SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED=false` wartet auf das Laufende. Die Zugangsdaten-Wiederherstellung hat einen eigenen Ergebnisvertrag. [Betriebs-Runbook](../../../docs/development/runbook-sva-mainserver.md#inhaltsprojektion-betreiben) · [Bestehender Recovery-Vertrag](../reduce-mainserver-credential-gaps/specs/sva-mainserver-integration/spec.md)

## Impact

Die beiden Spec-Deltas betreffen Abschnitt 3 von Plan 044. Die Umsetzung erweitert den vorhandenen Projektionskoordinator, dessen Sync-State und die bestehende Listenbeobachtung. Der HTTP-Vertrag und die arc42-Laufzeitsicht werden zusammen mit dem Code aktualisiert. [Mainserver-Integration](./specs/sva-mainserver-integration/spec.md) · [Inhaltsliste](./specs/content-management/spec.md) · [HTTP-Vertrag](../../../docs/api/iam-v1.yaml#L1769) · [arc42-Laufzeitsicht](../../../docs/architecture/06-runtime-view.md#mainserver-projektionsrefresh)

Der entscheidende Nachweis hält die erste Mainserver-Seite fünf simulierte Minuten zurück. In diesem Zeitraum erhält die Redaktion bereits die Annahme und kann eine vorhandene autorisierte Liste bedienen. Nach Freigabe der Seiten sind Hot-Erfolg und Gesamtabschluss separat beobachtbar. [Entwurf](./design.md) · [Umsetzung und Abnahme](./tasks.md) · [Plan 044, Abschnitt 3](../../../plans/archive/044-content-list-visibility-and-mainserver-refresh.md#3-minutenlangen-mainserver-abgleich-bedienbar-machen)
