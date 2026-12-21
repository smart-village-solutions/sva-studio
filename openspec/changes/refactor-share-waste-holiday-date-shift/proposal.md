# Change: Feiertagsverschiebung zwischen Studio-Vorschau und öffentlichem Abfallkalender teilen (#2439)

## Why

Studio-Vorschau (`plugin-waste-management`) und öffentlicher Abfallkalender (`public-waste-calendar-web`) entscheiden getrennt, ob ein normalisiertes Abholdatum von einer Feiertagsregel betroffen ist und wohin es sich verschiebt. Beide Kopien liefern heute dieselben Ergebnisse. Ändert sich künftig nur eine Kopie, sehen Bürgerinnen und Bürger einen anderen Abholtermin als die Redaktion in Studio.

## What Changes

- Die Berechnung auf normalisierten Daten liegt einmal browserfähig in `@sva/waste-management-contracts` (`isWasteDateAffectedByHolidayRule`, `applyWasteHolidayRuleToDate`).
- Studio-Vorschau und öffentlicher Kalender verwenden diese Funktionen und löschen ihre Kopien.
- Normalisierung der Eingaben, Rückmeldung zu unvollständigen Regeln, Regelauswahl und Anwendungsreihenfolge bleiben bei den bisherigen Verbrauchern.
- Im öffentlichen Kalender ersetzt eine gemeinsame Regelauswahl die zweite, gleichwertige Kopie in der Terminberechnung.

## Nicht-Ziele

- Keine Änderung des fachlichen Verhaltens, der Datenformate oder der Oberfläche. Bestehende Abweichungen zwischen den Verbrauchern sind in `design.md` unter „Open Questions“ festgehalten.
- Die serverseitige Mainserver-Materialisierung mit variablen Verschiebungslängen bleibt unverändert.

## Impact

- Affected specs: `waste-management`, `public-waste-calendar` (bestehende Ausgabe bleibt maßgeblich)
- Affected code: `packages/waste-management-contracts`, `packages/plugin-waste-management` (Version 0.0.9), `apps/public-waste-calendar-web`
- Affected arc42: `05-building-block-view.md` (Fachfunktionen von `@sva/waste-management-contracts`); es entsteht kein neues Paket und keine neue Abhängigkeit, beide Verbraucher nutzen `@sva/waste-management-contracts` bereits. Kein ADR.
