# Entwurf

## Redaktion

Der Onepager zeigt Schlüssel, Rich Text und optionale Mindest-App-Version. Der Detailtab **Inhalt** zeigt zuerst die Variantenauswahl und die Aktion zum Kopieren der ausgewählten gespeicherten Variante in den Onepager, darunter Editor und Veröffentlichung. Visuell bearbeitbare Inhalte bleiben nach bestätigter Veröffentlichung im visuellen Editor bearbeitbar. Mit Bearbeitungsrecht ist der HTML-Quelltext direkt editierbar. Kann der visuelle Editor das HTML nicht unverändert darstellen, öffnet Studio die HTML-Ansicht und erklärt den Grund. Bei einem Konflikt zeigt Studio zusätzlich den veröffentlichten Quelltext zum Vergleich. Standard ist die höchste numerische Version, ersatzweise die unversionierte Variante. Ein direkter Variantenlink öffnet seine konkrete ID. Vor einem Wechsel mit offenen Änderungen bietet der Editor Veröffentlichen, Verwerfen oder Bleiben an.

**Verwaltung** zeigt den Inhaber der ganzen Seite, die Übertragungsaktion und die löschbaren Varianten. Der Löschdialog erklärt den App-Fallback. Nach Löschung der ausgewählten Variante wird die höchste verbleibende angeboten. Bei leerem Bestand führt Studio zur Tabelle. **Historie** zeigt beobachtete Studio-Mutationen und Inhaberwechsel. Eine Mindest-App-Version ist keine Historienrevision.

## Zuständigkeit und Konkurrenz

Die HTML-Variante ist im Mainserver durch die ID im gebundenen Schnittstellen- und Kommunenkontext bestimmt. Der Browser liefert weder Credentials noch einen Eigentümerbeweis. Studio identifiziert die Seite anhand der gespeicherten Schnittstellen-ID und des Seitenschlüssels. Die Zuordnung prüft weiterhin die konkreten Varianten-IDs. Änderungen an den Endpunkt-URLs ändern die Seitenkennung nicht. Eine lokale IAM-Referenz und der bestehende Authorize-Pfad sind bevorzugt. Der bisherige DataProvider-Vertrag bleibt für die anderen Inhaltstypen führend. Studio darf bei Altbestand ohne Bindung unter eingeschränkten Scopes keine Inhaberschaft erraten.

Der Host autorisiert jede Mutation neu und hält für Studio-Schreibaktionen derselben Seite den vorhandenen Mutationslock über Eigentumsprüfung, Pre-Read, Provider-Write und unabhängige Ergebnisprüfung. Die Übertragung prüft den gültigen Quell-Scope und das Ziel in derselben Instanz und ändert die Studio-Zuordnung für die gesamte Seite transaktional. Eine neu erstellte Variante übernimmt die geprüfte Seitenzuordnung und erfordert für einen bestehenden Schlüssel zusätzlich Update-Recht. Gewöhnliche Updates ändern die Eigentumszuordnung nicht.

Die bestehende API bietet im Zielumfang keine atomare Revisionsprüfung. Ein frischer Vergleich entdeckt bereits sichtbare Fremdänderungen. Das Restfenster nach dem Vergleich ist als Produktentscheidung akzeptiert. HTTP-Abbruch und fehlende Mutation-ID sind unklare Ausgänge. Studio wiederholt den Write nicht automatisch und behandelt den absichtlichen Ergebnisabgleich als Lesen. Nur bestätigte Provider-Ergebnisse bekommen eine Erfolgshistorie. Eine ungeklärte Anlage erzeugt keine Rechte. Für Löschung und Namensnormalisierung muss die ausgewählte ID unmittelbar vor dem Write im HTML-Bestand verifiziert werden.

Nach bestätigtem Mainserver-Ergebnis aktualisiert Studio die Inhaberschaft und Historie. Wenn die lokale Speicherung fehlschlägt, meldet Studio den bestätigten Mainserver-Stand und die fehlgeschlagene Aktualisierung in Studio. In der Historie können dadurch Lücken entstehen. Berechtigte Personen können eine neu angelegte, noch unzugeordnete Seite über die vorhandene Inhaberübertragung zuordnen.

Die erste Zuordnung einer Altseite prüft das Übertragungsziel und speichert Referenz, Eigentümer, Varianten, Historie und Audit gemeinsam. Scheitert das Audit, wird die Zuordnung zurückgerollt.

## Nachweise

Der erste Lieferabschnitt prüft den Legacy-GraphQL-Adapter isoliert, einschließlich typisierter Minimalabfrage, HTML-only-Grenze, exakter Identität, Konflikt und Readback. Der zweite integriert Plugin, Host-IAM, Historie und die drei Tabs. Die Freigabe setzt den Nachweis der Scope-Matrix für Update, Delete, Variantenanlage und Transfer, Rechteverlust nach Transfer, Mandantentrennung und der tatsächlichen App-Versionsauswahl in einer Testkommune voraus.
