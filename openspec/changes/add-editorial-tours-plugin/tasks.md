[Tracking in GitHub Issue #1428](https://github.com/smart-village-solutions/sva-studio/issues/1428)

## 1. Bestandszugriff im eigenen Modul

- [x] `@sva/plugin-tours` über die kanonische Registry mit `tours.read`, tenantgeschützter Liste `/plugins/tours` und Detail `/plugins/tours/$id` registrieren. Kontext-Hilfe und Dokumentationskatalog für beide Routen anbinden.
- [x] Separate typisierte `tours`- und `tour`-Abfragen im Mainserver-Pfad anbinden. Gemeinsamen Scope vor Pagination und stabile Sortierung nachweisen. Persönliche und organisatorische Kontexte, deaktiviertes Modul, fehlende Rechte, fremde IDs und abweichende globale Listentreffer abdecken.
- [x] Liste und Detail mit gemeinsamer Studio-UI, DE/EN, geordneten Koordinaten und Stationen sowie Leer- und Fehlerzuständen umsetzen. Datenanbieter nur bei berechtigter Sicht anzeigen. Browser-Abnahme über Liste, zweite Seite und Detail durchführen.

## 2. Touren als Entwürfe anlegen

- [x] Mit den Studio-Entwurfsdokumenten gegen Rails/MySQL belegen, dass beide Entwurfspfade mit genau einer Schreibmutation atomar unveröffentlicht persistieren. Tourenentwürfe entstehen stets neu. Ortsentwürfe mit passender externer ID dürfen nur nach zusätzlicher Autorisierung bestehende Orte ändern. Schreibprincipals und Folgefehler abdecken.
- [x] Standard-Content-Pfad mit `tours.tour` und bestätigtem `tours.create` anbinden. Die bisherigen Ansichten durch Weiterleitungen auf die entsprechenden `/admin/tours`-Routen ersetzen. Den Entwurf über den bestehenden Principal-, DataProvider-, Validierungs- und Idempotenzpfad anlegen und frisch lesen.
- [x] POI-nahe Formularbausteine für `Basis`, `Route und Ort`, `Stationen`, `Medien` und `Historie` verwenden. Koordinaten strukturiert pflegen und Stationen per Tastatur sortieren. Historie, Projektion und Reconciliation für Create einbinden.
- [x] Ab dem ersten Projektionseinsatz zentrale Leseflächen an `tours.read` binden und `active=false, visible=true` in der Vollprojektion als veröffentlicht ausweisen. Berechtigte können Entwürfe anlegen und Bestandsdetails öffnen. Unbestätigte Aktionen sind auch bei direkt aufgerufenen Endpunkten unverfügbar.
- [x] Ortsentwürfe mit `visible: false` in derselben Create-Mutation schreiben, per Detailabfrage bestätigen und Teilerfolge zur Abstimmung melden.
- [x] Mainserver-Staging `c47b1490` und SaaS `51cd230e` mit dem Patch aus !1110 anhand des laufenden App-Stands und des ausgelieferten GraphQL-Schemas verifizieren.
- [x] Auf Studio-Staging gegen den neuen Mainserver je genau eine GraphQL-Schreibmutation für einen neuen Touren- und Ortsentwurf belegen. Der [Promote für `8f1ce800`](https://github.com/smart-village-solutions/sva-studio/actions/runs/45858421311) lieferte die getestete Version. Die Mainserver-Logs bestätigen eine Mutation je Neuanlage und zwei anschließende Leseaufrufe. Die Staging-Detailansichten zeigten beide Entwürfe unveröffentlicht.

## 3. Bestandsbearbeitung und vollständige Fachliste

- [x] Den Mainserver-Vertrag für den freigegebenen Patch auf Name, Länge, Beschreibung, Route und Stationen lokal gegen Rails/MySQL bestätigen. Fehlende und fremde IDs erzeugen keine Tour. Die Tests decken Stopp-Identität, Reihenfolge, leere Geometrie, verdeckte Werte und veraltete Revisionen ab. Weitere Felder benötigen einen eigenen Erhaltungsnachweis.
- [x] `tours.update` über den bestehenden Host-Pfad integrieren. Persistierte Stationen erst nach Bestätigung entfernen. Der Redaktion bleibt der gespeicherte Stand nach dem Update verfügbar.
- [x] Veröffentlichung und Zurückziehen über `changeVisibility` und `tours.delete` über `destroyRecord` für `Tour` anbinden. Vorher im berechtigten Mainserver-Kontext lesen. Sichtbarkeitswechsel und Löschung anhand ihres jeweiligen Endzustands prüfen.
- [x] Vor dem bisherigen Löschaufruf den Tourenbestand des aktiven Datenanbieters auf Mehrfachzuordnungen prüfen. Erkannte Fälle sperren und lesbare betroffene Touren verlinken. Fassade und Browsertest decken die Sperre und das Löschen von Touren mit eigenen Stationen ab.
- [ ] Veröffentlichung, Zurückziehen und Löschung auf Studio-Staging mit dem Mainserver abnehmen.
- [x] GPX/KML im Routenfeld von Anlage und Editor einlesen, Vorschau und explizite Übernahme prüfen und die Route über den bestehenden Speicherpfad bestätigen.
- [ ] Inhabertransfer nach Vertragsnachweis integrieren.
- [x] Nach Einzeländerungen prüfen, dass die gezielte Projektion `active=false, visible=true` als veröffentlicht ausweist. PATCH aktualisiert die Projektion für die betroffene Tour mit demselben Principal.
- [ ] Namenssuche und Filter für Kategorie, Aktivität und Veröffentlichung vor der Pagination auf den vollständigen autorisierten Umfang anwenden. Streckenkarte mit dauerhaft verfügbarer strukturierter Alternative ergänzen.
- [x] Mapping, Validierung, Bestandsfelder, Kontextgrenzen und Fehler lokal absichern. Der Studio-Browsertest prüft Anlegen, Stationsreihenfolge, Routenänderung, Speichern und erneutes Laden mit gemockter Host-Fassade. Der separate Rails/MySQL-Vertragstest führt die beiden Studio-GraphQL-Dokumente aus.
- [ ] Bestandsbearbeitung nach Mainserver-Migration und Capability-Freigabe auf Studio-Staging abnehmen.
- [ ] Den App-Konfigurationsabgleich aus #1428 mit dem derzeit belegten Ergebnis dokumentieren, dass keine exklusiven Touren-Einstellungen vorliegen.

## 4. Bestandsfelder redaktionell pflegen

- [x] `editableTour`, `editorialSnapshot` und revisionsgeprüftes `createTour` für Kategorien, Adressen, Kontakt, Betreiber und das primäre Tourbild erweitern. Mit Rails/MySQL nachweisen, dass inaktive Kategorien, zusätzliche Adressen, unbeteiligte Unterfelder, Audio, weitere Medien und Stationsdaten bei Einzeländerungen erhalten bleiben.
- [x] Die vorhandenen Formularbausteine im Studio-Bestandseditor wiederverwenden. Nur geänderte Felder über den Host-Pfad senden. Beim Speichern und Neuladen geänderte Werte und den Erhalt der übrigen Daten prüfen.
- [ ] Mobile Beschreibung, Links, Tags, Barrierefreiheit und weitere Stationsfelder aus der Feldmatrix im selben Vertrag ergänzen. Editierbare Rohwerte von der öffentlichen POI-Überlagerung trennen.
- [ ] POI-Auswahl für berechtigte Ziele und eigenes Stationsbild anbinden. Setzen, Wechseln und Lösen sowie Fehler für unzulässige Ziele mit stabilen Stations-IDs und erhaltenen Rohwerten nachweisen. Beim Stationsbild die Änderung und das Entfernen bei unverändertem Audio und weiteren Medien nachweisen.
- [ ] Erweiterungen zuerst im Mainserver und anschließend im Studio auf Staging prüfen. Den alten Editor gegen das erweiterte Schema und den neuen Editor gegen den gespeicherten Bestandszustand testen.
