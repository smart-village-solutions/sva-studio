# Technischer Entwurf: Gemeinsamer Vertrag für Modulseiten

## Ausgangslage (Studio `origin/main` 6dd89d4fe)

- `packages/sva-mainserver/src/app-configuration.ts` Z. 7–14: `booleanField`, `numberField` (nur `int().positive()`), jeweils `.strict()`; Z. 25–30 `appConfigurationFieldsSchema` mit genau `alternativeLocation` und `tileTitleLines`; Z. 32–52 Save-Schema mit vollständigem `baseline`; Z. 103–110 Ergebnis `saved | review | unsupported | unconfirmed | missing`.
- `packages/sva-mainserver/src/server/app-configuration-reconciliation.ts` Z. 63–95: `reconcileAppConfiguration(raw, current, revision, input)` vergleicht mit `!==` und kennt nur den aktuellen Rohtext.
- `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` Z. 45–63: jede Operation prüft Plugin `application-workspace` und `application-workspace.settings.read` bzw. `.update`.
- `apps/sva-studio-react/src/components/sidebar-primary-items.tsx` Z. 131–138: „App“-Einträge nur mit `appConfigurationReadAccess`.

## Entscheidungen

Herkunft: Entscheidung 9 Carsten (08.12.2026); alle anderen sind Korrekturen aus dem Review der ersten Tranche (Carsten, 08.12.2026) und werden mit diesem PR von Philipp abgenommen; Daniel prüft die technische Umsetzbarkeit.

1. **Feldregister.** Jedes bearbeitbare Feld hat genau einen Eintrag: `field` (Name im Vertrag), `document` (Dokumenttyp, z. B. `globalSettings`, `voucherHome`), `path` (JSON-Pfad), `kind` (Schalter, Zahl, Text, Auswahl, Liste, Geheimnis …), `plugin` (zuständiges Plugin) mit `readAction` / `updateAction`, `minAppVersion` (erste App-Version, die das Feld auswertet; leer = alle). Die bisherigen Felder `alternativeLocation` und `tileTitleLines` gehören zu `application-workspace` mit `application-workspace.settings.read` / `.update`. Ein Feld darf nur einem Plugin gehören; Container werden nicht pauschal zugeordnet (`add-shared-app-configuration`, plugin-platform).
2. **Rechte je Feld.** Erlaubt ist ein Feld, wenn das Plugin für den Mandanten aktiv ist und der Nutzer dessen `readAction` (Lesen) bzw. zusätzlich `updateAction` (Ändern, Konfliktentscheidung) hat. Der Server bestimmt vor jeder Antwort die erlaubten Felder:
   - Projektion, Konfliktantwort und Ergebnis enthalten nur erlaubte Felder.
   - `baseline`, `changes` und `choices` sind je Feld optional; ein nicht erlaubtes Feld in einem davon lehnt den ganzen Request ab (`rejected`, Grund `forbiddenField`), ohne Write.
   - Inhaltsrechte und Rechte anderer Module genügen nie.
   Umsetzung: Die festen Schemas werden aus dem Register erzeugt (alle Felder optional, `.strict()` gegen unbekannte Namen); `run()` prüft statt eines festen Plugins die Felder des Requests.
3. **Zugriff je Dokument.** Variantenliste und Lesen nach ID sind erlaubt, wenn der Nutzer mindestens ein Feld dieses Dokumenttyps lesen darf. Die Liste enthält nur Dateien mit exakt dem Namen des Dokumenttyps (Groß-/Kleinschreibung beachtet). Beim Lesen und Speichern nach ID liest der Server zuerst den Datensatz und prüft den Namen; eine ID einer anderen Datei wird abgelehnt (`rejected`, Grund `foreignDocument`). Anlegen und Löschen ganzer Varianten bleibt bei `integration.manage`.
4. **Navigation.** „Module“ in der Seitenleiste und die Übersicht `/app-configuration/modules` sind sichtbar, wenn der Nutzer das Leserecht irgendeines Moduls hat (`anyOf`); die Übersicht zeigt nur Kacheln erlaubter Module. Der Versionswähler der Übersicht erscheint nur, wenn der Nutzer mindestens ein Feld von `globalSettings` lesen darf. Detailseiten verlangen Plugin aktiv und Leserecht; Direktaufrufe ohne beides werden abgewiesen. Das Leserecht jedes Moduls steht in `appModules.requiredAnyPermissions`.
5. **Ergebnisstatus.** Zusätzlich zu `saved | review | unsupported | unconfirmed | missing`:
   - `rejected` mit `reason` (`forbiddenField`, `foreignDocument`, `pluginInactive` oder ein modulspezifischer Grund), kein Write;
   - `invalid` mit Feldfehlern je Feld (`errors: { field, code }[]`), kein Write; entsteht, wenn das zusammengeführte Ergebnis nach den Konfliktentscheidungen eine Regel verletzt (z. B. Kombinationsregeln).
   Die Oberfläche zeigt `rejected` als Fehlermeldung ohne Daten und `invalid` als Feldfehler mit Reitermarkierung.
6. **Feldzustände.** Jedes Feld wird als `missing` (Schlüssel fehlt), `null` (Wert ist `null`), `unsupported` (falscher Typ, doppelter Schlüssel, Container kein Objekt) oder `value` projiziert. Ob ein Feld `null` eigenständig zeigt oder wie `missing` behandelt, legt die Modul-Spec fest (aus dem App-Code). Das Leseschema prüft nur den Typ, keine Grenzen und kein Trimmen. Grenzen, Längen und Formate prüft nur das Save-Schema, und nur für geänderte Felder; ein unveränderter Bestandswert außerhalb der Grenzen sperrt das Speichern anderer Felder nicht. Entfernen eines Schlüssels ist eine eigene Änderungsart; die Seite schreibt nie `null`, außer die Modul-Spec verlangt es ausdrücklich.
7. **Wirkung je App-Version.** Endet der Bereich der gewählten Variante unterhalb von `minAppVersion` eines Felds (`to` ≤ `minAppVersion`, Vergleich nach Gem::Version wie in `add-app-version-selection`), zeigt die Seite das Feld schreibgeschützt mit Hinweis „Wirkt erst ab App {{Version}}.“ und ohne Hilfetext zum App-Standard. Der Server lehnt Änderungen daran ab (`rejected`, Grund `belowMinAppVersion`). Liegt kein Feld der Seite im Bereich, zeigt die Seite nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“
8. **Listenfelder.** Gleichheit ist tief und reihenfolgesensitiv (JSON-Vergleich der Projektion); ohne Unterschied wird nicht geschrieben. Einträge tragen in der Projektion ihren Index im geladenen Stand (`origin`); der Server übernimmt Form und unbekannte Schlüssel aus dem Eintrag dieses Index im aktuellen Rohtext, aber nur, wenn die Liste seit dem Laden unverändert ist. Hat sich die Liste geändert (Anzahl, Reihenfolge oder Inhalt), ist das ein Konflikt für die ganze Liste, für den nur „Stand im Mainserver übernehmen“ erlaubt ist; `choices` mit `studio` lehnt der Server ab (`rejected`, Grund `listConflict`). `origin` muss eindeutig sein und auf einen Eintrag mit gleicher Kennung zeigen, sonst `rejected`. Unveränderte Einträge bleiben wertgleich; byte-gleich bleiben nur Schlüssel außerhalb der Liste.
   Ausnahme für Listen mit fester Struktur (z. B. Gutschein-Kacheln): Eine Modul-Spec darf einen Abgleich je Eintrag und Schlüssel festlegen. Struktur = Anzahl, Reihenfolge und eine je Modul festgelegte Kennung je Eintrag. Ist die Struktur gleich, gilt der Abgleich je Schlüssel wie bei einzelnen Feldern (Konflikt nur am selben Schlüssel, beide Entscheidungen erlaubt; `choices` adressiert `field[index].key`). Hat sich die Struktur geändert, gilt die Listenregel oben.
9. **Fehlende Datei.** Fehlt die Datei des Dokumenttyps für die App ganz, zeigt die Seite den Hinweis „Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.“ ohne Felder; die Speicherleiste zeigt „Keine Änderungen“. Das Studio legt keine Datei an. Dasselbe gilt für eine nicht lesbare Datei (Wurzel falsch, doppelter Schlüssel auf der Wurzel) mit Fehlerhinweis statt Info.

## Risiken / Trade-offs

- Erzeugte Schemas statt fester Objekte machen den Vertrag dynamisch; Typsicherheit kommt aus dem Register (`as const`) und Tests gegen jedes Feld.
- Rechte je Feld vervielfachen die Tests; dafür gibt es Testhelfer je Plugin (Rolle nur mit diesem Recht, Rolle mit fremdem Modulrecht, Plugin inaktiv).
- Listen nach Konflikt neu bearbeiten ist für Redakteure lästiger als „Meine Änderung“, verhindert aber falsch zugeordnete Daten.

## Offene Fragen

1. Feldnamen im Register: bleibt das Präfix je Modul (`weatherShowAlerts`) oder wird der Pfad selbst Schlüssel? **Annahme: Präfix bleibt**, weil die Modul-Specs es schon nutzen.
