# Plugin-Versionen und Changelogs

## Anlass

Die Modulübersicht soll für jedes Plugin den Produktstatus und die tatsächlich ausgelieferte Version zeigen. Ein Studio-Release kann unveränderte Plugins weiter ausliefern. Deren Versionsnummern und Versionshistorien bleiben dabei stabil.

## Umfang

- Alle Plugins in den jeweils sichtbaren Profilkatalogen erhalten eine SemVer-Version und den Produktstatus **In Entwicklung** oder **Aktiv**. Die Mandantenaktivierung bleibt eine eigene Einstellung.
- Auslieferungsrelevante Änderungen an internen Plugins erhalten im selben Studio-PR einen Versionssprung und einen dem Plugin zugeordneten Changelog-Eintrag. Der bestehende Studio-Release-Prozess verknüpft neue Plugin-Versionen mit ihren eigenen Git-Tags und Release Notes.
- Die Versionsnummer öffnet den passenden Changelog im Studio. Externe Plugins verwenden die Release Notes ihres tatsächlich installierten Pakets.
- Externe Updates werden nach dem bestehenden [Plugin-Qualitätsvertrag](../../../docs/development/plugin-development.md#qs-06-echte-plugin-host-kompatibilität) mit Paketnachweis und gezieltem Studio-Kompatibilitätstest übernommen.

Der Entwurf umfasst Manifest, Katalog, Modulübersicht und die Erweiterung der bestehenden Changelog- und Release-Prüfungen. Repository-Migrationen, ein eigener Deploymentpfad, eine automatische Übernahme externer Updates und weitere Produktstatus liegen außerhalb des Umfangs.

## Technischer Entwurf

- Der normalisierte Katalog führt Version und Produktstatus aus dem Manifest. Die vorhandene Vorschau-Regel wird auf diesen Status abgebildet. Der Katalog wird über alle unterstützten Profile geprüft. Vor der Umstellung werden die vorhandenen Versionen übernommen und Produktstatus aus der bestätigten Freigabe ermittelt. Das extern installierte Plugin `application-workspace` wird im selben Änderungsumfang auf das geprüfte Release `0.0.2` mit eigenem Manifeststatus aktualisiert.
- Der vorhandene PR-Changelog bleibt die Quelle für pluginbezogene Release-Texte. Zuordnungen erfolgen ausdrücklich je Plugin. Ein Studio-Release, ein erneuter Build und ein unveränderter Plugin-Vertrag brauchen keinen Versionssprung. Host- oder SDK-Änderungen können trotzdem Kompatibilitätstests auslösen. Changelog-Auswahl und Tag beziehen sich auf das tatsächlich freigegebene Plugin. Eine spätere Studio-Version oder ein Hotfix darf die Zuordnung einer bereits veröffentlichten Plugin-Version nicht überschreiben.
- Die vorhandene authentifizierte Changelog-Darstellung wird für die Modulübersicht wiederverwendet. Der Server löst Release-Quellen anhand des validierten Plugin-Katalogs und der installierten Version auf. Externe Quellen müssen für das jeweilige Paket im Studio-Vertrag festgelegt sein. Ein Anzeige- oder Abruffehler beeinflusst weder die Modulaktivierung noch die angezeigte Version.
- Die Paketversion fließt heute in die Revision der Mandanten-Aktivierungsrichtlinie ein. Vor der Umstellung werden ihre Verbraucher und bestehende Aktivierungsstände geprüft. Ein reiner Versionssprung muss bestehende Aktivierungen und manuelle Entscheidungen erhalten. Echte Änderungen der Aktivierungsrichtlinie müssen weiterhin erkannt und verarbeitet werden.

## Nachweise und Dokumentation

Der Vollständigkeitsnachweis umfasst alle Katalogeinträge. FAQ erprobt zwei Studio-Releases mit unveränderter beziehungsweise geänderter FAQ-Version. `application-workspace` erprobt die Übernahme eines externen Pakets einschließlich eines fehlenden oder unpassenden Prüfnachweises. Die Release-Zuordnung deckt außerdem einen Hotfix und die erneute Auslieferung einer unveränderten Plugin-Version ab.

Bei der Umsetzung werden der Plugin-Leitfaden, der Changelog-Workflow und die betroffenen arc42-Abschnitte [Bausteinsicht](../../../docs/architecture/05-building-block-view.md), [Verteilungssicht](../../../docs/architecture/07-deployment-view.md) und [Querschnittliche Konzepte](../../../docs/architecture/08-cross-cutting-concepts.md) aktualisiert. Der [Studio-Rollout](../../../docs/guides/studio-rollout-process.md) bleibt maßgeblich.
