## 1. Manifest und Katalog

- [x] 1.1 Alle Workspace- und installierten Plugin-Einträge je Profil erfassen. Vorhandene Versionen und bestätigte Produktstatus übernehmen. Das geprüfte externe Paket `application-workspace@0.0.2` mit eigenem Manifeststatus einbinden.
- [x] 1.2 SemVer und Produktstatus im bestehenden Manifest-/Katalogpfad validieren. Die Vorschau-Regel aus dem normalisierten Status ableiten. Alle Profile auf Vollständigkeit und unveränderte Verfügbarkeit prüfen.
- [x] 1.3 Verbraucher der Aktivierungsrichtlinienrevision prüfen und Paketversion und Richtlinienänderung entkoppeln. Den Erhalt bestehender Aktivierungen und manueller Entscheidungen sowie die Verarbeitung einer echten Richtlinienänderung nachweisen.

## 2. Versionshistorie und Studio-Anzeige

- [x] 2.1 Die bestehende PR-Changelog-Prüfung um Plugin-Zuordnungen und den Abgleich von Versionsänderung und Changelog erweitern. Ein Studio-only-PR und eine relevante Plugin-Änderung dienen als Gegenproben.
- [x] 2.2 Neue interne Plugin-Versionen im bestehenden Release-Prozess mit Git-Tag und Plugin-Release-Notes verknüpfen. Wiederholte Auslieferung einer Version, Hotfix und anschließendes reguläres Release auf stabile Zuordnungen prüfen.
- [x] 2.3 Status und Version in der bestehenden Modulübersicht anzeigen. Versionsbezogene Notes anhand des ausgelieferten Katalogeintrags abrufen und mit der vorhandenen Markdown-Darstellung anzeigen. Unveröffentlichte Version, Bestand ohne Historie und Abruffehler prüfen.

## 3. Externe Updates und Abnahme

- [x] 3.1 Exakte Paketversion, Integrität, Release-Quelle und Artefaktnachweis bei externen Updates über den bestehenden QS-/Kompatibilitätspfad prüfen. Den Review als Übernahmeentscheidung beibehalten.
- [x] 3.2 Mit FAQ die unveränderte und die geänderte Version im Studio prüfen. Mit `application-workspace` die exakte Paketübernahme und die Ablehnung eines fehlenden oder unpassenden Nachweises prüfen.
- [x] 3.3 Plugin-Leitfaden, Changelog-Workflow und betroffene Architekturabschnitte aktualisieren. Die Ergebnisse der Katalog-, Release-, Aktivierungs- und Kompatibilitätsprüfungen dokumentieren.

## Lokaler Nachweis

- Die Katalogprüfung umfasst 22 Workspace-Plugins mit zwei Vorschauen und das
  gepinnte Paket `application-workspace@0.0.2`. Die installierte Quelle wurde für
  Studio, SSF und die explizite Custom-Auswahl aufgelöst.
- Die SDK-Tests prüfen die Aktivierungsrichtlinie bei unveränderter Policy
  und bei einer echten Richtlinienänderung. Der FAQ-Git-Test prüft reine
  Studio-Änderung, Versionssprung, Hotfix und die erneute Auslieferung.
- Die Modul- und Server-Tests prüfen den Versionsdialog, die exakte
  Versionsbindung sowie die Zustände für fehlende oder unerreichbare Notes.
  Der externe Paketnachweis wurde mit identischen und abweichenden Bytes
  sowie fehlender oder fremder QS-Evidenz getestet.
- Die operative Abnahme steht beim ersten veröffentlichten GitHub-Release
  und beim ersten realen externen Update an. Die lokale Prüfung hat dafür
  die Paket- und Release-Verträge nachgestellt.
