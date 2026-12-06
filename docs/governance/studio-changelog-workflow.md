# Studio-Changelog-Workflow

## Ziel

Studio-Changelog-Einträge sind optional. Sie können für Änderungen mit
Nutzerwirkung erstellt werden, die in GitHub-Release-Notes erscheinen sollen.
Rein interne Refactorings und routinemäßige Updates benötigen keinen Eintrag.

## Format für vorhandene Einträge

Die Datei liegt immer unter:

`docs/changelog/entries/pr-<nummer>.json`

Beispiel:

```json
{
  "prNumber": 412,
  "body": "Allgemeine Verbesserungen\n\n- Stabilere Speicherung\n- Bereinigte Detailansicht"
}
```

Verbindliche Regeln:

- ältere Changelog-Dateien dürfen im selben PR ergänzt, überarbeitet oder bei fehlendem Nutzerbezug entfernt werden
- `prNumber` muss zur PR-Nummer passen
- `body` darf nicht leer sein
- `body` ist ein Nutzertext, kein interner Technikvermerk
- Markdown ist erlaubt
- rohes HTML ist nicht erlaubt

## Plugin-Versionen

Auslieferungsrelevante Änderungen eines internen Plugins stehen zusammen mit
dem Versionssprung im selben Studio-PR. Die Version in `package.json` und in
`plugin.manifest.json` muss übereinstimmen. Änderungen an Tests oder der
Studio-Host-App können Prüfungen auslösen, ohne eine Plugin-Version zu ändern.

Ergänze im bestehenden PR-Eintrag die betroffenen Plugins und ihre konkreten
Änderungen. `body` auf der obersten Ebene bleibt der Text für das Studio-Release.

```json
{
  "prNumber": 412,
  "body": "Die FAQ-Verwaltung speichert Änderungen zuverlässiger.",
  "plugins": {
    "faq": {
      "version": "0.0.2",
      "body": "Das Bearbeiten vorhandener Fragen speichert die Antwort zuverlässig."
    }
  }
}
```

Der veröffentlichte stabile Studio-Release-Tag löst im bestehenden
Studio-Changelog-Workflow die Veröffentlichung neuer Plugin-Versionen aus.
Der Workflow verwendet den ausgelieferten Studio-Commit, den vorherigen
stabilen Studio-Tag und den Plugin-Changelog. Beispielsweise verweist
`plugin-faq-v0.0.2` auf den Commit der Erstauslieferung. Weitere Studio-Releases
mit derselben Plugin-Version behalten deren Historie. Unterschiedliche
auslieferungsrelevante Inhalte mit demselben Plugin-Tag stoppen die Prüfung.
Bei einem fehlgeschlagenen Veröffentlichungsschritt kann der Workflow für
denselben Studio-Release erneut ausgeführt werden.

## Schreibregeln

Der Text soll für Studio-Nutzer verständlich sein.

Geeignet:

- `Allgemeine Verbesserungen`
- `Die Suche in der Inhaltsübersicht reagiert zuverlässiger auf Filterwechsel.`
- `Die Rollenansicht zeigt fehlende Berechtigungen jetzt klarer an.`

Nicht geeignet:

- `Refactor organization mutation handler`
- `Fix 403 in iam-api`
- `Cleanup after scope semantics changes`

Wenn eine Änderung keinen klaren Fachhinweis verdient, wird kein künstlicher
Minimaltext angelegt.

## CI-Vertrag

Ein dediziertes GitHub-Action-Gate prüft:

- im PR: alle noch vorhandenen geänderten Einträge und der Abgleich zwischen neuen Plugin-Versionen und zugeordneten Changelogs
- der aktuelle Eintrag muss zur PR-Nummer passen; zusätzliche Änderungen an
  älteren Einträgen sind erlaubt
- auf `main`: den gesamten Eintragskatalog

Lokal kann der Repository-Katalog mit folgendem Befehl geprüft werden:

```bash
pnpm check:studio-changelog
```

## Release Notes

Beim Studio-Build werden die neuen Eintragsdateien zwischen dem letzten stabilen
`studio-v*`-Production-Tag und dem gebauten Commit ausgewählt. Einträge, die
bereits im Production-Tag enthalten waren, erscheinen auch nach Übernahme eines
Hotfixes nach `main` nicht erneut. Solange kein verifizierter Basistag existiert,
bleibt die Auswahl leer; es werden keine historischen Einträge als neues Release
ausgegeben. Die Build-Prüfung schreibt eine auf 20 Einträge begrenzte Auswahl
unter `apps/sva-studio-react/.generated/studio-changelog.json` und bindet sie
an den Quellcommit. Das Studio-Dashboard zeigt diese Auswahl nicht an. Für den Plugin-Dialog werden nur Plugin-Tags mit vorbereiteten Changelogs in den Server-Build übernommen. Ein Klick in der Modulübersicht liest die veröffentlichten Notes anhand der in diesem Studio ausgelieferten Version.

Maßgeblich sind der ausgecheckte Build-Commit und der letzte stabile
Production-Tag. Der reguläre Release-Kandidat muss nach dem letzten
Production-Tag gebaut werden. Release Notes lassen sich aus der vollständigen
Auswahl erzeugen, etwa mit
`pnpm exec tsx scripts/ci/generate-studio-changelog-artifact.ts --format notes --base-ref studio-v0.10.4 --head-ref <commit-sha> --output <datei>`.
Die Ausgabe wird vor einer GitHub-Veröffentlichung gegen den Live-Digest und
die tatsächliche Release-Grenze redaktionell geprüft.
