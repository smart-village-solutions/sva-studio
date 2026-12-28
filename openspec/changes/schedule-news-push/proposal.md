# Geplante Push-Benachrichtigungen für Nachrichten

## Why
Redaktionen sollen eine bereits terminierte Nachricht ohne manuellen Eingriff zum passenden Zeitpunkt ankündigen können.

## What Changes
- Der News-Editor übergibt die Planung an Studio. Der Mainserver bleibt für Veröffentlichung und Versand zuständig.
- Studio nutzt bestehende Jobs mit Mandantenbindung. Vor Ausführung prüft der Worker Berechtigungen, Sichtbarkeit, unveränderte Veröffentlichung und bisherigen Versand. Pro Nachricht darf nur ein Versand ausgelöst werden. Unklare Ausgänge dürfen keinen automatischen Wiederholungsversand auslösen.
- Nachweis durch Formular-, API- und Worker-Tests zu Zeitgrenzen, Abbruch und Wiederholungen.

## Impact
Betroffen sind content-management, Studio-Jobs und die Laufzeitsicht in docs/architecture/06-runtime-view.md. Kein neuer Dienst und keine Schemaänderung.
