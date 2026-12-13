## 1. Refresh und Listen-API

- [x] 1.1 Den manuellen Standard-POST nach lokaler Annahme oder Zuordnung zum laufenden Abgleich beantworten. Rollback und Credential-Recovery verwenden ihre bestehenden Wartepfade.
- [x] 1.2 Im autorisierten GET den laufenden Erstabgleich auch bei explizitem Typfilter liefern. Gespeicherte Teilseiten, Hot-Erfolg, endgültige Leere sowie tatsächliche Fehler ohne lesbaren Stand unterscheidbar machen.
- [x] 1.3 Das Quellenende und jede tatsächliche Kürzung je Inhaltstyp auswerten. Bei unvollständigem Lauf den Abschlussgrund speichern, alte autorisierte Zeilen erhalten und die Gesamtauswahl sperren. Wiederholung, Prozessneustart und Schreibvorgänge überholter Generationen am bestehenden Sync-State absichern.

## 2. Oberfläche

- [x] 2.1 Laufenden Abgleich, gespeicherte erste Seiten und die endgültige Trefferzahl über die bestehende Inhaltsliste anzeigen. Fehler und Fortschritt je Typ zuordnen. Bei laufendem Abgleich bleiben verfügbare Zeilen, Filter, Seite und Fokus bedienbar.
- [x] 2.2 Die Beobachtung im sichtbaren Tab mit begrenzter Frequenz ausführen, bei Fokus, erneuter Sichtbarkeit oder nach dem Frischeintervall erneut abfragen und bei Kontextwechsel ausstehende Ergebnisse verwerfen. Ein beendeter unvollständiger Lauf darf keine sofortige Wiederholungsschleife auslösen. Status- und Fehlertexte in Deutsch und Englisch über die bestehende zugängliche Statusfläche ausgeben.

## 3. Abnahme und Dokumentation

- [ ] 3.1 Über die normalen HTTP- und UI-Einstiege die erste Seite fünf simulierte Minuten blockieren. Im Standardmodus Annahme und gefilterten Listenabruf vor Freigabe prüfen, danach die ersten Seiten aller angefragten Typen speichern und eine spätere Seite gesperrt halten. Hot-Erfolg und Gesamtabschluss getrennt nachweisen. Beim Rollback muss der POST bis zum Laufende offen bleiben.
  - Der lokale [HTTP-Regressionstest](../../../apps/sva-studio-react/src/lib/iam-content-list-projection-reconciliation-paging.server.test.ts) deckt den Standardadapter mit Nachrichten und Orten ab. Er prüft die Annahme vor der ersten Seite, den zweiten Start nach fünf simulierten Minuten, den Teilstand während der zweiten Seite und die endgültige Trefferzahl. Die durchgängige Browserprüfung dieses Zeitablaufs bleibt offen.
- [ ] 3.2 Doppelten Klick, parallelen Listenabruf, gescheiterte Registrierung, Abbruch nach Annahme vor der ersten Seite, Kontextwechsel und verspätete Antwort prüfen. Echten Berechtigungs- oder Quellfehler, bestätigten Leerbestand sowie einen späteren Fehler bei bereits lesbaren Zeilen abdecken. Bei der Credential-Recovery den vorhandenen separaten Ergebnis- und Wiederholungsvertrag prüfen.
- [ ] 3.3 Genau 5.000 und 5.001 gültige Umfragen in je einer Antwort sowie eine paginierte Quelle mit weiterer Seite nach Eintrag 5.000 prüfen. Eine vollständig verworfene Zwischenseite mit Folgeseite und eine letzte Seite mit gültigen und ungültigen Zeilen ergänzen. Status, Zahlen, Erhalt bereits gespeicherter IDs und die serverseitige Gesamtauswahl am tatsächlichen Abschluss prüfen.
- [x] 3.4 [HTTP-Vertrag für die Inhaltsliste](../../../docs/api/iam-v1.yaml#L1667), [arc42-Laufzeitsicht](../../../docs/architecture/06-runtime-view.md#mainserver-projektionsrefresh) und [Runbook](../../../docs/development/runbook-sva-mainserver.md#inhaltsprojektion-betreiben) auf den implementierten Stand bringen.
- [ ] 3.5 Auf Staging einen mehrminütigen Lauf im Browser beobachten. Zeit bis zur Annahme, bis zur ersten sichtbaren Seite und bis zum vollständigen Abschluss getrennt erfassen. Den Abschlussgrund je Inhaltstyp mit der sichtbaren Rückmeldung vergleichen.
