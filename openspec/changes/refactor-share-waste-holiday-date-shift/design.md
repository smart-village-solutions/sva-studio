## Context

Die Studio-Vorschau (`waste-management.tours.presentation.holidays.ts`) und der öffentliche Kalender (`public-waste-calendar-holiday-rules.ts`) enthielten inhaltlich identische Kopien von `addDays`, der Sonntagsanpassung beim Vorziehen, dem Wochenbeginn sowie `isDateAffectedByHolidayRule` und `applyHolidayRule`. Ein Vergleich der beiden Einzelregel-Funktionen im Issue fand in 22.620 Kombinationen gleiche Ergebnisse.

## Goals / Non-Goals

- Ziel: genau eine Implementierung der Verschiebung eines normalisierten Datums durch eine Regel.
- Nicht-Ziel: Normalisierung, Regelauswahl, Reihenfolge und Hinweise vereinheitlichen. Sie unterscheiden sich: Studio filtert die Regeln je Kalenderjahr, der öffentliche Kalender nicht.
- Nicht-Ziel: serverseitige Mainserver-Materialisierung mit variablen Verschiebungslängen.

## Decisions

- Die Berechnung liegt in `packages/waste-management-contracts/src/waste-management/holiday-date-shift.ts` neben `master-data-tour-date-shifts.ts`. Beide Verbraucher hängen bereits von `@sva/waste-management-contracts` ab; das Modul hat keine Imports, nutzt nur `Date` und ist browserfähig.
- Die Berechnung übernimmt das bisherige Verhalten unverändert, einschließlich der Behandlung ungültiger Daten (das Datum bleibt unverändert).

## Risks / Trade-offs

- Die Mainserver-Materialisierung (`packages/waste-management-runtime/src/operations/waste-management-mainserver-sync.materialization.shared.ts`) behält eine eigene, ähnliche Implementierung mit variablen Verschiebungslängen. Ändert sich nur das gemeinsame Modul, können Studio und öffentlicher Kalender von den Terminen in der App abweichen. Das Issue nimmt diesen Teil ausdrücklich aus; er ist unter „Open Questions“ als Folgearbeit festgehalten.

## Umsetzungsentscheidungen

1. **Namen und Ort (21.12.2026, technisch):** Exportiert werden `isWasteDateAffectedByHolidayRule`, `applyWasteHolidayRuleToDate` und die Typen `WasteHolidayShiftRule`, `WasteHolidayShiftDirection`, `WasteHolidayShiftCoverage` über den Paketeinstieg von `@sva/waste-management-contracts`. Das `Waste`-Präfix folgt den übrigen Exporten des Pakets.
2. **Regelauswahl im öffentlichen Kalender einmal (21.12.2026, technisch):** `calculatePublicWasteCalendarEntries` (`public-waste-calendar-occurrences.ts`) und `applyPublicWasteHolidayRulesToDate` (`public-waste-calendar-holiday-rules.ts`) enthielten zwei gleichwertige Regelauswahlen. Beide nutzen jetzt `resolvePublicWasteHolidayRules` und `applyResolvedPublicWasteHolidayRules` aus `public-waste-calendar-holiday-rules.ts`; die Regeln werden je Berechnung einmal aufgelöst. Die Auswahl bleibt beim Verbraucher, wie im Issue verlangt.
3. **Browser-Nachweis ohne Waste-Mandantendatenbank (21.12.2026, technisch):** Lokal lässt sich keine Waste-Mandantendatenbank provisionieren, weil die Queue `waste-provisioning` lokal keinen Worker hat. Deshalb wurden die echten Berechnungen beider Verbraucher (`calculateTourCalendarForYear`, `calculatePublicWasteCalendarEntries`) über eine temporäre Vite-Seite außerhalb des Repos in Chromium vor und nach der Umstellung verglichen. Dauerhaft sichern Unit-Tests in `public-waste-calendar-occurrences.test.ts` die Reihenfolge „manuelle Tour- oder globale Verschiebung vor Feiertagsregel“, die gespeicherte Regelreihenfolge, das Ignorieren unvollständiger Regeln und die Zuordnung von `holiday-only` und `advance`; `waste-management.tours.presentation.test.ts` sichert die Zuordnung in Studio.
4. **Bestehende Abweichungen bleiben unverändert (21.12.2026, aus dem Issue):** Die Regelauswahl bleibt beim Verbraucher, und die Berechnung ändert ihr Verhalten nicht. Die unter „Open Questions“ genannten Punkte bestehen deshalb unverändert fort.
5. **Plugin-Version (21.12.2026, aus dem Changelog-Gate):** Die Änderung an `packages/plugin-waste-management/src` erfordert laut `scripts/ci/check-studio-changelog.ts` einen Versionssprung. `waste-management` steigt von 0.0.8 auf 0.0.9; der PR erhält einen Eintrag unter `docs/changelog/entries/`.

## Open Questions

1. **Jahreswechsel zwischen Studio und öffentlichem Kalender:** Studio berücksichtigt je Kalenderjahr nur Regeln dieses Jahres, der öffentliche Kalender alle. Eine vorziehende Restwochen-Regel am 01.01. verschiebt Termine Ende Dezember des Vorjahres, eine verschiebende Restwochen-Regel am 31.12. Termine Anfang Januar des Folgejahres – beides nur im öffentlichen Kalender, nicht in Studio. Beispiel: Ein Dienstagstermin am 29.12.2026 mit einer vorziehenden Restwochen-Regel am 01.01.2027 erscheint in Studio am 28.12., im öffentlichen Kalender am 26.12.
2. **Sonntag in der Restwoche:** Wochentage werden mit Sonntag = 0 verglichen. Der Sonntag zählt daher als frühester Tag seiner montagsbasierten Woche: Eine vorziehende Restwochen-Regel verschiebt auch den Sonntag nach dem Feiertag; eine verschiebende Regel an einem Sonntag betrifft die ganze Woche.
3. **Verschieben vom Samstag:** Beim Verschieben fehlt eine Sonntagsanpassung. Ein betroffener Samstagstermin landet auf einem Sonntag.
4. **Mainserver-Materialisierung:** Folgearbeit, die Materialisierung auf die gemeinsame Berechnung umzustellen (siehe „Risks / Trade-offs“).
