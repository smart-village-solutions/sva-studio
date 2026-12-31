# Ablauf und Fehlergrenzen

## Annahme und Wiederanlauf

Der manuelle POST prüft Sitzung, Instanz, Konto und die angefragten Inhaltstypen vor der Annahme. Der Koordinator bestätigt neu gestartete Arbeit, sobald der Start mit der führenden Lauf-ID im bestehenden Sync-State feststeht. Überlappende Aufrufe verwenden für bereits laufende Typen dieselbe Arbeit. Die Mainserver-Abfrage läuft außerhalb der Datenbanksperre. Scheitert die lokale Registrierung, erhält der Aufrufer einen Fehler. [Refresh-Aufruf](../../../apps/sva-studio-react/src/lib/iam-content-list-projection.server.ts#L59) · [Koordinator](../../../apps/sva-studio-react/src/lib/iam-content-list-projection-sync.server.ts#L282) · [ADR-065](../../../docs/adr/ADR-065-mainserver-projektionsabgleich-ueber-scope-grenzen.md)

Nach einem Prozessabbruch zwischen Annahme und erster gespeicherter Seite bleibt der letzte autorisierte Stand lesbar. Ein neuer Aufruf muss den unterbrochenen Lauf erkennen und eine sichere Wiederholung im selben Kontext erlauben. Eine lange Antwortzeit des Mainservers allein belegt keinen Abbruch. Bei einer Übernahme gelten die bestehenden Generationsprüfungen auch für verspätete Seiten des vorherigen Laufs.

## Fortschritt aus der Listenabfrage

Für den bestätigten Konto- und Organisationskontext liefert der GET Daten und Fortschritt der angefragten Typen zusammen. Der Browser ordnet die Rückmeldung zum manuellen Refresh dem zugehörigen Lauf zu. Ein früherer Erfolgszeitpunkt eines Typs ist kein Beleg dafür, dass dessen erste Seite im neuen Lauf bereits gespeichert wurde. Bei gemischten Ergebnissen bleiben Fehler, Datenstand und laufende Aktualisierungen dem jeweiligen Typ zugeordnet. Ein Kontextwechsel verwirft ausstehende Rückmeldungen. [Listenabruf](../../../apps/sva-studio-react/src/lib/iam-content-list-projection-list.server.ts#L132) · [Laufstatus je Typ](../../../apps/sva-studio-react/src/lib/iam-content-list-projection-model.server.ts#L70)

Ein erfolgreicher Erstabgleich ohne Treffer ist erst nach bestätigtem Quellenende leer. Ein technischer Fehler bei Berechtigungsprüfung oder Quellenabruf bleibt als Fehler erkennbar. Zugangsdaten dürfen ausschließlich über den dafür autorisierten POST-Pfad wiederhergestellt werden. Login, Scheduler und Listenpolling dürfen keine Rücksicherung auslösen.

## Vollständigkeit und Schutzgrenze

Für jeden Typ prüft der Worker vor dem Abschluss drei Bedingungen. Das Quellenende ist belegt, sämtliche relevanten Quelldatensätze konnten verarbeitet werden und die lokale Obergrenze hat keine Zeile abgeschnitten. Bei paginierten Quellen zählt die Pagination der Rohantwort, bei unpaginierten Quellen wie Umfragen die Datenmenge vor der lokalen Kürzung. Erst unter der weiterhin führenden Lauf-ID darf der Abschluss fehlende IDs bereinigen und den Bestand als vollständig markieren. [Adapter](../../../apps/sva-studio-react/src/lib/iam-content-list-projection-source-loaders.server.ts#L67) · [Worker](../../../apps/sva-studio-react/src/lib/iam-content-list-projection-sync-worker.server.ts#L162) · [Abschluss](../../../apps/sva-studio-react/src/lib/iam-content-list-projection-repository.server.ts#L323)

Endet ein Lauf mit unvollständigem Bestand, hält der Sync-State den Abschlussgrund fest und beendet die Laufanzeige. Die verfügbaren Zeilen und der Zeitpunkt des letzten vollständigen Erfolgs bleiben erhalten. Ein manueller Neustart und eine spätere reguläre Aktualisierung bleiben möglich. Die Vollständigkeit des Bestands und die bestehende Grenze für „Alle Treffer auswählen“ werden getrennt ermittelt. [Vertrag zur Gesamtauswahl](../../../docs/reference/content-ownership-transfer.md#L41)
