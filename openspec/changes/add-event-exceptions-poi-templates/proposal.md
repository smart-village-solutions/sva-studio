# Veranstaltungen mit Ausnahmen, POI und Vorlagen

## Why

Die Redaktion braucht auslassbare Serientermine, wiederverwendbare Veranstaltungsorte und benannte Vorlagen. Der Editor setzt nur repeat. Im SaaS-Mainserver steuert recurring die Generierung. Die Mutation kennt die POI-ID, die Detailabfrage gibt sie bisher nicht zurück.

## What Changes

- Seriensteuerung beim Anlegen und Bearbeiten synchronisieren. Einzelne Kalendertage einer Reihe ausnehmen und wieder zulassen.
- POIs im aktuellen Mandanten suchen, Ortsdaten übernehmen, Zuordnung wechseln oder lösen.
- Vorlagen getrennt von Veröffentlichungen im Studio verwalten und beim Anlegen als Kopie übernehmen.

## Impact

Betroffen sind content-management, plugin-events, Studio-Host und Datenhaltung, sva-mainserver sowie die SaaS-GraphQL-API und Terminerzeugung. arc42 Abschnitte 05 (Bausteine) und 06 (Laufzeit) beschreiben die Zuständigkeiten.
Keine Terminverschiebung, Feiertagslogik, automatische POI-Synchronisierung oder Vorlagenfreigabe. Kein Rollout.
