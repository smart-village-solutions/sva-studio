## 1. Mainserver-Adapter

- [x] 1.1 Legacy-GraphQL-Operationen mit Typgrenze, exakter ID, Fresh Read und unabhängigem Readback implementieren.
- [x] 1.2 Gezielte Vitest-, Typ- und Server-Runtime-Gates für den Adapter ausführen.

## 2. Studio-Plugin und Rechte

- [x] 2.1 Seitenzuordnung und Inhaberschaftsübertragung an IAM anbinden und getrennte Update- und Delete-Scopes nachweisen.
- [x] 2.2 Tabelle, Onepager und Detailtabs mit Variante, Rich Text, Vorschau, Transfer, Löschung und Host-Historie anschließen.
- [x] 2.3 Fehler, Auth-Gates, Mandantentrennung, Variantenwechsel und Tastaturbedienung lokal prüfen.
- [x] 2.4 arc42 03, 05, 06, 08, 10 und 11 sowie Anwenderdokumentation pflegen.

Die lokalen Handler- und UI-Tests prüfen Scopes, Mandantenzuordnung, HTTP-Fehler, Tabaufteilung und Variantenwechsel. Ein Wegwerf-PostgreSQL mit Studio-Schema belegt die Rücknahme bei einem Auditfehler sowie die Isolation von Inhaberschaft und Mutationseinträgen. Im lokalen Studio mit Testdaten geprüft wurden die Tabellenverlinkung, das Kopieren einer Variante, der Tabwechsel per Pfeiltaste, die Löschbestätigung mit Escape und die mobile Ansicht im Dunkelmodus. Axe meldete für den Hauptinhalt der mobilen Detailansicht keine Befunde zu den geprüften WCAG-2.1-AA-Regeln.

## 3. Abnahme

- [ ] 3.1 CRUD und Scoped-Transfer mit dem vorgesehenen Studio-Zugang in einer Testkommune nachweisen.
- [ ] 3.2 End-to-End die App-Versionen, den Fallback und bestehende App-Verlinkungen nachweisen.
- [ ] 3.3 Das gepackte Plugin in einem frischen, kompatiblen Studio-Consumer laden und die Pflicht-Gates am finalen Commit nachweisen.
