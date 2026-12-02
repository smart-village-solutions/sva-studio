## Why

Eine um 90 Beschriftungen ergänzte App-Textdatei wurde beim Upload als Konflikt abgewiesen, weil Formatversion und unveränderlicher Quellenstand bisher dieselbe Identität besitzen. Selbst ein Import mit neuer Versionsnummer reicht wegen der festen Export-Prüfsummen nicht für die App-Auslieferung.

## What Changes

- Format 2 bleibt der geprüfte App-Vertrag. Unterschiedliche Inhalte erhalten eigene unveränderliche Manifest-UUIDs unter derselben Formatversion. Derselbe aktuelle Import bleibt idempotent.
- Import und Basiswechsel erhalten Übersetzungen, redaktionelle deutsche Werte und gewählte Zielsprachen. Geänderte deutsche Defaults werden aktualisiert, sodass bestehende Quell-Digests veraltete Übersetzungen erkennen.
- Export und Auslieferung akzeptieren kompatible Format-2-Erweiterungen mit normalen Texten. Funktionsformen, Platzhalterverträge, sichere Schlüsselbäume und App-Kompatibilität bleiben geprüft.
- Versiegelte Textstände, Tenantgrenzen und die Bindung laufender Übersetzungsjobs bleiben unverändert.

## Impact

Betroffen sind `core`, `data-repositories`, die Manifest-Unique-Constraint in `data` und die zugehörigen Tests und Dokumentation. Keine neue Tabelle, kein neuer Dienst, keine automatische Veröffentlichung und kein Production-Rollout. Der vorhandene globale Entwurf bleibt der Zeiger auf die aktuelle Quelle. Der Nutzer hat Prozessreview, Umsetzung, PR und Rollout bis Staging beauftragt.
