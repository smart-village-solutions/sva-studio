## Umsetzung

- [x] Gruppierten Package-Katalog und Details an den vorhandenen Einstieg anbinden.
- [x] Mandantengebundene Suchverweise mit Berechtigungen, Revisionen und Indexaufträgen umsetzen.
- [x] Suchverweise in die gemeinsame Studio-Ergebnisverarbeitung integrieren.
- [x] Fachliche Regressionen, Datenisolation und Runtime-Verträge prüfen.

## Nachweise

- Alle 52 Vorschauen stimmen auf Deutsch in Name, Beschreibung und Gruppierung mit dem Figma-Entwurf überein.
- 290 gezielte Tests prüfen Paketansichten, Einstellungen, Suchergebnisverarbeitung, Routing und Server-Verträge. Studio-Typprüfung und Server-Runtime-Prüfung sind erfolgreich.
- 129 gezielte Regressionstests und die Studio-Typprüfung bestätigen die Anbindung über die bestehende Meilisearch-Schnittstelle des Tenants.
- Im ESLint-Abgleich mit dem Ausgangsstand wurden fünf bestehende Importbefunde bestätigt.
- Temporäres PostgreSQL 17 geprüft. Migration Up und Down, Mandantenisolation bei Lesen und Schreiben, Rücknahme, Löschung des Testmandanten und Gleichheit des Schema-Dumps sind bestätigt.

## Inbetriebnahme

- [ ] Den Verweisindex auf dem Suchdienst des Tenants bereitstellen, den Schlüssel in seiner bestehenden Schnittstelle hinterlegen und den veröffentlichten Treffer im Studio prüfen.
- [ ] Den Release-Notes-Entwurf dem nummerierten PR-Eintrag nach dem Studio-Changelog-Workflow zuordnen.
