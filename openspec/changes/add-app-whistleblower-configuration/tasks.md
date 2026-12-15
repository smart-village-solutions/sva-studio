[Tracking in GitHub Issue #2198](https://github.com/smart-village-solutions/sva-studio/issues/2198)

Voraussetzung: `add-app-configuration-module-contract`, `add-app-version-selection` und `add-app-events-configuration` für `htmlTextField`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration`, `add-app-version-selection` und die Feldart aus `add-app-events-configuration` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-whistleblow`) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister (`packages/sva-mainserver`)

- [ ] 1.1 Registereintrag `editInfo` als `htmlTextField` nach `add-app-events-configuration` mit `minAppVersion` 4.1.0. `endpoint` als abgeleiteten Lesewert projizieren.
- [ ] 1.2 Tests:
  - fehlende Werte werden nicht geschrieben; `null` wird wie fehlend gezeigt
  - Leeren und „Festlegung entfernen“ entfernen den Schlüssel
  - `editInfo` nach `add-app-events-configuration` Entscheidung 5: „Nur Absätze“-Erkennung → `html: false`, sonst `true`; Escaping von `& < > " '`; je Zeile ein `<p>`; HTML-Bestand ohne `replaceHtml` → `invalid` (`htmlReplaceRequired`), mit `replaceHtml` → geschrieben; dasselbe beim Entfernen
  - `whistleblow.globaleaks.form` und andere Schlüssel bleiben erhalten
  - Studio-Requests zum Setzen oder Entfernen von `endpoint` werden abgelehnt. Die Seite verweist zur bestehenden Mainserver-Pflege. Zieladresse und Formularzuordnung bleiben bei Änderungen des Hinweises erhalten.
  - Variante endet bei oder unter 4.1.0 → `rejected` (`belowMinAppVersion`); teilweise wirksame Variante → gespeichert
  - Rechte: Rolle ohne Plugin-Recht oder mit Recht eines anderen Moduls → `rejected` (`forbiddenField`); Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/whistleblower` mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Kachel „Hinweisgebersystem“ in der Modul-Übersicht; Breadcrumbs „Anwendungen / App / Module“ › „Hinweisgebersystem“.
- [ ] 2.3 Tests für Route, Kachel und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Hinweisgebersystem“ mit schreibgeschützter Adresse und Hinweis zur Mainserver-Pflege. Komponenten aus `@sva/studio-ui-react` verwenden.
- [ ] 3.2 Texte in DE und EN.
- [ ] 3.3 `editInfo`: Text mit Zeilen; HTML-Bestand schreibgeschützt mit „Ersetzen“; Bestätigung, bevor ein HTML-Bestand durch Leeren oder „Festlegung entfernen“ entfernt wird (`add-app-events-configuration` Entscheidung 5).
- [ ] 3.4 Komponententests für beide Felder, Hilfetexte ohne Angabe, Schreibschutz ohne Schreibrecht, HTML-Bestand und Hinweis „Wirkt erst ab App 4.1.0.“ in schreibgeschützter und teilweise wirksamer Variante.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: `endpoint` als administrativ im Mainserver gepflegt und in Studio schreibgeschützt dokumentieren. Freigabe der vollständigen HTTPS-Basisadresse und Prüfung der Formularzuordnung beim Zielwechsel beschreiben. `editInfo` ist bearbeitbar, `form.*` bleibt erhalten.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Hinweisgebersystem.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Hinweisgebersystem.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-whistleblower-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback der Datei und Wirkung in einer Test-App mit GlobaLeaks-Instanz.
