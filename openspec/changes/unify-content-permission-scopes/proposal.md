# Einheitliche Geltungsbereiche für Inhaltsrechte

## Why

[Issue #2620](https://github.com/smart-village-solutions/sva-studio/issues/2620) betrifft zwei zusammenhängende Fehler. Die Rollenverwaltung leitet die verfügbaren Geltungsbereiche teilweise aus der Standardredaktion ab. Dadurch fehlen Optionen etwa für Touren und statische Seiten. Beim Speichern kann die fehlende Klassifikation von `content.transferOwnership` eine Einschränkung unbemerkt auf `all` erweitern.

## What Changes

- Der registrierte Inhaltstyp bestimmt, welche Aktionen verfügbar sind. Studio leitet deren Geltungsbereiche zentral ab. Plugins ohne Inhalte bleiben unberührt.
- Die Rollenverwaltung wählt bei neuen Zuweisungen mit Scope `all` vor. Gespeicherte Einschränkungen bleiben erhalten. Unzulässige Kombinationen weist der Server zurück.
- Update und Delete erfordern jeweils zusätzlich Read für denselben Datensatz. Zielsuche und Inhaberübertragung erfordern am selben Quellinhalt Read, Update und das einmal pro Rolle konfigurierte Recht `content.transferOwnership`.
- **BREAKING** für Rollen mit weiterem Transfer- als Bearbeitungsrecht. Künftig dürfen sie nur noch bearbeitbare Inhalte übertragen. Studio ergänzt kein Update-Recht.
- **BREAKING** für ältere Clients, die Einschränkungen bisher durch eine reine ID-Liste zurücksetzen konnten. Künftig erfordert eine solche Erweiterung eine ausdrückliche Scope-Angabe. Die ID-Liste bleibt für neue und unveränderte Zuweisungen verwendbar.

## Impact

Betroffen sind die Spezifikationen [plugin-platform](specs/plugin-platform/spec.md) und [iam-access-control](specs/iam-access-control/spec.md), Plugin-SDK, Modulverträge, IAM-Verwaltung, Rollenansicht und die serverseitigen Zugriffsprüfungen für lokale und Mainserver-Inhalte. [Entwurf und Nachweise](design.md) sowie [Umsetzungsplan](tasks.md) beschreiben die Übergänge.

Keine neuen Rollen, Berechtigungen, CRUD-Aktionen, Transferziele oder Sammelfunktionen. Veröffentlichung, Export und die Vergabe von Standardrollen bleiben unverändert. Abweichungen vom Inhaber- oder Scope-Modell erfordern bei konkretem Bedarf eine eigene begründete und getestete Vertragsänderung. Eine Ausnahmekonfiguration ist nicht vorgesehen.
