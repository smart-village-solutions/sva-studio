## 1. Umsetzung

- [x] 1.1 Browserfähige Feiertagsverschiebung in `@sva/waste-management-contracts` anlegen und exportieren
- [x] 1.2 Tests für `advance` und `postpone`, Einzeltermin und Restwoche, unbetroffenes Datum, Sonntag-auf-Samstag-Anpassung und Woche über den Jahreswechsel ergänzen
- [x] 1.3 Studio-Vorschau auf die gemeinsame Berechnung umstellen; Regelauswahl und Hinweis auf unvollständige Regeln bleiben im Plugin
- [x] 1.4 Öffentlichen Kalender auf die gemeinsame Berechnung umstellen; manuelle Tour- und globale Verschiebungen bleiben vor den Feiertagsregeln
- [x] 1.5 Bestehende Tests beider Verbraucher sowie `test:types` und `lint` der betroffenen Projekte ausführen
- [x] 1.6 Ergebnisse beider Verbraucher im Browser vor und nach der Umstellung vergleichen
- [x] 1.7 Im öffentlichen Kalender per Unit-Test absichern: manuelle Tour- und globale Verschiebung vor Feiertagsregel, gespeicherte Regelreihenfolge, unvollständige Regeln, Zuordnung von `holiday-only` und `advance`; in Studio die Zuordnung von `holiday-only` und `advance`
- [x] 1.8 arc42-Bausteinsicht (`05-building-block-view.md`) ergänzen
- [x] 1.9 Plugin-Version `waste-management` auf 0.0.9 anheben
- [ ] 1.10 PR-Changelog `docs/changelog/entries/pr-<Nummer>.json` nach dem Öffnen des PR anlegen
