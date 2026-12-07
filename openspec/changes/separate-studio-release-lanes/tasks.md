## 1. Vertrag und Cutover vorbereiten

- [ ] Überschneidungen mit `add-studio-release-and-hotfix-process` sowie aktuelle GitHub-Regeln, Controller-Refs und Git-Abstammungsverbraucher prüfen.
- [ ] Live-Baselines für Dev, Staging und Production belegen. Branch-Basierung, Erhalt unveröffentlichter Änderungen und Rückweg für GitHub-Regeln sowie App/Config/Daten festlegen.
- [ ] Abnahmenachweis im Feature-PR, technische Nachweise für rein technische Änderungen, Korrekturprüfung für direkte Hotfixes und diffbezogene Zusatzprüfungen in die bestehenden Release- und PR-Pfade integrieren. Für Hotfixes mit DB-, Auth- oder Infrastrukturänderungen eine isolierte produktionsnahe Probe vorsehen.

## 2. Bestehenden Pipeline-Pfad erweitern

- [ ] `Build`, `App E2E` und `Promote` gemeinsam auf eindeutige Quellen und exakte Build-, Test- und Digest-Evidenz umstellen. Automatische Zielmutation ausschließlich für `dev`.
- [ ] Staging-Auswahl, separaten Production-Kandidaten und Hotfix in den bestehenden Workflows abbilden. Produktionsfreigabe durch den berechtigten Auslösenden und die übrigen Berechtigungsgrenzen prüfen.
- [ ] Production-Rennen, veraltete Freigaben, fehlende oder falsche Evidenz sowie Dev-/Staging-only-Quellen vor Zielmutation blockieren. Freigabe, Baseline, Run/Attempt, Source-SHA und Digest im Ergebnis nachvollziehbar binden.
- [ ] Restore, Backup-Agent und Backup-Drills gegen zulässige Live-Quellen verifizieren. Nachweis erbringen, dass ein konkurrierender Lauf, ein Wiederholungsversuch und ein fehlgeschlagener Daten-/Schemapfad konsistent abbrechen oder wiederaufgenommen werden können.

## 3. Betrieb und Teameinführung

- [ ] OpenSpec, [arc42-Deployment-Sicht](../../../docs/architecture/07-deployment-view.md), [Rollout-Leitfaden](../../../docs/guides/studio-rollout-process.md), `CONTRIBUTING`, PR-Vorlage und Branching-Hinweise synchronisieren.
- [ ] Nachweisen, dass ein Dev-Push nur Dev erreicht, ein Staging-only-Digest in Production scheitert, B bei unverändertem A+B+C-Staging gezielt live gehen kann und der direkte Hotfix samt Rückführung funktioniert. Bestehende Backup-, Datenschema-, Readiness- und Rollback-Gates anhand der Live-Quellen prüfen.
- [ ] Aktive Entwickler:innen vor dem Cutover über Termin, neue PR-Basis und Rollout-Leitfaden informieren. Offene Feature-PRs gegen `main` prüfen und den jeweiligen Autor:innen den Wechsel auf `dev` erläutern. Verifizierte Beispielruns nach dem Cutover verlinken.
