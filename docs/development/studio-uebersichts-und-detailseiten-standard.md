# Studio-Standard für Übersichts- und Detailseiten

## Status

Entwurf für die einheitliche Gestaltung von fachlichen Übersichtsseiten und Detailseiten im Studio. Das Dokument ergänzt den bestehenden [Studio-Standard für Listen- und Tabellen-Seiten](./studio-list-page-standard.md) und soll nach Review als Referenz für neue oder migrierte Verwaltungsoberflächen dienen.

Für tabbasierte Plugin-Custom-Views mit Listen- oder Tabellenarbeitsflächen gilt der Listen-/Tabellen-Standard ausdrücklich ebenfalls. Das umfasst insbesondere die feste Reihenfolge aus Seitenkopf, primärer Tab-Navigation, `H2` plus Bereichsbeschreibung im aktiven Tabpanel, tab-spezifischer Action-Bar und Pagination.

Die Leitlinien für Navigation, Bearbeitung und Tabellenzustände beschreiben das gemeinsame Zielbild für neue und überarbeitete Studio-Oberflächen. Für diese Leitlinien sind derzeit keine zusätzlichen automatisierten Tests vorgesehen.

## Ziel

Übersichtsseiten und Detailseiten sollen im Studio konsistent aufgebaut sein, damit Nutzerinnen und Nutzer wiederkehrende Verwaltungsaufgaben ohne neue Orientierungskosten erledigen können. Die Gestaltung soll fachliche Unterschiede zulassen, aber Navigation, Seitengerüst, Aktionen, Zustände und Bearbeitungsflüsse vereinheitlichen.

## Geltungsbereich

Der Standard gilt für Studio-Seiten mit fachlichen Ressourcen wie Benutzer, Rollen, Gruppen, Organisationen, Instanzen, Inhalte und Rechtstexte. Er umfasst auch tabellarische Monitoring-Ansichten mit Detailseiten, etwa für Jobs und E-Mail-Abos.

Nicht im Geltungsbereich:

- öffentliche Website- oder Marketing-Seiten
- reine technische Debug- oder Betriebsansichten
- Dialoge ohne eigene Route
- Sonderseiten mit begründeter Architekturentscheidung

## Begriffe

- **Übersichtsseite**: Einstieg in eine fachliche Ressource mit kompakter Zusammenfassung, Filtern, Suche, Liste oder Tabellenbereich und optionalen Kennzahlen.
- **Detailseite**: Routbare Seite für eine einzelne Ressource mit Identität, Status, Metadaten, fachlichen Sektionen, Aktionen und Bearbeitungsmöglichkeiten.
- **Primäraktion**: Wichtigste Handlung der Seite, zum Beispiel `Neu erstellen`, `Speichern` oder `Einladen`.
- **Sekundäraktion**: Unterstützende Handlung, zum Beispiel `Exportieren`, `Synchronisieren`, `Deaktivieren` oder `Verlauf anzeigen`.

## Flächen und ihre Aufgaben

Eine Fläche ist ein erkennbarer Bereich mit einer Aufgabe. Überschrift, Abstand, Gruppierung und bei Bedarf ein gemeinsamer Hintergrund machen diese Aufgabe sichtbar. Eine Fläche kann mehrere Abschnitte enthalten. Die Shell stellt den Rahmen für Host-Seiten und Plugins bereit.

| Fläche | Wann sie vorgesehen ist | Aufgabe |
| --- | --- | --- |
| Globale Kopfleiste | Im angemeldeten Studio | Globale Bedienung und Kontokontext, etwa Sprache, Darstellungsmodus und Konto. |
| Seitenleiste | Auf Studio-Seiten mit Modulnavigation | Wechsel zwischen Modulen und Bereichen. Auf schmalen Ansichten übernimmt das aufklappbare Menü dieselbe Aufgabe. |
| Breadcrumbs | Auf hierarchisch eingeordneten Studio-Seiten | Aktuellen Navigationspfad zeigen. Auf Detailseiten führt der Link zur zugehörigen Übersicht und stellt den Listenkontext wieder her. |
| Seitenkopf | Auf jeder fachlichen Übersichts-, Anlage- und Detailseite | Die Aufgabe mit einer eindeutigen `H1` und einer kurzen Beschreibung einordnen. Eine Aktion im Kopf betrifft die ganze Seite. |
| Ressourcenkontext | Auf Detailseiten mit bestehendem Datensatz | Identität und relevante Metadaten wie Status oder Variante sichtbar halten. Bei wenigen Angaben genügt der Seitenkopf. Eine eigene Fläche ist sinnvoll, wenn mehrere Angaben dauerhaft für die Orientierung gebraucht werden. |
| Bereichsnavigation | Bei mehreren gleichrangigen Bereichen derselben Seite oder Ressource | Zwischen fachlichen Arbeitsbereichen wechseln. Jeder Detailreiter bildet mit genau einem Tabpanel eine visuelle und semantische Einheit. |
| Arbeitsfläche | Auf jeder fachlichen Seite | Die eigentliche Aufgabe ausführen. Listen zeigen Datensätze, Anlageseiten gruppieren ihre Felder, Detailseiten zeigen den aktiven Fachbereich. |
| Fachliche Aktionsfläche | Mindestens eine pro Detail-Tabpanel | Zusammengehörige Eingaben, Hilfetexte und Aktionen für eine konkrete Aufgabe sichtbar gruppieren. |
| Abschlusszone | Bei Formularen und redaktionellen Bearbeitungsflächen mit abschließender Aktion | Speichern, anlegen oder veröffentlichen. Die zustandsabhängige Sekundäraktion steht davor. Bei einer fixierten Abschlussleiste bleibt der fachliche Abschluss dort erreichbar. |
| Rückmeldung | Bei Zuständen, die die Arbeit betreffen | Lade-, Leer- und Fehlerzustände stehen in der betroffenen Arbeitsfläche. Feldfehler stehen am Feld, Ergebnisse bei der auslösenden Aktion oder, wenn sie die gesamte Seite betreffen, oberhalb der Arbeitsfläche. |
| Vorschau, Dialog oder Auswahlfläche | Wenn die Fachaufgabe eine Prüfung, Bestätigung oder kurze Auswahl erfordert | Die Zusatzaufgabe abschließen und zur laufenden Arbeit zurückkehren. Die Vorschau zeigt den geprüften Stand und gegebenenfalls Zielkanal oder Variante. |

**Anlage:** Breadcrumbs, Seitenkopf, zusammenhängende Formularfläche und Abschlusszone. Die Create-Onepager der Inhaltsplugins nutzen die gemeinsame Vorlage mit fixierter Abschlussleiste.

**Detail und Bearbeitung:** Breadcrumbs, Seitenkopf mit Ressourcenkontext und fachliche Arbeitsfläche. Bei mehreren gleichrangigen Bereichen kommt die Bereichsnavigation hinzu. Jedes Tabpanel enthält eine oder mehrere fachliche Aktionsflächen. Bearbeitbare Bereiche ergänzen die Abschlusszone. Bei einer langen Arbeitsfläche ohne fixierte Abschlussleiste ist dieselbe Primäraktion zusätzlich im Kopf erreichbar.

**Liste:** Breadcrumbs, Seitenkopf und Listenarbeitsfläche mit Aktionsleiste, Datensätzen und Ergebniskontext. Gleichrangige Listenbereiche erhalten eigene Reiter. [Flächen der Listenarbeitsfläche](./studio-list-page-standard.md#flächen-der-listenarbeitsfläche)

In der Implementierung liegen Shell, Breadcrumbs und Seitenkopf auf dem Seitenhintergrund. Tabellen und Formular-Cards verwenden `bg-card`, die gemeinsamen Detail-Tabpanels `bg-surface-inset`. Tabellen- und Card-Rahmen sowie Abstände markieren fachliche Gruppen. Eine eigene Hintergrundfläche ist dort sinnvoll, wo sie die aktive Arbeit oder deren Abschluss erkennbar macht.

## Gestaltungsprinzipien

- Seiten folgen einer stabilen Informationshierarchie: Kontext, Identität, Zustand, Handlung, Inhalt.
- Listen- und Detailnavigation nutzt eigene Routen statt modalbasierter CRUD-Hauptflüsse.
- Fachliche Hooks, Mutationen und Berechtigungslogik bleiben in Route oder Feature-Modul; Layout- und Seitenstruktur liegen in Shared-Komponenten.
- Neue UI nutzt das Design-System und shadcn/ui; parallele Basis-Komponenten brauchen eine dokumentierte Architekturentscheidung.
- Fehlende Spezialelemente werden als Studio-Komponenten auf Basis von shadcn/ui-Primitives, Design-Tokens und Accessibility-Patterns umgesetzt.
- Host und Plugins nutzen dieselbe öffentliche UI-Basis. Plugin-Custom-Views dürfen keine App-internen Komponenten oder eigene Basis-Control-Systeme verwenden.
- Alle sichtbaren Texte kommen aus i18n-Keys und dürfen nicht hardcoded in Komponenten stehen.
- Aktionen werden nur angezeigt, wenn die Nutzerin oder der Nutzer sie im aktuellen Kontext ausführen darf.
- Lade-, Leer-, Fehler- und Berechtigungszustände sind Bestandteil des Seitenvertrags, nicht nachträgliche Sonderfälle.

### Button-Hierarchie und Zustände

Der Ort einer Aktion folgt ihrer Reichweite. Globale Aktionen betreffen die ganze Seite. Eine Erstellungsaktion für den aktiven Listenbereich steht rechts in dessen Aktionsleiste. Lokale fachliche Aktionen stehen bei der Aufgabe, deren Daten sie verändern.

Alle Host- und Plugin-Oberflächen importieren `Button` aus `@sva/studio-ui-react`. Die Varianten beschreiben die fachliche Gewichtung und nicht nur die Darstellung:

- `primary`: genau die wichtigste Abschluss- oder Fortschrittsaktion eines Bereichs, zum Beispiel Speichern oder Erstellen; ohne explizite Variante ist dies der Standard.
- `secondary`: unterstützende, dauerhaft sichtbare Aktion, zum Beispiel Exportieren, Synchronisieren oder Abbrechen.
- `tertiary`: nachrangige, kompakte oder wiederholt auftretende Aktion, insbesondere in Tabellen, Toolbars und Aktionsgruppen.
- `destructive`: risikobehaftete Aktion wie Löschen, Deaktivieren oder Entziehen; erforderliche Bestätigung und Berechtigungsprüfung bleiben zusätzlich bestehen.

Bestätigungsdialoge verwenden dieselbe Gewichtung. „Auswahl übernehmen“ verwendet `primary`. „Löschen“ und „Ungesicherte Änderungen verwerfen“ verwenden `destructive`.

Standard-, kompakte und reine Icon-Buttons behalten eine wirksame Zielgröße von mindestens 44 × 44 Pixeln. Lokale Klassen wie `h-8 w-8` dürfen diese Mindestfläche nicht verkleinern. Reine Icon-Buttons benötigen einen zugänglichen Namen und einen Tooltip, der sowohl bei Hover als auch bei Tastaturfokus erscheint.

Loading wird über die `loading`-Property des Shared-Buttons modelliert. Sie setzt `aria-busy`, verhindert eine Doppelauslösung und verwendet denselben lesbaren Zustandsvertrag wie Disabled. Disabled wird nicht durch pauschale Transparenz erzeugt. Fokus bleibt mit einem mindestens zwei Pixel starken, kontrastreichen Ring sichtbar; der frühere Scale-/Shadow-Lift ist nicht Teil des Button-Standards. Reduzierte Bewegung wird respektiert.

## UI-Vertragsmodell für Host und Plugins

Das Studio erhält ein gemeinsames UI-Package `@sva/studio-ui-react` als öffentliche React/UI-Basis für Host-Seiten und Plugin-Custom-Views. Der Name macht die React/shadcn-Bindung bewusst sichtbar und hält einen neutralen Namen wie `@sva/studio-ui` für spätere framework-unabhängige UI-Verträge frei. Das Package ist der einzige erlaubte Importpfad für wiederverwendbare Studio-UI-Komponenten außerhalb der App.

### Ziel

Plugins sollen eigene Views bauen können, ohne eine eigene visuelle Sprache, eigene Basiscontrols oder direkte App-Abhängigkeiten einzuführen. Der Host bleibt verantwortlich für Shell, Routing, Guards und Standard-Admin-Fähigkeiten; `@sva/studio-ui-react` stellt die wiederverwendbaren UI-Bausteine bereit.

### Paketgrenzen

- `@sva/core` bleibt framework-agnostisch und enthält keine React-, shadcn- oder Browser-UI-Abhängigkeiten.
- `@sva/plugin-sdk` bleibt der Vertrag für Plugin-Metadaten, Registries, Admin-Ressourcen, Content-Type-Erweiterungen und Plugin-i18n.
- `@sva/studio-ui-react` wird ein React-basiertes UI-Package für Templates, Formularbausteine, Zustände, Tabellen, Header und Studio-Spezialcontrols.
- `@sva/studio-ui-react` darf framework-agnostische, UI-unabhängige Kernlogik aus `@sva/core` verwenden. Sicherheitsrelevante Policies wie die Rich-Text-HTML-Allowlist werden dort zentral besessen und über einen browser-sicheren Subpfad importiert; Node-basierte Implementierungen wie `sanitize-html` dürfen nicht in Client-Bundles gelangen.
- `apps/sva-studio-react` konsumiert `@sva/studio-ui-react` und verdrahtet Shell, Routing, Server-Funktionen und Host-Bindings.
- `@sva/plugin-*`-Packages dürfen für eigene Views `@sva/studio-ui-react` und `@sva/plugin-sdk` konsumieren, aber keine App-internen Komponenten importieren.

### Standardfall und Ausnahmefall

Der Standardfall bleibt host-rendered: CRUD-artige Admin-Ressourcen deklarieren ihre Fähigkeiten über `AdminResourceDefinition`, und der Host rendert Listen, Toolbars, Detailrahmen, Aktionen, Zustände und Navigation konsistent.

Der Ausnahmefall ist eine Plugin-Custom-View. Sie ist zulässig, wenn die Fachoberfläche nicht sinnvoll über Host-Metadaten beschrieben werden kann, zum Beispiel bei komplexen Editoren, Medienverwaltung, Karten-/Geo-Auswahl oder stark fachspezifischen Workflows. Solche Views müssen `@sva/studio-ui-react` für Seitenstruktur, Controls, Aktionen und Zustände verwenden.

### Durchsetzung

- Plugins importieren keine Komponenten aus `apps/sva-studio-react/src/components`.
- Plugins definieren keine eigenen `Button`, `Input`, `Select`, `Table`, `Tabs`, `Dialog` oder vergleichbaren Basiscontrols.
- Neue wiederverwendbare UI-Muster entstehen zuerst in `@sva/studio-ui-react` oder werden dort nachgezogen.
- shadcn/ui-Primitives werden in `@sva/studio-ui-react` gekapselt oder gezielt re-exportiert, damit Plugins nicht an App-Pfade gebunden sind.
- Nx-Boundaries und ESLint-Regeln müssen verbotene App-Imports und lokale Basis-Control-Duplikate verhindern.
- Der statische Check `pnpm check:plugin-ui-boundary` blockiert den lokalen App-Button, App-interne UI-Imports aus Plugins und lokale Basis-Control-Dateien oder -Exports in `packages/plugin-*`.
- Abweichungen von `@sva/studio-ui-react` brauchen eine dokumentierte Architekturentscheidung.

### Mindestumfang von `@sva/studio-ui-react`

Das Package startet mit einem bewusst kleinen, aber verbindlichen Umfang. Der erste umgesetzte MVP enthält die UI-Boundary, Basiscontrols, Page-/Form-/State-Primitives und `plugin-news` als Referenzverbraucher.

- umgesetzt im MVP: `Button`, `Input`, `Textarea`, `Select`, `Checkbox`, `Badge`, `Alert`, `Dialog`, `AlertDialog`, `Tabs`
- umgesetzt im MVP: `StudioPageHeader`, `StudioOverviewPageTemplate`, `StudioDetailPageTemplate`, `StudioFormActionBar`
- umgesetzt im MVP: `StudioField`, `StudioFieldGroup`, `StudioFormSummary`
- umgesetzt im MVP: `StudioStateBlock`, `StudioLoadingState`, `StudioEmptyState`, `StudioErrorState`
- Folgeumfang: Ressourcen-Header, Detail-Tabs, Sektionen, Editierflächen und Aktionsmenüs nach konkretem Host- oder Plugin-Bedarf
- Folgeumfang: Tabellen-/Listenbausteine und Bulk-Action-Kompositionen in Abstimmung mit dem Admin-Resource-Host-Standard
- Folgeumfang: Spezialcontrol-Wrapper für Rich-Text, Upload, Medienauswahl, Farbwahl, Icon-Auswahl und Geo-Auswahl, sobald sie mehrfach oder pluginübergreifend benötigt werden

Plugin-spezifische Wrapper sind erlaubt, wenn sie diese Bausteine komponieren und keine eigenen Varianten, Focus-/ARIA-Regeln oder Design-Tokens etablieren.

## Anforderungen an Übersichtsseiten

### Seitengerüst

Übersichtsseiten verwenden dieselbe Grundstruktur:

- Breadcrumbs aus der Shell
- Seitentitel mit fachlichem Ressourcenplural
- kurze Beschreibung des Zwecks der Seite
- optionale Primäraktion auf Titelhöhe rechts
- optionaler kompakter Status- oder Kennzahlenbereich
- Toolbar mit Suche, Filtern und sekundären Aktionen
- Listen-, Tabellen- oder Kartenbereich als Hauptinhalt
- Pagination oder Page-Size-Auswahl in einem konsistenten Bereich am Tabellen- oder Listenrand

Wenn eine Übersichtsseite als tabbasierter Plugin-Workspace aufgebaut ist, bleibt diese Struktur erhalten. Der Unterschied ist nur, dass zwischen Seitenkopf und Listenbereich eine primäre Tab-Navigation liegt und der aktive Bereich im Tabpanel mit eigener `H2` und Bereichsbeschreibung beginnt. Die kanonische Ausprägung ist im [Studio-Standard für Listen- und Tabellen-Seiten](./studio-list-page-standard.md) festgelegt.

### Navigation

- Die Datensatzbezeichnung in der Zeile oder Karte ist der primäre Link zur Detailseite. Die Detailseite hat eine eigene URL und lässt sich direkt öffnen und neu laden.
- Zeilenaktionen bleiben sekundär und dürfen die Detailnavigation nicht verdrängen.
- `Neu erstellen` führt auf eine eigene Create-Route, wenn der Erstellungsfluss mehr als eine einfache Bestätigung benötigt.
- Tabs werden nur für gleichrangige Bereiche innerhalb derselben Übersichtsseite verwendet.

### Daten und Zustand

- Suche und Filter werden über typisierte Search-Params abgebildet, wenn sie teilbare oder wiederherstellbare Ansichten erzeugen.
- Sortierung, Pagination und aktive Filter müssen nach Reload erhalten bleiben.
- Empty States unterscheiden zwischen "keine Daten vorhanden" und "Filter liefern keine Treffer".
- Fehlerzustände zeigen eine handlungsleitende Meldung und, falls vorhanden, sichere Diagnoseinformationen wie `requestId`.
- Bulk-Aktionen bleiben deaktiviert oder verborgen, bis eine Auswahl existiert.
- Badge- und Tag-Gruppen müssen lange Werte kontrolliert darstellen, zum Beispiel über Kürzung, Umbruch oder eine `+N`-Zusammenfassung.

### Tabellen und Listen

Tabellarische Übersichtsseiten folgen dem bestehenden [Studio-Standard für Listen- und Tabellen-Seiten](./studio-list-page-standard.md). Die konkreten Spalten richten sich nach der fachlichen Ressource und sind nicht verbindlich vorgegeben.

Für Plugin-Workspaces mit mehreren gleichrangigen Tabellenbereichen, zum Beispiel nach dem Muster des Abfallkalenders, gilt zusätzlich:

- Die Seitenbeschreibung erklärt den Gesamtzweck des Plugins oder Moduls.
- Jeder aktive Tabellenbereich beginnt im Tabpanel mit eigener `H2` und Bereichsbeschreibung.
- Die tab-spezifische Primäraktion steht im Workspace und nicht im globalen Seitenkopf, sofern sie nur für den aktiven Bereich gilt.
- Bulk-Aktionen, Filter/Suche und Primäraktion folgen demselben Drei-Zonen-Muster der Action-Bar.

Typische Spaltenarten sind:

- Hauptspalte mit fachlichem Namen oder Titel als Einstieg in die Detailseite
- Zuordnungs- oder Kontextspalten, zum Beispiel Rollen, Gruppen, Organisationen oder Kategorien
- Statusspalte mit konsistenten Badges
- Metadatenspalten, zum Beispiel Version, Autor, Quelle oder letzte Änderung
- Aktionsspalte für sekundäre Zeilenaktionen

Die Spaltenüberschriften konkreter Seiten, zum Beispiel `Titel`, `Zugeordnete Rollen`, `Status`, `Version`, `Autor` oder `Zuletzt bearbeitet`, sind Beispiele. Sie dürfen nur übernommen werden, wenn sie zur jeweiligen Ressource passen.

#### Interaktionsmuster in Tabellenzellen

Tabellen unterscheiden drei gemeinsame Muster. Sie werden aus `@sva/studio-ui-react` bezogen und nicht mit lokalen Klassenkombinationen nachgebaut:

- `StudioTableActionButton` stellt eine kompakte Zeilenaktion als Icon mit zugänglichem Namen und Tooltip bei Hover und Tastaturfokus dar. Der Tooltip wird außerhalb abschneidender Tabellencontainer positioniert. In mobilen Karten erhält eine nicht selbsterklärende Aktion eine sichtbare Beschriftung. Destruktive Aktionen verwenden die destruktive Tonalität; fachlich komplexe Aktionen dürfen weiterhin beschriftete Buttons bleiben.
- `StudioTableValueAction` kennzeichnet anklickbare Informationen wie Titel, Bezeichnungen, Zuordnungszahlen oder Verschiebungen. Der Ruhezustand verwendet Aktionsfarbe und mindestens mittlere Schriftstärke; Hover und Tastaturfokus ergänzen eine Unterstreichung, aber keine Hintergrundfläche. Navigation bleibt ein echter Link, Dialog- und lokale Aktionen bleiben Buttons. Reiner Zelltext erhält weder Aktionsfarbe noch diese Hervorhebung.
- `StudioStatusBadge` ist ausschließlich für beschriftete Zustände vorgesehen. Ein änderbarer Status besitzt zusätzlich eine sichtbare Bearbeitungsaffordance und liegt in einem zugänglichen Dialog-Trigger. Der Dialog schließt erst nach erfolgreicher Mutation; bei einem Fehler bleibt er mit verständlicher Fehlermeldung geöffnet.

Die primäre Zeilenidentität übernimmt nach Möglichkeit die Öffnen- oder Bearbeiten-Navigation. Eine zusätzliche Icon-Aktion mit demselben Ziel wird nicht angeboten. Zahlen in anklickbaren Informationszellen verwenden tabellarische Ziffern. Farbe darf Interaktivität oder Status nie als einziges Merkmal vermitteln.

Alle Body-Zellen verwenden dasselbe vertikale Padding und sind oben ausgerichtet. Dadurch beginnen kurze und mehrzeilige Inhalte an einer stabilen Leselinie. Buttons, Badges und Checkboxen bleiben nur innerhalb ihrer eigenen mindestens 44 × 44 Pixel großen Trefferfläche zentriert. Tabellenköpfe dürfen innerhalb ihrer festen Höhe mittig ausgerichtet sein.

### Aktionen

- Die Hauptinteraktion einer Zeile oder Karte führt zur Detailseite.
- Zeilenaktionen bleiben sekundär und verwenden zugängliche Namen sowie Tooltips bei Icon-only-Darstellung.
- Häufige Aktionen wie ansehen oder bearbeiten dürfen direkt in der Zeile stehen.
- Destruktive Aktionen wie löschen benötigen eine Bestätigung und sollen bei mehreren Aktionen bevorzugt in einem Aktionsmenü gebündelt werden.
- Primäraktionen im Seitenkopf bleiben fachlich eindeutig benannt, zum Beispiel `Neue Bestimmung` statt nur `Neu`.

## Anforderungen an Detailseiten

Detailseiten sind routbare Arbeitsflächen für genau eine fachliche Ressource. Sie müssen die Ressource eindeutig identifizierbar machen, den aktuellen Zustand sichtbar halten und Bearbeitung, Prüfung sowie sekundäre Verwaltungshandlungen klar voneinander trennen.

Für neue Seiten ist zunächst genau ein Standardmuster maßgeblich: die fokussierte Erstellungs- oder Bearbeitungsseite. Sie ist der Default für neue Fachoberflächen, solange kein nachweisbarer Bedarf für zusätzliche Ressourcenkontextblöcke, komplexe Multi-Bereich-Navigation oder betriebliche Cockpit-Sichten besteht.

### Seitengerüst

Detailseiten verwenden dieselbe Grundstruktur:

- Breadcrumbs als primärer Weg zur zugehörigen Übersicht, auch beim direkten Einstieg auf die Detailseite
- Seitentitel mit Bearbeitungs- oder Ansichtskontext, zum Beispiel `Account bearbeiten`
- kurze Beschreibung des fachlichen Zwecks der Seite
- Primäraktion auf Titelhöhe rechts, wenn die Seite eine eindeutige Hauptaktion hat
- Ressourcen-Header mit Identität, Status und zentralen Metadaten
- Tab-Navigation oder Sektionsnavigation für gleichrangige Detailbereiche
- aktiver Arbeitsbereich mit fachlichen Sektionen
- optionale Historie, Aktivität oder Audit-Information

### Primäraktion auf langen Bearbeitungsflächen

Die sichtbare Speicherposition richtet sich nach dem Scrollweg und der Erreichbarkeit der Abschlussleiste.

| Bearbeitungsfläche                                                             | Position der Primäraktion                                           |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Kurzes Formular oder kurzer Dialog                                             | Einmal in der Abschlusszone.                                        |
| Lange Bearbeitungsfläche mit fixierter, dauerhaft erreichbarer Abschlussleiste | Einmal in dieser Leiste. Die Create-Onepager nutzen diese Variante. |
| Lange Bearbeitungsfläche mit Abschlusszone im Seitenfluss                      | Im Seitenkopf und nach der Arbeitsfläche.                           |

Beide Positionen repräsentieren dieselbe Aktion. Sie verwenden dieselbe Beschriftung, denselben Submit- oder Mutationspfad und dieselben Berechtigungs-, Lade- und Disabled-Zustände. Insbesondere darf der Button im Seitenkopf nicht nur den aktiven Tab speichern: Eine globale Primäraktion speichert die gesamte Bearbeitungsfläche unabhängig vom aktuellen Tab.

Das Pattern gilt fachübergreifend. Dazu zählen Inhalte wie News, Events, FAQ, POI, Umfragen und generische Inhalte ebenso wie Benutzerbearbeitung, Rollenberechtigungen sowie die Anlage und Bearbeitung von Rechtstexten.

Technischer Standard:

- Detailseiten übergeben die Aktion einmalig als `primaryAction` an `StudioDetailPageTemplate`; das Template platziert sie oben und unten.
- Seiten ohne dieses Template verwenden `StudioFormActionBar` mit `position="start"` und `position="end"`.
- Formularbasierte Aktionen referenzieren an beiden Positionen dieselbe Formular-ID über das native `form`-Attribut.
- Sekundäre oder destruktive Aktionen werden nicht automatisch verdoppelt.
- Kurze Formulare und Dialoge ohne relevanten Scrollweg bleiben bei einer einzelnen Abschlusszone.

Damit ist das Muster eine Eigenschaft langer Bearbeitungsflächen und keine Sonderregel für Content-Plugins.

## Kanonisches Standardmuster: Fokussierte Erstellungs-/Bearbeitungsseite

Das primäre Zielbild für neue Detailseiten ist eine routbare, fokussierte Arbeitsseite mit genau einem dominanten Arbeitsauftrag.

Als Referenz für dieses Muster dienen im Waste-Management-Modul vor allem:

- `Abfallart anlegen`
- `Tour anlegen`

Diese Referenzen sind deshalb geeignet, weil sie ohne zusätzliche Verwaltungsumwege direkt auf die eigentliche Bearbeitungsaufgabe führen.

### Verbindliche Reihenfolge

1. Breadcrumbs
2. `H1` mit Modusbezug
3. kurze Beschreibung in einem Satz
4. zentrale Arbeitsfläche
5. logisch gruppierte Felder oder Sektionen
6. optionale Inline-Hinweise oder Fehlerzusammenfassung
7. eindeutige Abschlusszone mit zustandsabhängiger Sekundäraktion und Primäraktion. Bei langen Bearbeitungsflächen steht dieselbe Primäraktion zusätzlich im Seitenkopf.

### Zielbild

Die Seite soll im Erstblick folgende Fragen beantworten:

- Was wird hier erstellt oder bearbeitet?
- Welche Eingaben sind dafür jetzt relevant?
- Wie wird die Bearbeitung abgeschlossen oder abgebrochen?

Alles, was diese drei Fragen nicht unterstützt, wird im Standardfall nicht in den Erstaufbau aufgenommen.

### Seitenkopf

Der Kopf der fokussierten Erstellungs-/Bearbeitungsseite enthält:

- einen Modus-orientierten Titel, zum Beispiel `Abfallart anlegen` oder `Tour bearbeiten`
- genau einen kurzen Beschreibungssatz
- keine konkurrierenden Nebenaktionen auf derselben visuellen Ebene, wenn diese nicht zum Abschluss der Hauptaufgabe gehören

Regeln:

- Der Titel benennt Aufgabe und Fachobjekt.
- Die Beschreibung erklärt Zweck und fachlichen Rahmen knapp, ohne Bedienungsanweisung zu werden.
- Zusätzliche Status- oder Diagnoseblöcke werden im Default nicht im Kopfbereich platziert.

### Zentrale Arbeitsfläche

Unterhalb des Kopfbereichs folgt genau eine primäre Arbeitsfläche. Sie enthält das Formular oder den fachlichen Bearbeitungsinhalt in klaren Gruppen.

Regeln:

- Die Arbeitsfläche ist visuell ruhig und vom Seitenrahmen klar abgesetzt.
- Felder werden nach fachlicher Nähe gruppiert, nicht nach Datenbankschema oder API-Form.
- Pflichtfelder, Hilfetexte und Validierungsfehler sind direkt am Feld erkennbar.
- Eine Fehlerzusammenfassung am Anfang der Arbeitsfläche ist sinnvoll, wenn mehrere Felder gleichzeitig fehlschlagen können.

### Abschlusszone

Am Ende der Arbeitsfläche liegt die Abschlusszone mit den entscheidenden Handlungen.

Regeln:

- Die Sekundäraktion steht vor der Primäraktion. Auf Detailseiten heißt sie bei unverändertem Stand `Zurück` und bei ungesicherten Änderungen `Abbrechen`.
- Die Primäraktion benennt den Abschluss konkret, zum Beispiel `Anlegen`, `Speichern` oder `Änderungen übernehmen`.
- Zusätzliche destruktive oder diagnostische Aktionen gehören nicht in dieselbe Abschlusszone, solange sie nicht Teil des Hauptflows sind.

### Nicht Teil des Default-Musters

Die fokussierte Erstellungs-/Bearbeitungsseite verzichtet im Standardfall auf:

- komplexe Ressourcen-Header
- mehrstufige Tab-Navigation
- parallele Cockpit-, Diagnose- oder Audit-Bereiche
- mehrere gleichgewichtete Aktionsgruppen im Kopf

Solche Elemente werden erst ergänzt, wenn die fachliche Aufgabe ohne sie nicht mehr angemessen abbildbar ist.

### Kopfbereich

Der Kopfbereich der Seite beschreibt die aktuelle Aufgabe, nicht nur die Ressource. Er beantwortet die Frage, was die Nutzerin oder der Nutzer hier tun kann.

- Der Seitentitel benennt den Modus, zum Beispiel `Account bearbeiten`, `Rolle ansehen` oder `Bestimmung prüfen`.
- Die Beschreibung erklärt den fachlichen Umfang in einem Satz.
- Die Primäraktion steht rechts oben und bleibt unabhängig vom Scrollstand des Formulars leicht auffindbar, sofern das Layout dies zulässt.
- Speichern, Veröffentlichen, Einladen oder Erstellen sind typische Primäraktionen.
- Abbrechen, Zurück, Exportieren, Synchronisieren oder Deaktivieren sind keine Primäraktionen, wenn gleichzeitig ein fachlicher Abschluss wie Speichern möglich ist.
- Eine explizite Rücknavigation ist sinnvoll, wenn Detailseiten aus Tabellen oder Suchergebnissen geöffnet werden.

### Ressourcen-Header

Detailseiten mit stabiler Ressourcenidentität zeigen vor dem Arbeitsbereich eine kompakte Zusammenfassung der Ressource.

Der Ressourcen-Header enthält nach Möglichkeit:

- Avatar, Icon oder Ressourcentyp-Indikator
- fachlichen Anzeigenamen oder stabile Fallback-ID
- Status-Badge
- wichtigste Klassifikation, Rolle, Typ oder Kategorie
- ein bis drei zentrale Metadaten, zum Beispiel E-Mail, Organisation, letzte Aktivität, Quelle oder Version

Der Ressourcen-Header ist kein Formularersatz. Bearbeitbare Felder werden im Arbeitsbereich gepflegt; der Header zeigt den aktuellen Zustand als Orientierung.

### Identität und Status

- Der Titel zeigt den fachlichen Anzeigenamen. Wenn kein Anzeigename existiert, wird eine stabile technische ID angezeigt.
- Statuswerte verwenden konsistente Badges und dieselben Benennungen wie Übersichtsseiten.
- Kritische Zustände wie deaktiviert, gesperrt, nicht synchronisiert oder fehlerhaft müssen im Kopfbereich sichtbar sein.
- Metadaten wie Erstellungsdatum, letzte Änderung, Quelle oder Mandant werden kompakt und scannbar dargestellt.
- Rollen-, Typ- oder Kategorie-Badges müssen visuell schwächer gewichtet sein als kritische Status-Badges.
- Lange Namen, E-Mail-Adressen, IDs und Organisationsnamen müssen umbrechen oder gekürzt werden, ohne relevante Identität zu verlieren.

### Detailnavigation

Der Breadcrumb zur Übersicht stellt den vorherigen Listen- und Reiterkontext wieder her. Beim direkten Aufruf ohne vorherigen Listenkontext öffnet er die Standardübersicht. [Leitlinien zum Listenkontext](./studio-list-page-standard.md#filter-und-suche)

#### Vom Datensatz in der Liste zur Detailseite und zurück

Dieses Pattern passt, wenn jemand einen einzelnen Datensatz prüfen oder bearbeiten will und dafür eine eigene Arbeitsfläche braucht. Ein Beispiel ist die Versandhistorie eines E-Mail-Abos.

1. In der Liste führt der Link am Datensatz zur Detailseite. Ein direkter Aufruf oder Neuladen öffnet dieselbe Detailseite.
2. Beim Bearbeiten bleibt der Datensatz erkennbar. Erfolgreiches Speichern bestätigt die Änderung auf derselben Detailseite und im selben Reiter. Bei einem Fehler bleiben die Eingaben erhalten.
3. Der Breadcrumb führt zur zugehörigen Liste. Beim Rückweg bleiben Filter, Sortierung und Seite erhalten. Ist der ursprüngliche Eintrag noch sichtbar, erhält sein Link den Tastaturfokus.

Bei ungesicherten Änderungen steht `Abbrechen` anstelle von `Zurück`. Soll die Seite mit ungesicherten Änderungen verlassen werden, schützt eine Rückfrage die Eingaben. Wer direkt auf der Detailseite einsteigt, gelangt über den Breadcrumb zur Standardübersicht. [Bearbeitung](#bearbeitung) · [Listenkontext](./studio-list-page-standard.md#filter-und-suche)

Tabs sind auf Detailseiten erlaubt, wenn sie gleichrangige fachliche Bereiche derselben Ressource trennen. Sie dürfen nicht genutzt werden, um einen langen ungeordneten Inhalt künstlich aufzuteilen.

Geeignete Tab-Bereiche sind zum Beispiel:

- Stammdaten oder persönliche Daten
- Verwaltung
- Berechtigungen oder Freigabe
- Beziehungen und Zuordnungen
- Synchronisation oder Diagnose
- Historie oder Audit

Tabs müssen typisiert über Search-Params abgebildet werden, wenn ihr Zustand teilbar, wiederherstellbar oder testrelevant ist. Der aktive Tab muss visuell eindeutig und per Tastatur erreichbar sein.

### Detailreiter, Tabpanels und fachliche Aktionsflächen

Jeder Detailreiter steuert genau ein zugeordnetes Tabpanel. Der aktive Reiter und sein Panel bilden eine visuelle und semantische Einheit. Die Reiterleiste steht unmittelbar vor dem Panel. Beide verwenden dieselbe Tab-ID für Auswahl und Zuordnung. Auf schmalen Ansichten kann eine Bereichsauswahl die Reiterleiste ersetzen und zeigt weiterhin dasselbe zugeordnete Panel an.

Tab, Panelkopf und Aktionsflächen übernehmen unterschiedliche Aufgaben. Der Tab dient der Navigation, der Panelkopf der Orientierung und die Karte einer konkreten fachlichen Aufgabe. Wiederholt eine Kartenüberschrift nur die Panelüberschrift, genügt eine gemeinsame Bezeichnung für den Bereich.

Das Panel bildet den Rahmen für einen Fachbereich. Darin liegt mindestens eine fachliche Aktionsfläche. Mehrere eigenständige Aufgaben erhalten jeweils eine eigene Fläche. Jede Fläche hat eine erkennbare Aufgabe und hebt sich über eine Überschrift, Abstände und bei Bedarf semantischen Hintergrund oder Kontur vom Panelrahmen ab. Eine zusammenhängende Aufgabe bleibt innerhalb ihrer Aktionsfläche möglichst flach aufgebaut. Zwischenüberschriften, Abstände und bei Bedarf semantische Fieldsets gliedern die Felder auf derselben sichtbaren Ebene. Zusätzliche Cards, gerahmte Unterflächen oder aufklappbare Gruppen sind Ausnahmen für einen konkreten fachlichen Bedarf. Eine eigenständige Aufgabe erhält bei Bedarf eine gleichrangige Fläche direkt im Tabpanel.

Jedes Eingabefeld liegt innerhalb der zuständigen Aktionsfläche. Das gilt auch für Auswahllisten, Schalter und Rich-Text-Editoren. Labels, Hilfetexte, Feldfehler und zugehörige lokale Aktionen stehen bei denselben Eingaben. Der Panelkopf dient der Orientierung und kann bereichsweite Aktionen aufnehmen. Auf rein lesenden Reitern enthält die fachliche Fläche beispielsweise eine Historie oder eine Zusammenfassung.

Im Plugin **Statische Seiten** sind im Reiter **Inhalt** etwa die Variantenauswahl mit der Aktion zum Kopieren und die redaktionelle Bearbeitung im Editor zwei fachliche Aufgaben. Im Reiter **Verwaltung** gehören Inhaberschaft und Variantenverwaltung jeweils in eine eigene Fläche.

### Arbeitsbereich

Der aktive Detailbereich ist die zentrale Arbeitsfläche der Seite. Seine fachlichen Flächen sollen sich ruhig und gut scannbar in den Panelrahmen einfügen.

- Formularbasierte Bearbeitung kann eine getönte Arbeitsfläche nutzen, wenn sie Eingabefelder und Auswahlfelder besser hervortreten lässt.
- Die Tönung bleibt zurückhaltend und darf nicht mit Statusfarben konkurrieren.
- Eingabefelder, Labels, Hilfetexte, Pflichtkennzeichen und Fehlermeldungen müssen auf der Arbeitsfläche ausreichend Kontrast haben.
- Große Arbeitsflächen brauchen klare Abschnittsüberschriften, Abstände oder Trennungen, damit der Inhalt nicht als unstrukturierter Block wirkt.
- Rein lesende Detailbereiche können auf eine getönte Arbeitsfläche verzichten und stattdessen mit Abschnitten, Definition Lists oder Tabellen arbeiten.

### Bearbeitung

- Detailseiten trennen Lesen, Bearbeiten und gefährliche Aktionen klar.
- Inline-Bearbeitung ist nur für kurze, risikoarme Felder vorgesehen.
- Umfangreiche Bearbeitung nutzt Formularsektionen oder eigene Bearbeitungsrouten.
- Destruktive Aktionen benötigen eine Bestätigung und eine klare Beschreibung der Auswirkung.
- Nach erfolgreichem Speichern bleiben der Datensatz und der aktive Reiter geöffnet. Der Erfolg wird in der aktuellen Maske sichtbar bestätigt. Bei Neuanlagen über den One-Pager eines Standard-Inhaltstyps öffnet sich die zugehörige Standard-Detailseite. Eigenständige Verwaltungsformulare zeigen den Abschluss in derselben Maske und bieten gegebenenfalls einen Link zur Detailseite. [Speicherfeedback](./studio-save-feedback.md)
- Pflichtfelder werden visuell und semantisch erkennbar markiert.
- Validierungsfehler stehen am Feld und zusätzlich in einer zusammenfassenden Meldung, wenn mehrere Fehler auftreten.
- `Abbrechen` bietet `Weiter bearbeiten` und `Änderungen verwerfen` an. Nach bestätigtem Verwerfen bleibt bei einem bestehenden Datensatz die Detailseite mit dem zuletzt gespeicherten Stand geöffnet.
- Breadcrumbs und Seitenleiste bleiben bei ungesicherten Änderungen bedienbar. Beim Verlassen schützt derselbe Navigationsschutz die Eingaben, auch bei Browser-Zurück. Beim Neuladen oder Schließen des Browser-Tabs greift der native Browserhinweis.
- Speichern darf erst erfolgreich wirken, wenn serverseitige Validierung und Persistenz abgeschlossen sind.
- Bei einem Speicherfehler bleiben die Eingaben erhalten. Die Fehlermeldung erklärt den nächsten möglichen Schritt.
- Nach erfolgreichem Speichern wird der Ressourcen-Header aktualisiert, wenn sich dort angezeigte Werte geändert haben.
- Wenn Speichern, Veröffentlichen und Archivieren unterschiedliche Wirkungen haben, erhalten sie eigene, eindeutige Beschriftungen. Vor dem Auslösen ist erkennbar, ob etwa ein Beitrag als Entwurf gespeichert, sofort veröffentlicht, für später geplant oder archiviert wird.

#### Änderungen speichern oder verwerfen

Dieses Pattern passt zu einer Detailseite, auf der Änderungen zunächst im Formular bleiben und bewusst gespeichert werden. Ein Beispiel ist das Bearbeiten des Titels einer bestehenden Nachricht.

1. Beim ersten Bearbeiten sind die ungesicherten Änderungen erkennbar. Die Aktion `Zurück` wechselt zu `Abbrechen`.
2. `Speichern` zeigt den laufenden Vorgang an und verhindert eine Doppelauslösung. Nach bestätigtem Erfolg bleibt derselbe Datensatz im selben Reiter geöffnet. Der angezeigte Stand und die Bestätigung entsprechen dem gespeicherten Ergebnis.
3. `Abbrechen` bietet `Weiter bearbeiten` und `Änderungen verwerfen` an. Beim Weiterbearbeiten bleiben die Eingaben erhalten. Nach dem Verwerfen zeigt die Detailseite wieder den gespeicherten Stand. Der Breadcrumb führt zur Liste und löst beim Verlassen mit ungesicherten Änderungen dieselbe Rückfrage aus.

Bei einem Fehler bleiben die Eingaben sichtbar und Studio erklärt den nächsten möglichen Schritt. Ist das Ergebnis unklar oder ein Folgeschritt fehlgeschlagen, zeigt Studio den tatsächlichen Stand und bietet nur eine fachlich sichere Wiederholung an. [Speicherfeedback und sichere Wiederholung](./studio-save-feedback.md#sichere-retries-und-partielle-ergebnisse)

#### Vorschauen, freigeben und veröffentlichen

Dieses Pattern passt zu Inhalten, die redaktionell geprüft und anschließend in einer App, auf einer Website oder auf einem anderen Kanal sichtbar werden. Welche Schritte zur Verfügung stehen, richtet sich nach Inhaltstyp, Berechtigung und tatsächlichem Veröffentlichungsweg.

1. **Vorschau öffnen.** Die Vorschau zeigt, welchen Stand und welchen Zielkanal sie darstellt. Stehen mehrere Kanäle oder Varianten zur Verfügung, ist die gewählte Variante sichtbar. Die Rückkehr führt zur selben Bearbeitung und erhält die Eingaben.
2. **Zur Freigabe übergeben.** Bietet der Inhaltstyp eine Freigabe an, zeigt Studio den eingereichten Stand, den Freigabestatus und den nächsten Schritt. Bei einer Rückgabe bleiben Inhalt und Rückmeldung zusammen auffindbar. Wird der Inhalt nach der Freigabe geändert, ist erkennbar, auf welchen Stand sich die Freigabe bezieht.
3. **Veröffentlichen.** Vor dem Abschluss benennt Studio die Wirkung der Aktion und, bei einer Terminierung, Zeitpunkt und Zeitzone. Danach bleibt auf der Detailseite erkennbar, ob der Inhalt als Entwurf gespeichert, zur Veröffentlichung eingeplant oder veröffentlicht ist. Bei einem Fehler bleiben der bearbeitete Stand und der bisher bestätigte Veröffentlichungszustand sichtbar.

News liefert das Beispiel für Entwurf, sofortige Veröffentlichung und Terminierung. Revisionsgebundene Vorschau, weitere Freigaberollen und Zurücknahme sind gesondert zu klärende Produktfunktionen. [Dokumentierter Umfang für News](../../openspec/changes/align-studio-ui-design-system/design.md#geplante-konflikt--und-veröffentlichungsabschnitte)

### Sektionen

Detailseiten ordnen Inhalte nach fachlicher Relevanz:

1. Zusammenfassung und Status
2. Stammdaten
3. Beziehungen und Zuordnungen
4. Berechtigungen oder Wirksicht
5. Synchronisation, technische Metadaten oder Diagnose
6. Historie oder Audit

Nicht jede Detailseite muss alle Sektionen anzeigen. Fehlende Sektionen werden nicht als leere Platzhalter gerendert.

### Formularraster

Formularbereiche verwenden ein konsistentes Raster:

- Auf Desktop bevorzugt zwei Spalten für kurze bis mittlere Felder.
- Felder mit langen Inhalten, Adressen, Beschreibungen oder mehrzeiligen Eingaben dürfen volle Breite nutzen.
- Zusammengehörige Felder stehen räumlich nah beieinander.
- Feldlabels stehen dauerhaft sichtbar am Feld und verschwinden nicht nur als Placeholder.
- Hilfetexte erklären fachliche Einschränkungen, nicht offensichtliche Bedienung.
- Auf Mobile wird das Raster einspaltig.

Abstände zwischen Feldern gehören an den tatsächlichen Layout-Container,
bevorzugt `StudioFieldGroup` mit 16 px (`gap-4`). Ein semantisches `fieldset`
bleibt für Disabled und Gruppierung erhalten; das Raster liegt darin oder am
`fieldset` selbst. Schreibschutz wird nativ über `fieldset disabled` vermittelt;
`aria-readonly` ist am `form` nicht zulässig. `space-y-*` am äußeren Formular erreicht keine Felder, die
unter einem zusätzlichen `fieldset` mit `display: contents` verschachtelt sind.
Labels behalten ihre Layoutposition; dauerhafte Translate-Animationen an
normalen Feldbeschriftungen sind ungeeignet. Die Browserprüfung der
Organisationsstammdaten misst deshalb die tatsächlichen Feldabstände auf schmalen und breiten Ansichten.

### Eingabe- und Bearbeitungselemente

Detailseiten verwenden ein konsistentes Inventar an Eingabe- und Bearbeitungselementen. Die konkrete Auswahl richtet sich nach Datentyp, Eingaberisiko und Bearbeitungshäufigkeit; Controls dürfen nicht nur aus optischen Gründen gegeneinander ausgetauscht werden.

Alle Standard-Controls werden bevorzugt aus shadcn/ui komponiert. Dazu gehören insbesondere `Input`, `Textarea`, `Select`, `Checkbox`, `Button`, `Badge`, `Tabs`, `Dialog`, `AlertDialog`, `Alert`, `Card` und `Collapsible`. Wenn weitere shadcn/ui-Primitives benötigt werden, zum Beispiel `RadioGroup`, `Slider`, `Calendar`, `Popover`, `Accordion`, `DropdownMenu`, `Tooltip`, `Command`, `Separator`, `Skeleton` oder `Progress`, werden sie gezielt ergänzt statt lokal neu erfunden.

#### Text und Zahlen

- Einzeilige Textfelder werden für kurze, klar begrenzte Inhalte verwendet.
- Mehrzeilige Textfelder werden für längere Freitexte und Beschreibungen verwendet.
- Rich-Text-Editoren werden nur eingesetzt, wenn Formatierung fachlich erforderlich ist.
- Zahlenfelder verwenden numerische Eingabetypen und validieren Min-, Max- und Schrittweiten serverseitig.
- E-Mail, Telefon, URL und Passwort nutzen spezialisierte Feldtypen mit passender Tastatur, Validierung und optionalen Feldaktionen.
- Passwortfelder brauchen eine Anzeigen-/Verbergen-Aktion mit zugänglichem Namen.

#### Auswahlfelder

- Checkboxen werden für unabhängige Ja/Nein-Entscheidungen verwendet.
- Radio-Gruppen werden für wenige gegenseitig ausschließende Optionen verwendet.
- Select- oder Combobox-Felder werden für längere Optionslisten verwendet.
- Multi-Select wird verwendet, wenn mehrere Werte aus einer größeren Menge gewählt werden können.
- Studio und Plugins verwenden die Auswahlkomponenten aus `@sva/studio-ui-react`. Bei lokalen Listen erscheint das Suchfeld ab sechs sichtbaren Optionen. Serverseitige Suche bleibt auch bei wenigen aktuellen Treffern verfügbar.
- Bei Mehrfachauswahl schaltet die ganze Optionszeile den Eintrag um. Die Auswahl bleibt geöffnet, damit weitere Einträge gewählt werden können.
- Checkbox-Gruppen werden verwendet, wenn alle Optionen gleichzeitig sichtbar sein sollen.
- Pflichtauswahlen müssen einen klaren Leerzustand und eine validierbare Auswahl besitzen.

#### Datum, Zeit und Bereiche

- Datums- und Zeitfelder verwenden spezialisierte Picker oder Eingaben mit klarer Formatierung.
- Gespeicherte Datums- und Zeitwerte müssen Zeitzonen- und Locale-Anforderungen der jeweiligen Domäne berücksichtigen.
- Wenn eine Redaktionsdomäne mit einer festen Fachzeitzone arbeitet, müssen Anzeige und `datetime-local`-Konvertierung explizit auf diese Zeitzone festgelegt werden; im Studio ist dies für redaktionelle Zeitstempel `Europe/Berlin`, technische Logs und Audit-Exporte bleiben UTC/ISO.
- Slider werden nur für grobe, explorative Werte verwendet, nicht für präzise Pflichtwerte.
- Bereichsslider zeigen immer aktuellen Wert, Minimalwert und Maximalwert sichtbar an.
- Für präzise Bereichswerte muss zusätzlich eine direkte numerische Eingabe möglich sein, wenn Genauigkeit fachlich relevant ist.

#### Medien und Spezialfelder

- Datei-Uploads zeigen erlaubte Formate, Größenbeschränkungen und Upload-Zustand vor der Auswahl sichtbar an.
- Drag-and-Drop darf Click-to-Upload nicht ersetzen.
- Medienauswahl und neuer Upload werden als gleichrangige, klar benannte Optionen dargestellt.
- Farbwerte zeigen sowohl eine Farbvorschau als auch den editierbaren Wert, zum Beispiel als Hex-Code.
- Icon-Auswahl zeigt ausgewähltes Icon, zugänglichen Namen und eine klare Auswahlaktion.
- Bewertungsfelder werden nur für echte Bewertungsdomänen eingesetzt und müssen Tastaturbedienung unterstützen.

Spezialelemente wie Rich-Text-Editor, Datei-Upload, Medienverwaltung, Farbauswahl, Icon-Auswahl, Bewertung und Geo-Auswahl werden als Studio-Komponenten gekapselt. Sie verwenden shadcn/ui für Buttons, Dialoge, Popover, Menüs, Alerts, Badges und Formularzustände, dürfen aber domänenspezifische Logik oder externe Fachbibliotheken enthalten.

Der gemeinsame Rich-Text-Editor nutzt im Browser DOMPurify und auf dem Server `sanitize-html`. Beide Adapter beziehen Tags und erlaubte URL-Schemata aus `@sva/core/rich-text-html-policy`; dadurch bleibt die Policy zentral, während Node-only-Abhängigkeiten nicht in den Browser-Build gelangen. Der Server-Sanitizer ist ausschließlich über `@sva/core/rich-text-html` verfügbar und wird nicht aus dem allgemeinen Core-Einstieg exportiert.

TipTap bleibt die interne Bearbeitungs-Engine des gemeinsamen Rich-Text-Editors. Die Studio-Komponente stellt eine kompakte, gruppierte Werkzeugleiste sowie den Wechsel zwischen WYSIWYG- und HTML-Ansicht bereit. Der Wechsel erfolgt über einen rechts am Ende der Werkzeugleiste platzierten Code-Icon-Button; dessen aktiver Zustand kennzeichnet die HTML-Ansicht. Inhaltsstile werden direkt auf die TipTap-Editorfläche begrenzt, damit Überschriften, Listen, Zitate und Links im WYSIWYG-Modus sichtbar unterscheidbar sind, ohne die gespeicherte HTML-Struktur oder die Sanitizer-Policy zu verändern.

#### Feldaufbau

Jedes Formularfeld besteht aus:

- dauerhaft sichtbarem Label
- optionalem Pflichtkennzeichen
- Eingabe- oder Auswahl-Control
- optionalem Hilfetext
- optionaler Feldaktion, zum Beispiel Anzeigen, Auswählen oder Hochladen
- Validierungs- oder Fehlermeldung am Feld

Hilfetexte stehen unter dem Feld und erklären Format, Einschränkung oder fachliche Wirkung. Info-Icons sind ergänzend erlaubt, dürfen aber keinen notwendigen Pflichtkontext verstecken.

### Struktur- und Gruppierungselemente

Formulare werden über fachliche Gruppen organisiert, nicht über technische Komponentenlisten.

Bei Create-Onepagern liegen alle Formularfelder auf einer Card mit `bg-card`, auch Titel und Principal-Auswahl. Breadcrumbs, Seitenüberschrift und Seitenbeschreibung bleiben außerhalb. Cards erhalten 16 px Innenabstand auf schmalen und 24 px auf breiten Ansichten (`p-4 sm:p-6`), aufeinanderfolgende Formularbereiche 24 px Abstand (`space-y-6`). Aufklappbare Abschnitte behalten den Card-Hintergrund auch im geöffneten Zustand. Die fixierte Aktionsleiste verwendet ebenfalls `bg-card`. Innerhalb eines Fachabschnitts bilden eingebettete Detail-Cards und Aufklappbereiche keine zweite sichtbare Card-Ebene. Inhaltsplugins verwenden hierfür die öffentliche `StudioDetailCard`; die bestehende Create-Seitenvorlage besitzt die Darstellung eingebetteter Abschnitte. Auch Gutscheine und generische Inhalte verwenden die gemeinsame Seitenvorlage mit genau einer fixierten Speichern-Aktion.

Zusammenfassungen folgen einer redaktionellen Aufgabe und erhalten die Feldreihenfolge: Bei Nachrichten gehört die Principal-Auswahl zur Veröffentlichung, bei Veranstaltungen die Wiederholung zu den Terminen, bei Projekten Titel/Kurzbeschreibung/Volltext zum Inhalt, bei generischen Inhalten Publikationsdatum und Sichtbarkeit zur Veröffentlichung sowie bei Kacheln Sprache/Sortierung/Veröffentlichungszeitpunkt/Sichtbarkeit zu den Einstellungen. Medien, Kategorien, Kontakte, Preise und andere eigenständige optionale Aufgaben bleiben getrennt.

- Fieldsets gruppieren eng zusammengehörige Felder.
- Akkordeons sind für selten bearbeitete oder optionale Bereiche erlaubt, aber nicht für Pflichtinformationen, die vor dem Speichern geprüft werden müssen.
- Innerhalb fachlicher Aktionsflächen gilt die [flache Gliederung des Detailseiten-Musters](#detailreiter-tabpanels-und-fachliche-aktionsflächen). Fachlich begründete Unterbereiche brauchen eine klare Überschrift.
- Große Formulare müssen in scanbare Abschnitte mit Zwischenüberschriften, Abstand und optionaler Sektionsbeschreibung gegliedert werden.
- Zusammenklappbare Bereiche behalten ihren Fehlerzustand sichtbar, auch wenn sie geschlossen sind.

### Aktionen

Detailseiten unterscheiden drei Aktionsebenen:

- **Primäraktion**: fachlicher Abschluss der Seite, zum Beispiel `Speichern`, `Veröffentlichen` oder `Einladung senden`.
- **Sekundäraktionen**: unterstützende Handlungen, zum Beispiel `Synchronisieren`, `Exportieren`, `Verlauf anzeigen` oder `Einladung erneut senden`.
- **Destruktive Aktionen**: risikobehaftete Handlungen, zum Beispiel `Deaktivieren`, `Löschen` oder `Zugriff entziehen`.

Sekundäraktionen stehen in einer kompakten Button-Gruppe oder in einem Aktionsmenü. Destruktive Aktionen stehen nicht direkt neben der Primäraktion, außer eine fachliche Prüfung zeigt, dass sie häufig und sicher erforderlich sind. Jede destruktive Aktion benötigt eine Bestätigung mit konkreter Auswirkung.

Die wichtigste Aktion bleibt direkt sichtbar. Dialoge eignen sich für kurze, klar begrenzte Aufgaben oder Bestätigungen. `Schließen` beendet die Anzeige, `Abbrechen` die laufende Bearbeitung. `Änderungen verwerfen` benennt den Verlust von Eingaben ausdrücklich.

Eine reguläre Bestätigung verwendet `primary`. Bei Löschung, Verlust ungespeicherter Eingaben oder Entzug eines Zugriffs kennzeichnet `destructive` die Bestätigung. Erfolgreich abgeschlossene Aktionen erhalten bei Bedarf eine separate Erfolgsmeldung.

Eine Löschbestätigung benennt den betroffenen Datensatz und die konkrete Folge. Nach dem Löschen des geöffneten Datensatzes führt Studio in die zugehörige Liste zurück und stellt den bisherigen Listenkontext wieder her. Wo eine Wiederherstellung möglich ist, bietet Studio sie direkt an.

### Zustände

Detailseiten müssen folgende Zustände abdecken:

- Laden der Ressource
- Ressource nicht gefunden
- Zugriff verweigert
- Fehler beim Laden
- Fehler beim Speichern oder Ausführen einer Aktion
- leere fachliche Sektion, zum Beispiel keine Historie oder keine Zuordnungen
- schreibgeschützter Zustand bei fehlender Berechtigung oder gesperrter Ressource

Fehlerzustände zeigen, soweit verfügbar, sichere Diagnoseinformationen wie `requestId`, aber keine PII oder internen Provider-Details.

Bei länger laufenden Vorgängen zeigt Studio, ob sie gestartet wurden, noch laufen oder mit einem Ergebnis beendet sind. Das Ergebnis unterscheidet Erfolg, Teilerfolg und Fehler, soweit der Vorgang diese Zustände kennt. Wer zum Beispiel einen laufenden Import verlässt, kann ihn später über die zugehörige Vorgangshistorie oder das Monitoring wiederfinden.

## Gemeinsame Komponenten

Die gemeinsamen React-Bausteine liegen in `@sva/studio-ui-react`:

- `StudioPageHeader` für Titel, Beschreibung, Status, Metadaten und Aktionen
- `StudioOverviewPageTemplate` für Übersichtsseiten mit Toolbar- und Inhalts-Slots
- `StudioDetailPageTemplate` für Detailseiten mit Header-, Aktions- und Sektions-Slots
- `StudioResourceHeader` für Avatar oder Icon, Anzeigename, Status, Klassifikation und zentrale Metadaten
- `StudioDetailTabs` für typisierte Tab-Navigation innerhalb einer Ressource
- `StudioSection` für benannte Detailbereiche
- `StudioEditSurface` für getönte formularbasierte Arbeitsflächen
- `StudioStateBlock` für Loading, Empty, Error und Forbidden States
- `StudioActionMenu` für bestehende Gruppen sekundärer und destruktiver Aktionen
- `Card` mit Header, Titel, Beschreibung, Inhalt und Footer; keine lokale zweite Card-Basis
- `Radio` mit nativer Gruppen- und Formularsemantik, `StudioSwitch` für kontrollierte Schalter
- `SearchableSelect` für einfache Suchauswahl mit getrenntem aktivem und ausgewähltem Eintrag; `clearLabel` erhält das explizite Leeren optionaler Werte auch ohne Suchtreffer
- `Calendar` als gemeinsame DayPicker-Komposition für Datumsgitter, Fokus und Tastatur; fachliche Tourentermine und Ursprungsdaten bleiben im Plugin

`StudioActionMenu` bleibt im bisherigen öffentlichen Vertrag eine Button-Gruppe.
Ein einzelner Befehl wird direkt als Button gezeigt. Ein echtes Popup-Menü
benötigt einen expliziten Triggernamen und darf bestehende freie Aktions-Slots
nicht stillschweigend ersetzen; der Figma-/Code-Abgleich ist noch offen.

In durchsuchbaren Einfachauswahlen passt sich die Optionsliste dem verfügbaren
Platz an und lässt sich bis zur letzten Option scrollen. Das Suchfeld und eine
vorhandene Aktion zum Leeren der Auswahl bleiben dabei erreichbar.

Basis-Eingaben und Selects besitzen mindestens 44 px Höhe. Die Radio-Bedienfläche
ist 44 × 44 px bei kleinerem sichtbarem Indikator; Namen, Werte und Gruppen gehören
weiter zum nativen Input. Zugehörige Labels enthalten gültigen Text-/Span-Inhalt,
Hilfe und Fehler bleiben über IDs referenziert. Fachliche Fehlerregeln und ein
zuständiger Formular-State bleiben beim Verbraucher.

Die Komponenten dürfen keine fachliche Datenbeschaffung enthalten. Sie nehmen gerenderte Inhalte, Statusinformationen und Aktionen über Props oder Slots entgegen.
Studio-Komponenten sind Wrapper auf Design-System- und shadcn/ui-Basis. Sie dürfen Styling, Layout, Accessibility-Verhalten und Zustandsdarstellung vereinheitlichen, aber keine parallelen Basis-Controls mit eigener visueller Sprache einführen.

## Responsive Verhalten

- Auf Desktop stehen Inhalt und Aktionen dicht, aber nicht überladen.
- Auf Tablet bleiben Header, Toolbar und Hauptinhalt untereinander stabil nutzbar.
- Auf Mobile werden Tabellen zu Kartenansichten oder responsiven Listen.
- Primäraktionen bleiben erreichbar, ohne den Titelbereich zu überdecken.
- Lange Namen, IDs und E-Mail-Adressen umbrechen kontrolliert und sprengen keine Container.
- Getönte Editierflächen behalten auch auf Mobile ausreichend Innenabstand und eine klare Abgrenzung zwischen Formularsektionen.

## Accessibility und Tastaturbedienung

- Überschriften folgen einer logischen Hierarchie.
- Interaktive Zeilen oder Karten haben sichtbare Fokuszustände.
- Icon-only-Aktionen erhalten zugängliche Namen und Tooltips.
- Status darf nicht ausschließlich über Farbe vermittelt werden.
- Dialoge, Menüs und Bestätigungen sind per Tastatur vollständig bedienbar.
- Fehler- und Ladezustände werden für Assistive Technologies verständlich angekündigt.

## Ergänzende Web-Interaktionsleitlinien

- **Fokus und Bedienung:** Fixierte Kopf- und Aktionsleisten lassen das fokussierte Element sichtbar. Beim Schließen eines Dialogs kehrt der Fokus zum Auslöser zurück, sofern er noch verfügbar ist. Für Gesten und Ziehen gibt es eine bedienbare Alternative per Tastatur und einfachem Klick oder Tippen.
- **Formulare:** Eingaben haben sichtbare, zugeordnete Beschriftungen sowie passende Eingabetypen und Autofill-Angaben. Einfügen bleibt möglich. Nach einem ungültigen Speicherversuch führt der Fokus zum ersten fehlerhaften Feld. Während der Anfrage bleibt der Speichervorgang erkennbar und eine erneute Auslösung ist gesperrt.
- **Rückmeldung:** Meldungen benennen das konkrete Ergebnis und bei Fehlern den nächsten möglichen Schritt. Asynchrone Statusmeldungen sind auch für Screenreader wahrnehmbar und verschieben den Fokus nicht. Aktionsbeschriftungen benennen, was ausgelöst wird, etwa `Tour speichern`.
- **Inhalt und Layout:** Browser-Zoom bleibt verfügbar. Lange Werte und Übersetzungen bleiben auch bei schmaler Ansicht zugänglich. Bilder reservieren ihre Fläche vor dem Laden und erhalten je nach Zweck einen aussagekräftigen oder leeren Alternativtext.
- **Sprache und Bewegung:** Datums-, Zeit- und Zahlenformate folgen der aktiven Sprache und dem fachlichen Zeitzonenkontext. Animationen respektieren die Einstellung für reduzierte Bewegung und lassen die Oberfläche währenddessen bedienbar.

Quelle für diese Ergänzungen sind die [Web Interface Guidelines von Vercel](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md).

## Berechtigungen und Sicherheit

- Bei Aktionen mit Folgen für eine App, Organisation oder einen Mandanten bleibt der betroffene Kontext sichtbar, auch in Bestätigungsdialogen.
- Bei vorhandenem Leserecht bleibt die Detailseite auch ohne Bearbeitungsrecht zugänglich. Ein schreibgeschützter Zustand erläutert den Grund, etwa fehlende Bearbeitungsrechte oder eine fachliche Sperre.
- Autorisierbare Aktionen verwenden fully-qualified Action-IDs im Format `<namespace>.<actionName>`.
- Nicht erlaubte Aktionen werden bevorzugt ausgeblendet; wenn Sichtbarkeit fachlich notwendig ist, werden sie deaktiviert und begründet.
- Fehlerdetails bleiben allowlist-basiert und dürfen keine PII oder internen Provider-Details offenlegen.
- Clientseitige Validierung verbessert die Bedienung, ersetzt aber keine serverseitige Validierung.

## Erster inhaltlicher Entwurf

### Übersichtsseite

```text
Breadcrumb

Titel                         Primäraktion
Beschreibung

Status/Kennzahlen, falls fachlich hilfreich

Toolbar: Suche | Filter | Ansicht | Sekundäraktionen

Tabelle/Liste/Karten
  - Auswahl nur bei Bulk-Aktionen
  - Hauptspalte führt zur Detailseite
  - Status und wichtigste Metadaten sind sichtbar
  - Aktionsspalte bleibt rechts

Pagination oder Lade-mehr-Bereich
```

Beispiel für Benutzer:

- Titel: `Benutzer`
- Beschreibung: `Benutzerkonten, Rollen und Zugriffsstatus verwalten.`
- Primäraktion: `Benutzer einladen`
- Kennzahlen: `Aktiv`, `Deaktiviert`, `Einladung offen`
- Toolbar: Suche nach Name oder E-Mail, Statusfilter, Rollenfilter
- Hauptinhalt: Tabelle mit Name, E-Mail, Status, Rollen, letzte Aktivität, Aktionen

### Detailseite

```text
Breadcrumb

Seitentitel
Beschreibung

Zentrale Arbeitsfläche
  Feldgruppe 1
  Feldgruppe 2
  Feldgruppe 3
  optionale Fehlerzusammenfassung oder Hinweistexte

Abschlusszone
  Zurück oder Abbrechen | Primäraktion
```

Beispiel für eine fokussierte Bearbeitungsseite:

- Seitentitel: `Abfallart anlegen`
- Beschreibung: `Erstellen Sie eine neue Fraktion für die weitere Touren- und Kalenderpflege.`
- Arbeitsfläche: Name, Übersetzungen, Farbe, Behältergröße, Beschreibung, Aktiv-Status
- Abschlusszone: `Abbrechen` und `Anlegen`

Beispiel für eine fokussierte Bearbeitungsseite mit komplexeren Feldern:

- Seitentitel: `Tour anlegen`
- Beschreibung: `Erstellen Sie die erste bearbeitbare Tour inklusive Fraktionen und Terminlogik.`
- Arbeitsfläche: fachliche Grunddaten, Zuordnung zu Fraktionen, Terminlogik
- Abschlusszone: `Abbrechen` und `Anlegen`

## Akzeptanzkriterien

- Neue Übersichts- und Detailseiten nutzen die definierte Seitenstruktur oder dokumentieren eine begründete Abweichung.
- Primär- und Sekundäraktionen stehen konsistent im Header oder in der Toolbar.
- Search-Params, Path-Params und Tabs sind typisiert.
- Alle sichtbaren Texte verwenden i18n-Keys.
- Empty, Loading, Error und Forbidden States sind pro Seite abgedeckt.
- Seiten erfüllen WCAG 2.1 AA und sind per Tastatur bedienbar.
- Betroffene Unit-, Type-, ESLint- und E2E-Tests werden für umgesetzte Seiten ergänzt oder angepasst.

## Offene Fragen

- Soll `StudioListPageTemplate` in `StudioOverviewPageTemplate` aufgehen oder als spezialisierte Tabellenvariante bestehen bleiben?
- Welche Kennzahlen sind auf Übersichtsseiten standardmäßig erlaubt, ohne zusätzliche Backend-Last zu erzeugen?
- Wie stark sollen Plugin-Seiten an denselben Detailseitenstandard gebunden werden?

## Sichere Wiederaufnahme im News-Piloten

Offene News-Create- und Detaileditoren nutzen den bestehenden Host-Leave-Guard.
Ein unklarer Save blockiert weitere Inhaltswrites, bis die ursprüngliche
Operation ausdrücklich geprüft wurde. Ein späteres Ergebnis quittiert keine
neueren Eingaben; Referenz-Retry wiederholt ausschließlich Medienreferenzen.
Bei Sessionverlust bleibt der Editor im selben Dokument, während die Anmeldung
in einem neuen Tab erfolgen kann. Wiederaufnahme prüft Konto, Instanz,
Organisation und aktuelle Freigaben; es folgt kein automatischer Save.

Dialogportale unter derselben Providergrenze übernehmen `suspended`. Gemeinsame
Dialoge pausieren ihre Fokus-/Modal-Effekte über React `Activity`, bewahren aber
lokalen Zustand. Die normale Formularquelle bleibt aktiv. Diese technische
Basis ersetzt die gesonderte fachliche Prüfung weiterer Plugins nicht. Ein
voller Browserneustart erhält keinen Entwurf, da dieser Abschnitt keine lokale
Draft-Persistenz einführt.

### Gemeinsame Plugin-Darstellung nach der Designmigration

Events, POI und Waste verwenden wie die übrigen Inhaltseditoren
`StudioDetailTabs`. Technische Vorladung und Panelerhalt gehören in diesen
Baustein; Fachzustand und URL bleiben im Plugin. `title: null` ist für einen
Panelkopf mit eigener fachlicher Überschrift vorgesehen. Die fachlichen
Aktionsflächen mit ihren Eingaben bleiben Teil desselben Panels.

Tatsächliche An/Aus-Einstellungen verwenden `StudioSwitch` mit stabilem
zugänglichem Namen, `checked` und `onCheckedChange`. Datensatzauswahl bleibt
Checkbox. Der Switch schreibt nicht selbst; Validierung, Pending-Sperren,
Speicherzeitpunkt und Fehlerrückmeldung bleiben Aufgabe des vorhandenen Owners.
Cards/Sections/Repeater verwenden semantische Flächen und Konturen; dynamische
Fraktionsfarben oder Fortschrittsbreiten sind weiter Inhaltswerte.
