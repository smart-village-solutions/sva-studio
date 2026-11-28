# Workspace-Plugin-Katalog und Image-Sollinventar vereinheitlichen

## Why

Beim unabhängigen Pilot zu Plan 043 musste `pilot-notes` sowohl in `apps/sva-studio-react/plugin-catalog.json` als auch in `apps/sva-studio-react/src/lib/plugin-catalog-inputs.studio.ts` registriert werden. Der Host besitzt bereits einen Parser für diesen Katalog und einen Filter für die Auslieferungsprofile. Die doppelte Deklaration kann Abweichungen bei Reihenfolge, Sichtbarkeit und registrierten Beiträgen verursachen.

## What Changes

- Die benannten Profile `studio` und `ssf` leiten ihre Workspace-Einträge über den vorhandenen Parser und Profilfilter aus `plugin-catalog.json` ab. Die bisherigen TypeScript-Listen entfallen. Ein neuer aktiver Studio-Eintrag ist damit eine ausdrückliche Änderung im Katalogdiff. Das Image-Prüfwerkzeug prüft unabhängig gemessene Artefakte gegen diesen Stand.
- Der Host ergänzt installierte Einträge weiterhin genau einmal aus der bestehenden manifestgeprüften Profilauflösung. Profilgrenzen, Reihenfolge und die Semantik von deaktivierten Vorschauen werden in den vorhandenen Host-Tests belegt.
- Der Pilot wiederholt die Host-Registrierung mit einem bereits verknüpften Workspace-Paket. Der messbare Erfolg ist eine manuelle Katalogdeklaration statt zwei. Paketverknüpfung und Übersetzungsressourcen bleiben eigenständige Integrationsschritte.

## Betroffene Bereiche

Betroffen sind die Studio- und SSF-Kataloginputs, ihre Verbraucher im Host und die vorhandenen Katalog-, Distributions- und Runtime-Tests. Der Entwurf baut auf `allow-selectable-studio-plugin-sets` und `refactor-installed-plugin-entrypoint-resolution` auf. Für die Umsetzung sind die Plugin-Bausteine und die Distributionsgrenze in arc42, Abschnitte 05 und 08, abzugleichen.

Die statische Workspace-Importauswahl bleibt bei belegten Profilgrenzen erhalten. Im zweiten Lieferabschnitt entfernen Artefakterzeugung und Image-Verifier ihre manuellen Workspace-Inventare. Beide verwenden die vorhandene Profilauswahl. Das Prüfwerkzeug lädt den Katalog aus dem explizit erwarteten Quellcommit. Die Prüflogik selbst stammt weiterhin aus dem Checkout des Prüfwerkzeugs.

Die bestehende alphabetische Workspace-Reihenfolge der benannten Artefakte und die Katalogreihenfolge samt Fingerprint in Custom sind Vertragsbestandteile. Die physische Paketprüfung behält die bestehende Ausnahme für das gebündelte Waste-Plugin und dessen Runtime- und Contracts-Pakete. Der Verifier vergleicht die Sollauswahl mit unabhängig aus dem Image gelesenen Labels, Manifest, Paketbestand und Chunk-Hashes.

Lässt sich ein Quellcommit oder ein gültiger Katalog nicht lesen, bricht die Prüfung mit einer eindeutigen Fehlermeldung ab. Bestehende Images mit einem kompatiblen Katalog werden anhand mindestens zweier tatsächlicher Quellrevisionen mit verschiedenen Workspace-Mengen geprüft. Der Rückweg ist die gemeinsame Rücknahme der Umstellung von Artefakt und Verifier. Die Promotion bleibt beim geltenden Rollout-Prozess.

## Invarianten und Nachweis

- Im Studio enthält der Ausgangsstand 18 aktive Workspace-Einträge und die deaktivierten Vorschauen `notifications` und `assistant`. SSF enthält den Workspace-Eintrag `ssf`. Der Vergleich am Implementierungsstand prüft die Reihenfolge einschließlich der Vorschauen und aktualisiert die Baseline bei belegten Änderungen an `main`.
- Eine Vorschau bleibt in der Modulübersicht sichtbar. Sie registriert keine aktiven Browser-, Routing-, IAM-, Server- oder Job-Beiträge. SSF erhält keine Studio-Fachbeiträge.
- Der konfigurierte installierte Kandidat `application-workspace` erscheint über die bestehende Profilauflösung genau einmal in Studio. SSF und Custom erhalten keinen Eintrag dafür.
- Fehlerhafte Katalogdaten brechen über die vorhandene Validierung ab. Die Host-Tests prüfen dieselbe Katalogauswahl wie der Build. Die bestehenden Build- und Image-Prüfungen belegen weiterhin die Profilgrenzen aller drei Profile.
