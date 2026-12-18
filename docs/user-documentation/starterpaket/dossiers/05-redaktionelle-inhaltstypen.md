# Dossier 5: Redaktionelle Inhaltstypen

## Gemeinsamer Kontext

Die hier erfassten Editorseiten verwenden Mainserver-gestützte Fachmodelle. Soweit angeboten,
bestimmt „Erstellen als“ beziehungsweise „Handeln als“, ob persönliche oder organisatorische
Credentials verwendet werden. Anlegeseiten besitzen noch keine Historie; Detailseiten können
zusätzlich Löschen, Historie und den ursprünglichen DataProvider zeigen. Medien werden teilweise in
mehreren Schritten gespeichert, sodass Inhalt und Medienreferenzen unterschiedliche Ergebnisse
haben können.

Beim Anlegen stehen die vorhandenen Eingaben auf einer durchgehenden Seite ohne Editor-Tabs.
Beginnen Sie mit Titel beziehungsweise Frage und Hauptinhalt; ergänzende Angaben sind als optional
erkennbar. Aufklappbare Bereiche zeigen bereits vorhandene Angaben und behalten diese beim
Schließen. Am Abschluss wird die Wirkung der gewählten Einstellungen erklärt; bei Nachrichten
ist auch am oberen Aktionsbutton erkennbar, ob ein Entwurf angelegt, eine Veröffentlichung geplant
oder sofort veröffentlicht wird und ob Push vorgesehen ist. Gespeicherte Inhalte verwenden
weiterhin die bisherigen Bearbeitungs-Tabs.

Bei Veranstaltungen und Orten werden externe Kennungen ausschließlich in der Bearbeitungsansicht
unter den administrativen Angaben („Externe Zuordnung“) gepflegt; die Neuanlage zeigt sie nicht.
Nach erfolgreichem Speichern bestätigt die Nachricht „Als Entwurf gespeichert“, „Veröffentlicht“
oder „Veröffentlichung geplant“. Veranstaltungen und Orte bestätigen „Sichtbar gespeichert“
beziehungsweise „Verborgen gespeichert“. Fehler oder Teilerfolge bei Medienreferenzen werden
weiterhin gesondert angezeigt.

Ein Entwurf kann nur bei Inhaltstypen mit bereits vorhandenem Entwurfsmodus gespeichert und später
über die Inhaltsliste weiterbearbeitet werden. Ohne erfolgreiches Speichern gibt es keine
Autosave- oder Wiederherstellungsgarantie beim Verlassen beziehungsweise Neuladen. Beim Anlegen
warnt das Studio vor dem Verlassen mit ungespeicherten Änderungen: „Weiterbearbeiten“ erhält
die Eingaben, „Verwerfen und verlassen“ verlässt das Formular. Beim Neuladen oder Schließen
verwendet der Browser seine eigene Warnung. Änderungen während des Speicherns bleiben als
ungespeichert geschützt. Wurde der Inhalt bereits angelegt, führt „Gespeicherten Inhalt öffnen“
zur angelegten Fassung; eine zweite Anlage wird verhindert. Fehler lassen
sich im Formular korrigieren; betroffene geschlossene Bereiche werden dafür geöffnet.

## `tours.content.list` und `tours.content.detail` – Touren ansehen

- **Routen:** `/admin/tours` und `/admin/tours/$id`. Frühere Links aus `/plugins/tours` führen zu den neuen Ansichten.
- **Zugriff:** Öffnen Sie **Touren** im Bereich **Datenverwaltung**. Sie brauchen ein aktives Tourenmodul und das Recht **Touren lesen**. Die Liste zeigt Touren des Datenanbieters im aktiven persönlichen oder Organisationskontext.
- **Ablauf:** Blättern Sie bei Bedarf mit **Weiter** und öffnen Sie eine Tour über ihren Namen. In der Detailansicht stehen die Routenpunkte und Stationen in ihrer gespeicherten Reihenfolge. **Zurück zur Liste** führt auf dieselbe Seite zurück.
- **Status:** Die fachliche Aktivität und die Veröffentlichung stehen in eigenen Feldern. Eine Tour kann inaktiv und weiterhin veröffentlicht sein.

## `tours.content.create` – Tourenentwurf anlegen

- **Route:** `/admin/tours/new`. Sie brauchen das Recht **Touren anlegen** und einen bereiten Mainserver-Kontext unter **Anlegen als**.
- **Ablauf:** Geben Sie Name und Länge in Kilometern ein. Wählen Sie bei Bedarf eine Kategorie über das Suchfeld. Ergänzen Sie Beschreibung, Ort, Kontaktdaten, Betreiber, Routenpunkte, Stationen und ein Tourbild. Die Stationsliste lässt sich auch per Tastatur sortieren. Den verknüpften Ort und das eigene Stationsbild können Sie bereits beim Anlegen einer Station setzen.
- **Speichern:** **Als Entwurf speichern** legt die Tour unveröffentlicht an und öffnet die gespeicherte Tour. Studio zeigt den Vorgang in der Historie an.

## `tours.content.detail` – Bestehende Tour bearbeiten

- Wählen Sie die Tour in der Liste aus. Mit dem Recht **Touren bearbeiten** und einem passenden Autorenkontext öffnet Studio direkt den Editor mit den Reitern **Basis**, **Route und Ort**, **Stationen**, **Medien** und **Historie**. Ohne Bearbeitungszugriff öffnet Studio die Leseansicht. Unter **Handeln als** oberhalb der Reiter können Sie zwischen der aktiven Organisation und Ihrem persönlichen Kontext wählen, sofern die Organisation beide Kontexte zulässt. Studio verwendet die Auswahl zum Laden, Speichern, Veröffentlichen, Zurückziehen und Löschen. Speichern Sie offene Änderungen vor dem Wechsel.
- Ändern Sie Name, Länge, Beschreibung oder Routenpunkte. Leeren Sie das Feld **Routenpunkte**, um die bisherige Route zu entfernen.
- Beim Anlegen und unter **Route und Ort** im Editor können Sie einen Verlauf aus einer GPX- oder KML-Datei laden. Prüfen Sie die Punkte, wählen Sie **Verlauf übernehmen** und speichern Sie die Tour. Unterstützt wird ein zusammenhängender Verlauf mit 2 bis 10.000 Punkten und bis zu 5 MiB Dateigröße. KML-Dateien müssen den Verlauf als Linie (`LineString`) enthalten. Länge und Stationen werden durch den Import nicht geändert.
- Ergänzen und bearbeiten Sie Stationen oder verschieben Sie sie mit **Nach oben** und **Nach unten**. Bestätigen Sie das Entfernen einer vorhandenen Station. Die Änderung wird erst beim Speichern übernommen.
- Suchen Sie unter **Verknüpfter Ort** nach einem Ort oder lösen Sie die Verbindung mit **Ortsverknüpfung entfernen**. Unter **Eigenes Stationsbild** können Sie eine HTTPS-Adresse eintragen, nach einem öffentlichen Bild aus der Mediathek suchen oder das aktuelle Bild entfernen. Bei verknüpften Stationen kann die App weiterhin Bilder des Orts anzeigen.
- **Änderungen speichern** zeigt den gesicherten Stand. Beim Verlassen schützt Studio offene Eingaben. Falls jemand die Tour inzwischen geändert hat, öffnen Sie die aktuelle Fassung erneut.
- Im Toureneditor können Sie mehrere bearbeitbare Kategorien über das Suchfeld hinzufügen oder entfernen. Historische und schreibgeschützte Kategorien stehen separat. Auch für das Tourbild können Sie die Mediathek durchsuchen. Beim Bearbeiten des Tourbilds bleiben Audio und weitere Medien erhalten.

## Touren veröffentlichen, zurückziehen und löschen

- Öffnen Sie die Tour. **Veröffentlichen** macht den Entwurf sichtbar. **Zurückziehen** setzt eine veröffentlichte Tour wieder auf Entwurf. Die fachliche Aktivität ist ein eigenes Feld.
- Für den Statuswechsel brauchen Sie **Touren bearbeiten** und die entsprechende Berechtigung zum Veröffentlichen oder Statuswechsel.
- **Tour löschen** erfordert das Recht **Touren löschen** und eine Bestätigung. Erkennt Studio gemeinsam genutzte Stationen im Bestand des aktiven Datenanbieters, sperrt es die Löschung und verlinkt die lesbaren betroffenen Touren. Nach erfolgreicher Löschung öffnet Studio wieder die Tourenliste.

## Hörbeiträge zu Nachrichten, Orten, Touren und Stationen hinzufügen

- Öffnen Sie den Medienbereich der Nachricht oder des Orts beziehungsweise den Audiobereich der Tour oder Station. Laden Sie eine MP3 hoch, wählen Sie eine bereits freigegebene MP3 aus der Medienbibliothek oder geben Sie einen direkten Link zur Audiodatei ein. Wählen Sie bei Nachrichten und Orten für einen manuellen Hörbeitrag den Typ **Audio**.
- Ergänzen Sie die Bildunterschrift beziehungsweise den Titel und die Urheberangabe. Speichern Sie den Inhalt und öffnen Sie ihn erneut, um die Zuordnung zu prüfen. Bei Nachrichten bearbeiten Sie den ersten Inhaltsblock. Weitere vorhandene Blöcke bleiben erhalten.
- Ein eigener Hörbeitrag an einer Station wird vor dem Audio eines verknüpften Orts abgespielt. Der Editor zeigt Audio des verknüpften Orts separat an. Entfernen Sie den eigenen Hörbeitrag, um wieder das Audio des öffentlich lesbaren Orts zu verwenden.
- Die Medienprüfung muss den Upload freigeben, bevor die Datei im öffentlichen App-Inhalt verwendet werden kann. Prüfen Sie bei abgewiesenen Dateien Format und Größe. Verwenden Sie bei Direktlinks eine dauerhafte Adresse der MP3-Datei.

## `cockpit-cards.content.create` – Kachel anlegen

- **Route / Typ / Owner:** `/admin/cockpit-cards/new`, Anlegen, Plugin `cockpit-cards`.
- **Nutzerziel:** Eine neue Cockpit-Kachel mit Text, Bild und Zielverlinkung vorbereiten.
- **Produktfakten:** Alle Eingaben stehen beim Anlegen auf einer Seite. Felder umfassen Überschrift,
  Sprachcode, Kategorie, Klartext, Bilder, Link und Linktext, Öffnen im neuen Tab, Sortiergewicht,
  Sichtbarkeit und Veröffentlichungszeitpunkt. Bilder können aus der Mediathek, per Upload oder
  über HTTPS-URL kommen.
- **Validierung:** Pflichtfelder, BCP-47-Sprachcode, Klartext ohne HTML, HTTPS für Bilder und Link
  sowie ganzzahliges Sortiergewicht.
- **Leitfragen / Stichwörter:** Welche Kategorie und Reihenfolge gelten? Wann wird die Kachel
  sichtbar? Alternativtext und Bildrechte; Kachel, Cockpit, Sortiergewicht, Linkziel.
- **Evidenz:** `packages/plugin-cockpit-cards/src/cockpit-cards.pages.tsx`,
  `packages/plugin-cockpit-cards/src/plugin.translations.ts`.

## `cockpit-cards.content.detail` – Kachel bearbeiten

- **Route / Typ / Owner:** `/admin/cockpit-cards/$id`, Detail, Plugin `cockpit-cards`.
- **Nutzerziel:** Inhalt, Bilder, Sortierung und Veröffentlichung einer bestehenden Kachel ändern.
- **Produktfakten:** Zusätzlich zum Anlegeumfang stehen Historie und dauerhaftes Löschen mit
  Bestätigung zur Verfügung. Bilder lassen sich umordnen oder entfernen. Bei partiell
  fehlgeschlagenen Medienreferenzen bleibt die Kachel gespeichert und die Referenzen können erneut
  gespeichert werden.
- **Kontextabhängig:** Der ursprüngliche DataProvider kann den wirksamen Schreibkontext bestimmen.
- **Leitfragen / Stichwörter:** Was bleibt bei Medienfehlern gespeichert? Welche Auswirkung hat die
  Reihenfolge der Bilder? Kachel bearbeiten, Medienreferenz, Historie, Löschen.
- **Evidenz:** wie Anlegeseite, zusätzlich `cockpit-cards.history-translations.ts` und
  `cockpit-cards.media-translations.ts`.

## `events.content.create` – Veranstaltung anlegen

- **Route / Typ / Owner:** `/admin/events/new`, Anlegen, Plugin `events`.
- **Nutzerziel:** Eine Veranstaltung mit Termin, Ort, Kontakt und Veröffentlichung erfassen.
- **Produktfakten:** Erfasst werden Titel, Beschreibung, Kategorien, Sichtbarkeit, einzelne oder
  wiederkehrende Termine, Hinweise zur Zeit, Veranstalter, Kontakte, Adresse und Karte,
  Links, Preise, Anmeldepflicht, maximale Teilnehmerzahl und Medien. Optionale Ergänzungen sind
  direkt erreichbar; technische Angaben
  bleiben geschlossen. Je Termin stehen Datum und Uhrzeit vorn; Wochentag, Hinweis zur Zeit und
  „Nur den Hinweis zur Zeit anzeigen“ liegen im Abschnitt „Weitere Terminangaben (optional)“, der
  eingeklappt bleibt, solange diese Angaben leer sind. Der Wochentag muss bei einem konkreten
  Datum nicht zusätzlich eingetragen werden. Wiederholungen unterstützen Tage, Wochen,
  Monate oder Jahre sowie Wochentage. Die Beschreibung lässt sich visuell oder als HTML bearbeiten.
- **Validierung:** Titel erforderlich; gültige Datumswerte, HTTPS-URLs, valide Preise und Geo-
  Koordinaten. Kategorienamen sind auf 128 Zeichen begrenzt. Die maximale Teilnehmerzahl ist leer
  oder eine ganze Zahl ab 0.
- **Leitfragen / Stichwörter:** Einzeltermin oder Wiederholung? Welche Adresse? Nur Hinweis zur Zeit?
  Ist eine Anmeldung nötig? Veranstaltung, Terminserie, Veranstaltungsort, Preis, Teilnehmerlimit.
- **Evidenz:** `packages/plugin-events/src/events.detail-*.tsx`,
  `packages/plugin-events/src/plugin.translations.ts`.

## `events.content.detail` – Veranstaltung bearbeiten

- **Route / Typ / Owner:** `/admin/events/$id`, Detail, Plugin `events`.
- **Nutzerziel:** Eine bestehende Veranstaltung und ihre strukturierten Angaben aktualisieren.
- **Produktfakten:** Der Anlegeumfang wird um Historie und Löschen ergänzt. Der Abschnitt „Weitere
  Terminangaben (optional)“ öffnet sich beim Laden, wenn ein Termin dort bereits Angaben oder eine
  aktive Ausgabeoption enthält; vorhandene und importierte Werte bleiben beim Speichern erhalten.
  Anmeldepflicht und maximale Teilnehmerzahl stehen im Abschnitt „Anmeldung und Teilnahme“ und sind
  auch bei importierten Veranstaltungen (zum Beispiel aus Biletado) sichtbar und bearbeitbar. Angaben
  aus der Quelle ohne eigenes Formularfeld, etwa Veranstaltungsort-Daten, Wiederholungszeitraum,
  Altersangaben zu Preisen oder Bild-Metadaten, werden nicht angezeigt, beim Speichern aber
  unverändert übernommen; wird die Adresse eines Bildes geändert, entfallen die Metadaten des
  bisherigen Bildes. Ein Preis mit solchen Angaben zeigt einen Hinweis und wird über
  „Entfernen“ gelöscht. Bei wöchentlichen Wiederholungen werden importierte Wochentage korrekt
  ausgewählt angezeigt. Kann das Studio solche Quelldaten nicht sicher lesen, speichert es die
  Veranstaltung nicht und zeigt einen Hinweis, statt die Daten zu verlieren. Änderungen an
  importierten Veranstaltungen können beim nächsten Import überschrieben werden.
  Adresse kann geocodiert und ein Kartenpunkt rückwärts in eine Adresse übersetzt werden. Medienreferenzen können nach
  partiellem Fehler erneut gespeichert werden. Die Beschreibung bietet eine visuelle und eine
  HTML-Ansicht; die gemeinsame Werkzeugleiste kann gemischte Textformatierungen gezielt entfernen.
- **Kontextabhängig:** Kartenfunktionen benötigen eine aktive Karten-/Geocoding-Schnittstelle;
  Credentials und DataProvider beeinflussen Schreibaktionen.
- **Leitfragen / Stichwörter:** Wie korrigiert man eine Serie ohne falsche Termine? Welche Quelle hat
  Vorrang bei Karte und Adresse? Gehen beim Speichern importierter Veranstaltungen Daten verloren?
  Veranstaltung bearbeiten, Geocoding, Historie, Medienreferenz, Biletado, Import.
- **Evidenz:** `packages/plugin-events/src/events.detail-page.tsx`,
  `packages/plugin-events/src/events.location-map.*`.

## `faq.content.create` – FAQ anlegen

- **Route / Typ / Owner:** `/admin/faq/new`, Anlegen, Plugin `faq`.
- **Nutzerziel:** Eine häufige Frage mit Antwort und Veröffentlichungsmerkmalen erfassen.
- **Produktfakten:** Alle Eingaben stehen beim Anlegen auf einer Seite. Felder sind Frage, Antwort als
  Klartext, BCP-47-Sprachcode, ganzzahliges Sortiergewicht, Sichtbarkeit und
  Veröffentlichungszeitpunkt.
- **Validierung:** Frage und gültige Textantwort sind erforderlich; Sprachcode und Sortiergewicht
  werden geprüft.
- **Leitfragen / Stichwörter:** Wie kurz sollte die Frage sein? Welche Sprache und Sortierung gelten?
  FAQ, Frage, Antwort, Sprachcode, Sichtbarkeit.
- **Evidenz:** `packages/plugin-faq/src/faq-editor-view.tsx`,
  `packages/plugin-faq/src/plugin.translations.ts`.

## `faq.content.detail` – FAQ bearbeiten

- **Route / Typ / Owner:** `/admin/faq/$id`, Detail, Plugin `faq`.
- **Nutzerziel:** Inhalt, Reihenfolge und Veröffentlichung einer FAQ ändern.
- **Produktfakten:** Zusätzlich stehen Historie und dauerhaftes, nicht rückgängig zu machendes
  Löschen bereit. Die Historie zeigt nur Studio-Änderungen.
- **Leitfragen / Stichwörter:** Welche Änderung beeinflusst die Reihenfolge? Ist Löschen statt
  Unsichtbarschalten nötig? FAQ bearbeiten, Historie, Sortiergewicht, dauerhaft löschen.
- **Evidenz:** `packages/plugin-faq/src/faq.editor-page.logic.ts`,
  `packages/plugin-faq/src/faq.detail-history-tab.tsx`.

## `generic-items.content.create` – Generischen Inhalt anlegen

- **Route / Typ / Owner:** `/admin/generic-items/new`, Anlegen, Plugin `generic-items`.
- **Nutzerziel:** Als technischer Sonderfall einen frei modellierbaren Inhalt anlegen, wenn kein enger Fachtyp passt.
- **Produktfakten:** Neben Überschrift, freiem Inhaltstyp, Sichtbarkeit und Veröffentlichung stehen
  Content-Blocks, Kategorien, Kontakte, Weblinks, Adressen, Orte, Termine, Öffnungszeiten,
  Barrierefreiheit, Preise, Medien und freies JSON zur Verfügung. Content-Blocks lassen sich
  visuell oder als HTML bearbeiten.
- **Validierung:** Überschrift erforderlich; Kategorien, Links, Koordinaten und JSON werden
  validiert. Der freie Typ ist ein redaktioneller Marker und keine neue Plugin-Definition.
- **Leitfragen / Stichwörter:** Warum ist kein Fachtyp geeigneter? Welche Felder braucht die
  Ausspielung tatsächlich? Generischer Inhalt, Content-Block, Zusatzdaten, strukturierte Listen.
- **Evidenz:** `packages/plugin-generic-items/src/generic-items.detail-*.tsx`,
  `packages/plugin-generic-items/src/plugin.translations.de.ts`.

## `generic-items.content.detail` – Generischen Inhalt bearbeiten

- **Route / Typ / Owner:** `/admin/generic-items/$id`, Detail, Plugin `generic-items`.
- **Nutzerziel:** Freie und strukturierte Daten eines bestehenden generischen Inhalts pflegen.
- **Produktfakten:** Der große Anlegeumfang wird um Studio-Historie, Löschen und
  Medienreferenzstatus ergänzt. Medien lassen sich sortieren und ihre Metadaten aus der Mediathek
  gezielt übernehmen. Für Content-Blocks stehen die visuelle und die HTML-Ansicht bereit.
- **Kontextabhängig:** Freies JSON und manuelle Medien-URLs erfordern besondere redaktionelle
  Sorgfalt; nicht auflösbare Referenzen werden sichtbar markiert.
- **Leitfragen / Stichwörter:** Welche Zusatzdaten sind fachlich dokumentiert? Woher stammen
  Medienmetadaten? Generischer Inhalt bearbeiten, JSON, Medienabgleich, Historie.
- **Evidenz:** `packages/plugin-generic-items/src/generic-items.detail-page.tsx`,
  `packages/plugin-generic-items/src/generic-items.detail-media.helpers.ts`.

## `news.content.create` – Nachricht anlegen

- **Route / Typ / Owner:** `/admin/news/new`, Anlegen, Plugin `news`.
- **Nutzerziel:** Eine Nachricht als Entwurf, sofort oder zeitgesteuert veröffentlichen.
- **Produktfakten:** Die Seite ordnet Überschrift, Einleitung, Richtext, Medien, Kategorien,
  optionale Quelle und Veröffentlichungsmodus ohne Tabwechsel an. Hinzu kommt
  optional Push. Der Richtext lässt sich visuell oder als HTML bearbeiten; Links, Überschriften
  und Listen stehen in der visuellen Ansicht bereit. Push kann global oder auf ausgewählte
  Abholpunkte begrenzt werden; die Nachricht selbst bleibt dabei öffentlich sichtbar.
- **Lebenszyklus:** Entwurf, sofort veröffentlichen oder zeitgesteuert; geplanter Zeitpunkt darf in
  Vergangenheit oder Zukunft liegen. Push wird beim Speichern einer veröffentlichten Nachricht
  ausgelöst und kann pro Nachricht nur einmal gesendet werden.
- **Leitfragen / Stichwörter:** Wann ist die Nachricht sichtbar? Wer erhält Push? Was bedeutet
  globale Zielgruppe? Nachricht, Push, Abholpunkte, Entwurf, Zeitsteuerung.
- **Evidenz:** `packages/plugin-news/src/news.detail-*.tsx`,
  `packages/plugin-news/src/plugin.translations.ts`.

## `news.content.detail` – Nachricht bearbeiten

- **Route / Typ / Owner:** `/admin/news/$id`, Detail, Plugin `news`.
- **Nutzerziel:** Redaktionellen Inhalt, Veröffentlichung, Push-Zielgruppe und Medien aktualisieren.
- **Produktfakten:** Historie und Löschen ergänzen den Anlegeumfang. Nach versendetem Push ist die
  dokumentierte Empfängerauswahl nur lesbar. Im Auswahldialog lassen sich Abholpunkte per Klick
  auf die ganze Adresszeile markieren. Bei partiellen Medienfehlern bleibt der Inhalt
  gespeichert; Referenzen können erneut synchronisiert werden.
- **Kontextabhängig:** Die Historie enthält nur Studio-Änderungen. Globale Push-Zustellung fordert
  je nach Zustand eine Bestätigung.
- **Leitfragen / Stichwörter:** Welche Felder können nach dem Push noch geändert werden? Wie erkennt
  man eine nur teilweise gespeicherte Medienverknüpfung? Nachricht bearbeiten, Push gesendet,
  Historie, Medienreferenz.
- **Evidenz:** `packages/plugin-news/src/news.detail-page.tsx`,
  `packages/plugin-news/src/news.detail-targeting-*.tsx`.

## `poi.content.create` – Ort anlegen

- **Route / Typ / Owner:** `/admin/poi/new`, Anlegen, Plugin `poi`.
- **Nutzerziel:** Einen Ort mit Beschreibung, Lage, Kontakt und Öffnungszeiten erfassen.
- **Produktfakten:** Die Seite ordnet Name, Standort/Adresse und Karte, Beschreibungen, Medien
  und Kategorien vor den optionalen Angaben für Öffnungszeiten, Kontakt, weitere Links, Preise
  und Betreiber an. Externe ID bleibt ein geschlossener technischer Zusatz; Aktiv steht am Abschluss. Die Beschreibung lässt sich visuell oder
  als HTML bearbeiten.
- **Validierung:** Name erforderlich; HTTPS-URLs, gültige Koordinaten und Kategorien werden
  geprüft.
- **Leitfragen / Stichwörter:** Was gehört zum Ort und was zum Betreiber? Welche Adresse und
  Öffnungszeiten sind öffentlich relevant? POI, Ort, Betreiber, Öffnungszeit, Karte.
- **Evidenz:** `packages/plugin-poi/src/poi.detail-*.tsx`,
  `packages/plugin-poi/src/plugin.translations.de.ts`.

## `poi.content.detail` – Ort bearbeiten

- **Route / Typ / Owner:** `/admin/poi/$id`, Detail, Plugin `poi`.
- **Nutzerziel:** Einen bestehenden Ort einschließlich Karte, Medien und Fachdaten aktualisieren.
- **Produktfakten:** Ergänzt werden Historie, Löschen sowie Geocoding und Reverse-Geocoding.
  Öffnungszeiten, Links, Preise und Medien können als mehrere Einträge gepflegt werden. Für die
  Beschreibung stehen die visuelle und die HTML-Ansicht bereit.
- **Kontextabhängig:** Kartenaktionen hängen von der konfigurierten Schnittstelle ab. Historie
  umfasst ausschließlich Studio-Änderungen.
- **Leitfragen / Stichwörter:** Wie vermeidet man widersprüchliche Adresse und Koordinaten? Welche
  Medienrolle wird in der App verwendet? Ort bearbeiten, Geocoding, Öffnungszeiten, Historie.
- **Evidenz:** `packages/plugin-poi/src/poi.detail-page.tsx`,
  `packages/plugin-poi/src/poi.location-map.*`.

## `projects.content.create` – Projekt anlegen

- **Route / Typ / Owner:** `/admin/projects/new`, Anlegen, Plugin `projects`.
- **Nutzerziel:** Ein Featured Project mit Text, Bildern und Veröffentlichungsstatus erstellen.
- **Produktfakten:** Die Feldfolge ist Titel, Kurzbeschreibung, Richtext, geordnete Bilder
  mit Alternativtext, Bildunterschrift und Nachweis, Sprache und Status. Veröffentlichungsmetadaten
  sind systemgeführt; der Status erhält seine bestehende Bedeutung.
  Bilder kommen aus Mediathek, Upload oder dauerhafter URL. Der Richtext lässt sich visuell oder als
  HTML bearbeiten.
- **Lebenszyklus:** Entwurf, veröffentlicht oder archiviert.
- **Leitfragen / Stichwörter:** Was macht ein Projekt „featured“? Welche Bildreihenfolge und
  Nachweise werden benötigt? Projekt, Featured Project, Richtext, Bildnachweis, Archiv.
- **Evidenz:** `packages/plugin-projects/src/projects.pages.tsx`,
  `packages/plugin-projects/src/plugin.translations.ts`.

## `projects.content.detail` – Projekt bearbeiten

- **Route / Typ / Owner:** `/admin/projects/$id`, Detail, Plugin `projects`.
- **Nutzerziel:** Inhalte, Bilder und Status eines vorhandenen Projekts ändern.
- **Produktfakten:** Historie und Löschen ergänzen den Anlegeumfang. Löschen markiert das Projekt im
  Studio als gelöscht. Medienmetadaten können selektiv mit der Mediathek abgeglichen werden;
  partielle Referenzfehler lassen sich wiederholen. Der Richtext bietet eine visuelle und eine
  HTML-Ansicht.
- **Leitfragen / Stichwörter:** Ist Archivieren geeigneter als Löschen? Welche Bildwerte stammen aus
  der Mediathek, welche aus dem Projekt? Projekt bearbeiten, Medienabgleich, Historie, gelöscht.
- **Evidenz:** `packages/plugin-projects/src/projects.pages.tsx`,
  `packages/plugin-projects/src/projects.model.ts`.

## `surveys.content.create` – Umfrage anlegen

- **Route / Typ / Owner:** `/admin/surveys/new`, Anlegen, Plugin `surveys`.
- **Nutzerziel:** Rahmen, Teilnahmebedingungen und Fragen einer Umfrage definieren.
- **Produktfakten:** Die Feldfolge beginnt mit Titel, Kurz- und Langbeschreibung sowie
  geordneten Fragen. Danach folgen Teilnahmegebiet, Laufzeit, Anonymität, Datenschutz- und
  Transparenzhinweis, Ergebnisdarstellung und Status. Moderation, Ergebnisse und Historie sind
  erst nach erfolgreicher Anlage erreichbar. Fragetypen sind Einfach-, Mehrfach- und Freitextvarianten; Fragen können
  verpflichtend sein.
- **Lebenszyklus:** Entwurf, aktiv oder archiviert. Ohne Enddatum bleibt die Umfrage unbefristet.
- **Leitfragen / Stichwörter:** Welche Ergebnisfreigabe ist datenschutzgerecht? Welche Frageart
  passt? Umfrage, Zielgebiet, anonyme Teilnahme, Pflichtfrage, Ergebnisfreigabe.
- **Evidenz:** `packages/plugin-surveys/src/surveys.editor.tsx`,
  `packages/plugin-surveys/src/plugin.translations.*.ts`.

## `surveys.content.detail` – Umfrage bearbeiten

- **Route / Typ / Owner:** `/admin/surveys/$id`, Detail, Plugin `surveys`.
- **Nutzerziel:** Umfrage bearbeiten sowie Moderation, Ergebnisse und Historie prüfen.
- **Produktfakten:** Zusätzlich bestehen Tabs für Moderation, Ergebnisse und Historie. Ergebnisse
  zeigen Teilnahme-, Abgabe- und Antwortzahlen sowie aggregierte Fragen. Das UI-Modell sieht
  Exporte als CSV, JSON, Excel oder XML mit oder ohne Freitexte vor. Der aktuelle Editor übergibt
  jedoch keinen Export-Handler; deshalb sind Exportaktionen derzeit nicht sichtbar oder nutzbar.
  Die aktuelle Moderationssicht zeigt Freitextantworten nur lesend; Sichtbarkeits- und
  Löschaktionen sind noch nicht host-seitig angebunden.
- **Kontextabhängig:** Bearbeiten kann von der Mainserver-Umgebung noch nicht unterstützt sein.
  Moderation benötigt eigene Rechte. Das Recht `surveys.export` ist bereits definiert, schaltet
  ohne die fehlende Editor-Anbindung aber noch keine Exportfunktion frei.
- **Leitfragen / Stichwörter:** Welche Funktionen sind aktuell nur lesbar? Welche Exportfunktion
  ist derzeit noch nicht angebunden? Umfrage bearbeiten, Moderation, Ergebnisse, Freitext, Export.
- **Evidenz:** `packages/plugin-surveys/src/surveys.editor.tsx`,
  `packages/plugin-surveys/src/surveys.editor-tabs.tsx`,
  `packages/plugin-surveys/src/surveys.detail-results-tab.tsx`.

## `construction-sites.content.create` und `construction-sites.content.detail` – Baustellen

- **Route / Typ / Owner:** `/admin/construction-sites/new` und `/admin/construction-sites/$id`, Plugin `construction-sites`.
- **Nutzerziel:** Eine Baustelle anlegen oder ihre Angaben und ihren Zeitraum ändern.
- **Quellenansicht:** Im Reiter „Inhalt“ hebt die Karte importierte Strecken und Flächen hervor. Daneben erscheinen die verfügbaren Zeitfenster, Einschränkungen und Links aus der Quelle.
- **Produktfakten:** Titel sowie Beginn und Ende sind erforderlich. Beschreibung, Richtung, Grund, Einschränkungen, Standort, Kategorien und Dateien sind optional. Ein geändertes Beginndatum überschreibt das gewählte Ende nicht. Anlegen erfolgt auf einer Seite; Bearbeiten bietet Basis, Inhalt und echte Studio-Historie. Es gibt keine Löschfunktion.
- **Kontextabhängig:** Instanzzuweisung, Rechte und DataProvider bestimmen den Zugriff. Die Karte benötigt eine konfigurierte Schnittstelle. Zeitraumstatus plant keine Veröffentlichung. Deaktivierte Kategoriezuordnungen dürfen beim Speichern entfallen; andere zusätzliche Bestandsdaten werden erhalten oder blockieren den Save. Ein unklarer Save wird über denselben Vorgang geprüft, nicht erneut angelegt.
- **Leitfragen / Stichwörter:** Wann beginnt und endet die Baustelle? Wo liegt sie? Was wird eingeschränkt? Baustelle, Zeitraum, Standort, Sichtbarkeit, Speicherergebnis prüfen.
- **Evidenz:** [Baustellenreferenz](../../../reference/construction-sites.md), `packages/plugin-construction-sites/src/`, `packages/sva-mainserver/src/server/construction-sites-route.ts`.

## `jobs.content.create` und `jobs.content.detail` – Stellenanzeigen

- **Route / Typ / Owner:** `/admin/jobs/new` und `/admin/jobs/$id`, Plugin `jobs`; Übersicht `/admin/content?type=jobs.job`.
- **Nutzerziel:** Eine Stelle mit Arbeitgeber und Ansprechpartner veröffentlichungsfähig erfassen, bearbeiten oder bestätigt löschen.
- **Produktfakten:** Titel, Anstellungsart, Veröffentlichungsdatum und erstes Ablaufdatum sind erforderlich. Neue Anzeigen beginnen unsichtbar mit heute und 28 Tagen Laufzeit. Firmenkontakt und Ansprechpartner sind getrennte Bereiche; zusätzliche Bestandseinträge bleiben erhalten. Ein geändertes Veröffentlichungsdatum überschreibt das Ablaufdatum nicht. Bearbeiten bietet Basis, Inhalt und Studio-Historie. Löschen erfordert eine ausdrückliche Bestätigung.
- **Kontextabhängig:** Modulzuweisung, Fachrechte, DataProvider und ausgewählte Identität bestimmen den Zugriff. Laufzeit schaltet die Sichtbarkeit nicht automatisch um. Unklare Speicher- und Löschvorgänge werden mit derselben Operationsidentität geprüft, ohne zweite Mutation. Nicht vollständig erhaltbare Bestandsdaten sperren die Bearbeitung; die gesondert dokumentierte technische Importreferenz-Ausnahme wird über SVA-1786 behoben.
- **Leitfragen / Stichwörter:** Wer bietet die Stelle an? Wer nimmt Bewerbungen entgegen? Welche Anstellungsart gilt? Bis wann läuft die Ausschreibung? Stellenanzeige, Arbeitgeber, Ansprechpartner, Sichtbarkeit, Speicherergebnis prüfen, Löschen.
- **Evidenz:** [Stellenanzeigenreferenz](../../../reference/jobs.md), `packages/plugin-jobs/src/`, `packages/sva-mainserver/src/server/jobs-route.ts`.

### Kartenstil wechseln / Change map style

**Deutsch:** In einer Mapstick-Karte öffnet die Kartenschaltfläche oben rechts die
Stilauswahl. Zur Auswahl stehen Standard, Hell, Schlicht, 3D und Fiord. Position,
Zoom, Marker und eingezeichnete Geometrien bleiben erhalten. Der Stil wird für das
aktuelle Konto und den Mandanten im Browser gemerkt; ohne Browserspeicher bleibt
die Auswahl für die geöffnete Karte nutzbar. Die weiteren Menüs der Mapstick-App
werden nicht eingebettet.

**English:** On a Mapstick map, open the map button in the upper-right corner to
choose Standard, Bright, Basic, 3D or Fiord. Position, zoom, markers and drawn
geometries remain unchanged. The browser remembers the style for the current
account and tenant; the current map also works when browser storage is blocked.
The other Mapstick application menus are not embedded.
