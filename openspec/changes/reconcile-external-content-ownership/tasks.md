## 1. Vorprüfung

- [x] 1.1 Bestehende Studio-Transfer-, Kontoanlage- und Gutscheinpfade mit lokalem Mainserver-Release vergleichen.
- [x] 1.2 Grenzen der verfügbaren Identitätsdaten prüfen und externe Inhaberschaft von der Kontoanlage trennen.
- [ ] 1.3 Gutschein-Schreibwege und deployten Release prüfen. Je Gutschein den Einlöseort und alle Geschwister mit aktuellen Providern im selben Mandanten vergleichen. Separat freigegebene Live-Prüfung nur lesend ausführen.
- [x] 1.4 Fachliche Freigabe vor Implementierung einholen.

## 2. Umsetzung und Tests

- [x] 2.1 Bestehenden Refresh und Detailnachlauf um eindeutigen, versionssicheren Abgleich ergänzen. Gleichzeitige Reads, veraltete Antworten und Studio-Transfers testen.
- [ ] 2.2 Rechte für alten und neuen Inhaber, Organisationswechsel, Listen und Detailzugriff prüfen. Fehler beim Audit müssen den lokalen Wechsel zurückrollen.
- [x] 2.3 Externe Beobachtung, Erstabgleich und Studio-Transfer in Historie und Audit trennen. Wiederholungen und Rückwechsel testen.
- [x] 2.4 Administrativ bestätigte stille Anlage in Formular und Server prüfen. Inaktiv, keine Einladung, Rollen, Gruppen oder Provideranlage. Externe Inhaber in Liste und Detailansicht kennzeichnen.
- [ ] 2.4a Reale Keycloak-Teilerfolge, Mandantentrennung und nachträgliche Verifizierung mit Testkonten nachweisen.
- [ ] 2.5 Erst nach der Gutscheinprüfung gemeinsame und widersprüchliche Gruppen testen. Keine Teilkorrektur, keine geänderten Kontingente oder Einlösungen.
- [ ] 2.6 Auf Dev externen Wechsel, erneuten Abgleich und Rechtewechsel im Browser nachweisen. Betriebsdokumentation ergänzen.

## Lokaler Zwischenstand

- Zu 1.2 und 2.4 liefert im lokal geprüften Mainserver `17deaa4f` der Management-Endpunkt `GET /api/v1/accounts/:id` eine Benutzeradresse und Rolle sowie sensible OAuth-Daten. Er belegt weder eine eindeutige persönliche Studio-Identität noch die Abgrenzung von technischen Organisationszugängen. Auch die lesende Prüfung in Musterhausen belegt keine eindeutige persönliche Identität. Keine Anbindung oder Kontoanlage auf dieser Grundlage.
- Zu 2.1 bis 2.3 sind die externe Inhaberschaft ohne lokale Bindung, die spätere Zuordnung bei gleicher Quellversion und die Trennung von Erstabgleich und Wechsel lokal umgesetzt. PostgreSQL-Tests decken Wiederholung, Rückwechsel, parallele Transfersperre, offenes Journal, Konflikt, Verbindungswechsel und Auditfehler ab. Der Nachweis der vollständigen Rechtewechsel und der Dev-Test stehen aus.
- Zu 1.3 und 2.5 bleiben POI und Gutscheine bis zum Nachweis des vollständigen Gruppenstands vom neuen Nachzug ausgenommen.

## Nachverfolgung außerhalb von PR #2634

- [ ] Bei Bedarf einen geführten Wechsel der Verbindungsreferenz für einen nachweislich identischen Mandanten und Datenbestand prüfen. Bis dahin gilt das [manuelle Betriebsverfahren](../../../docs/reference/content-ownership-transfer.md#geänderter-mainserver-anschluss). Eine abweichende Verbindung bleibt standardmäßig gesperrt.
