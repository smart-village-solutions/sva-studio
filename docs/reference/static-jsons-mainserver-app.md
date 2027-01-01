# Static JSONs im SVA Mainserver und in der App

Stand: 15. November 2026. Diese Referenz beschreibt die untersuchten bestehenden Daten- und Verarbeitungspfade als Grundlage für weitere Studio-Arbeiten. Der Abschnitt zum gemeinsamen Abgleich verweist zusätzlich auf die bestätigte Architekturentscheidung; deren Umsetzung steht noch aus.

Die Erfassung und der anschließende statische Codeabgleich sind im Bericht zum lokalen SQLite-Strukturkatalog unter `docs/reports/2026-11-15-static-json-strukturkatalog.md` dokumentiert. Der Katalog erfasst beobachtete Pfade und Typen, dokumentiert einen statischen Erstabgleich für 7.435 Pfade und verzeichnet Pfade, die bisher nur im Code gefunden wurden. Vollständige Datenflussanalysen und Kontextprüfungen stehen noch aus.

## Untersuchungsstand und Quellen

Untersucht wurden der lokale Mainserver-Code, der lokale App-Code und der zuvor erstellte SQL-Dump der JSON-Einträge aus `static_contents`.

| Quelle | Lokaler Stand |
| --- | --- |
| Mainserver | Repository `smart-village-app-mainserver`, insbesondere Worktree `.worktrees/saas`, HEAD `b01aead122485848cd03ea774c12eb9fc3efdd28` |
| Mobile App und enthaltene Webversion | Repository `smart-village-app-app/smart-village-app-app`, HEAD `3e4e7711d15db1c78da3c03b1ad930bd2b35417f` |
| Datenbankprüfung | Planetary-Endpoint `sva`, Stack `saas-database`, Service `saas-database_mysql`, Datenbank `saas-sva-app` |

Die Aussagen zum Code beziehen sich auf die gelesenen lokalen Dateien; die Commit-IDs sind Orientierungspunkte und beweisen keine Übereinstimmung mit produktiv ausgelieferten Versionen. Es erfolgte keine App-Laufzeitprüfung. Die Untersuchung hat weder Code noch Produktivdaten verändert.

Der Export enthält 866 Einträge mit `data_type = 'json'` und rund 1,9 MB Inhalt. Er wurde als konsistenter InnoDB-Snapshot ohne Tabellensperren erstellt und lokal auf Gzip-Integrität, Abschlussmarkierung und INSERT-Anzahl geprüft. Diese Prüfung ist keine fachliche oder vollständige JSON-Schemavalidierung. Dump und Inhalte bleiben außerhalb des Repositorys.

## Fachliche Aufgaben

Static JSONs konfigurieren vorhandene App-Funktionen und liefern strukturierte Inhaltsbausteine. Einige werden zusätzlich unmittelbar vom Mainserver ausgewertet.

| Name oder Namensgruppe | Aufgabe und Verbraucher |
| --- | --- |
| `globalSettings` | Übergreifende Einstellungen für Navigation, Module, Startseitenabschnitte, Widgets, Filter und Design; Bereitstellung über den SettingsContext der App |
| `tabNavigation`, `navigation` | Tab- beziehungsweise Drawer-Navigation mit Bildschirmzuordnung, Parametern, Beschriftungen und Darstellung |
| `homeService`, weitere frei benannte Kachel-JSONs | Service-Kacheln mit Titel, Icon oder Bild, Zielroute und Bildschirmparametern |
| `<Name>Content` | Ergänzende Inhalte ober- und unterhalb einer Kachelseite, etwa `forAbove` und `forBelow` |
| `homeCarousel`, `homeDisturber`, `homeLiveTicker` | Startseiteninhalte wie Bilder, Hinweise, Lauftexte und Aktionen |
| `about`, `homeAbout` | Informations- und Navigationseinträge; der SaaS-Mainserver besitzt einen Rückfall von `about` auf `homeAbout` |
| `appIntroSlides` | Einführungsfolien mit Texten, Bildern und bekannten Aktionen |
| `mapSettings` | Kartenkonfiguration, unter anderem Marker, Cluster, Zoom und Filter; im Dump vorhanden und in der enthaltenen Webversion verarbeitet |
| `wasteTypes` | Eigenschaften und Bezeichnungen der Abfallarten; App-Darstellung sowie Mainserver-Erinnerungen und Kalenderexporte |
| `gtfsConfig` | Konfiguration der ÖPNV-Importe im Mainserver, unter anderem Feeds und Datenanbieter |
| `languages` | Sprachkonfiguration des Mainservers mit Rückfall auf Deutsch |
| `noticeboard-notify-creator`, `defectreport-notify-for-category`, `mailer-config` | Je nach Mailer App-Name, Mail-Fußtexte und weitere Mail-Einstellungen |

Die Liste beschreibt gelesene Verbraucher und beobachtete Strukturen. Sie ist kein vollständiger Katalog aller Namen oder unterstützten Schlüssel. Insbesondere erzeugt ein neuer JSON-Eintrag keinen neuen Bildschirmtyp: Der App-Code muss die angesprochene Funktion bereits unterstützen.

## Speicherung, Mandantenzuordnung und Vorlagen

`static_contents` speichert den Inhalt als Text in `content`. Weitere zentrale Felder sind `id`, `name`, `data_type`, `version`, `municipality_id` sowie die Zeitstempel. JSON und HTML teilen sich diese Tabelle.

Im SaaS-Modell ist der Name ohne Beachtung der Groß-/Kleinschreibung innerhalb von Version und Kommune eindeutig. `StaticContent` verwendet `MunicipalityScope`, der normale Modellabfragen auf die über `MunicipalityService` gesetzte Kommune begrenzt. Derselbe Name kann deshalb in mehreren Kommunen vorkommen. Direkte SQL-Abfragen umgehen diesen Rails-Scope; Zuordnungen dürfen beim Export oder bei späteren Änderungen nicht verloren gehen.

`default_static_contents` enthält systemweite Vorlagen mit Liquid-Platzhaltern. Beim Anlegen einer Kommune rendert `DefaultStaticContent::InstantiateService` daraus kommunenspezifische `StaticContent`-Datensätze. Dies ist eine Instanziierung; eine laufende Synchronisation bestehender Einträge mit später geänderten Vorlagen ist in diesem Pfad nicht vorgesehen. Die Vorlagen waren nicht Teil des JSON-Dumps aus `static_contents`.

Die Mainserver-Verwaltung bietet Bearbeitung über einen JSON-Editor und eine GraphQL-Mutation `createOrUpdateStaticContent`. Der gelesene Modellpfad erzwingt kein vollständiges fachliches JSON-Schema. Die konkreten Berechtigungs- und Schreibverträge wären vor einer Studio-Integration gesondert zu prüfen.

## Auslieferung über GraphQL und Versionsauswahl

Die App verwendet `publicJsonFile(name:, version:)`. Im gemeinsamen Abfragepfad sucht der Mainserver anhand von Datentyp, Name und aktuellem Kommunenkontext nach dem passenden Eintrag.

- Bei angegebener Version sucht die Auswahl die höchste gespeicherte Version, die kleiner oder gleich der angefragten Version ist; ersatzweise einen unversionierten Eintrag.
- Für versionsbezogene JSON-Antworten versucht der Mainserver, `content` in ein JSON-Objekt oder Array umzuwandeln. Bei einem Parserfehler bleibt der ursprüngliche Datensatz erhalten.
- Für ältere Clients ohne Versionsparameter sieht der Antwortpfad eine unveränderte String-Repräsentation des Inhalts vor.
- Fehlt ein passender Eintrag, ist für JSON ein leerer Inhalt mit dem Namen `not found` vorgesehen.

Diese Beschreibung des Auswahlpfads ist keine vollständige Prüfung aller Fehlerfälle, etwa ungültiger Versionsangaben.

### Bestand für Seiten und Navigation

Der SaaS-Stand `8c91fb93` unterstützt in `app/graphql/types/query_type.rb` die folgende Abfrage mit autorisiertem Verwaltungskontext. `staticContents` ohne Namensfilter umfasst die JSON-Dokumente des jeweiligen Mandanten. Der Resolver berücksichtigt die angeforderten Felder `content` und `revision`. Vor dem Einsatz am Zielsystem den Vertrag einschließlich Mandantentrennung prüfen.

```graphql
query NavigationInventory {
  staticContents {
    id
    name
    version
    updatedAt
    revision
    content
  }
}
```

Die vorhandene [Studio-Übersicht](../../packages/sva-mainserver/src/generated/static-content.ts) fragt nur Metadaten ab. Für die [geplante Bestandserkennung](../../openspec/changes/add-app-navigation-configuration/design.md#datenweg-im-studio) im gemeinsamen Service die zusätzlichen Felder gezielt anfordern. Den normalen Listenabruf schlank halten. Eine abgebrochene oder teilweise fehlgeschlagene Abfrage ist kein vollständiger Bestand. Unlesbare Inhalte einzeln kennzeichnen. Keine Rohdaten anderer Beiträge an die Oberfläche oder in Protokolle geben.

`staticContent(id: …)` liefert im selben Kontext den exakten Stand zum Bearbeiten und Rücklesen. `publicJsonFile` dient dem Vergleich mit der App-Wirkung. Nur wenn überhaupt kein Dokument namens `about` vorhanden ist, wird für die Anfrage `about` in `homeAbout` gesucht. Ein zu neues oder unlesbares `about` löst diesen Rückfall nicht aus.

Für Neuanlagen in 1d ermöglicht der geprüfte Mainserver `preserveName`. Der aktuelle Studio-Kopieraufruf setzt es noch nicht. Die Revisionsprüfung für ein einzelnes Inhaltsupdate sichert weder eine Löschung noch Änderungen an anderen Dokumenten ab.

## Verarbeitung in der mobilen App

### Laden und lokaler Zustand

`useStaticContent` ist der zentrale Hook. Er sendet den Namen und `appJson.expo.version` an GraphQL und liefert Daten, Ladezustand, Fehlerzustand und `refetch` an den Verbraucher zurück. Für JSON akzeptiert er grundsätzlich nicht leere Objekte oder Arrays; optional kann ein Verbraucher einen eigenen Parser übergeben.

Apollo verwendet einen über AsyncStorage persistierten Cache. Die Fetch-Policy hängt von Verbindung, Mainserver-Erreichbarkeit und dem gespeicherten Aktualisierungszeitpunkt ab:

| Zustand | Verhalten |
| --- | --- |
| Online, Server erreichbar, Aktualisierung fällig | `network-only` |
| Online, Server erreichbar, Aktualisierungszeitpunkt noch nicht erreicht | `cache-first` |
| Offline oder Server nicht erreichbar | `cache-only` |

Der Hook verwendet standardmäßig das Tagesintervall; der Helfer orientiert sich dabei am Tagesende. Dies ist kein automatisches Polling und keine garantierte maximale Aktualisierungsverzögerung. Manche Verbraucher überschreiben die Policy oder lösen `refetch` aus. Mehrere Startseitenbausteine abonnieren dafür das Ereignis `SVA_HOME_REFRESH`.

`globalSettings` wird gesondert beim App-Start geladen. Ausgangspunkt sind lokal gespeicherte Einstellungen beziehungsweise lokale Defaults. Serverdaten werden per Spread auf oberster Ebene darübergelegt und wieder gespeichert; dies ist kein rekursives Zusammenführen aller Unterstrukturen. Anschließend stellt der SettingsContext die Einstellungen bereit. Das Aktualisieren einzelner Startseitenbausteine bedeutet daher nicht automatisch, dass auch alle globalen Einstellungen neu geladen werden.

### Navigation und Darstellung

`MainTabNavigator` übersetzt `tabNavigation` in vorhandene oder dynamisch konfigurierte Tabs. `DrawerNavigator` verarbeitet `navigation`. Beide besitzen lokale Ausgangs- oder Ersatzkonfigurationen.

`ServiceTile` verwendet `routeName` und die Parameter des Eintrags beim Öffnen des Ziels. Diese Werte sind damit funktionale Verträge. Kachelseiten laden über `staticJsonName` weitere frei benannte JSONs nach. Die zusätzliche Quelle `<Name>Content` kann begleitende Inhalte liefern.

Bei aktivierter Personalisierung speichert die App Sichtbarkeit und Reihenfolge von Kacheln pro JSON-Name lokal. Die Zuordnung verwendet normalisierte Titel oder Accessibility-Beschriftungen. Eine serverseitige Änderung kann deshalb mit bereits gespeicherter Personalisierung zusammenwirken.

### Validierung und Fehlerverhalten

Die Prüfung unterscheidet sich je nach Verbraucher. Der zentrale Hook prüft keine vollständigen fachlichen Schemata für alle JSON-Typen. Einzelne Verbraucher bieten eigene Parser: `parseIntroSlides` prüft beispielsweise Einführungsfolien und filtert unbekannte Aktionen aus.

Fehlende oder nicht passende Inhalte können je nach Komponente zu ausgeblendeten Bereichen, Ersatzkonfigurationen oder Fehlerzuständen führen. Syntaktisch gültiges JSON allein beweist daher keine korrekte Darstellung oder Navigation.

## Enthaltene Webversion

Das Unterverzeichnis `webversion` nutzt dieselbe GraphQL-Quelle, verarbeitet die Inhalte jedoch mit eigenen API-Funktionen und Mappern. `parsePublicJsonContent` akzeptiert sowohl bereits strukturierte Daten als auch JSON-Strings und verwendet bei leeren oder nicht parsebaren Strings einen Ersatzwert.

Web-Routen und unterstützte Module werden eigens zugeordnet; die mobile Navigation wird nicht unverändert übernommen. Der GlobalSettingsProvider verwendet TanStack Query mit einer Stunde `staleTime` und 24 Stunden `gcTime`. Diese Werte sind Cache-Einstellungen und kein zugesichertes Pollingintervall.

## Bedeutung für weitere Studio-Arbeiten

- Änderungen müssen Kommune, JSON-Namen und Versionsvariante zusammen betrachten.
- JSON-Schlüssel, Routennamen und Parameter sind gegen die tatsächlich unterstützte App-Version zu prüfen.
- Die Auswahl eines passenden Versionseintrags und lokale Caches beeinflussen, welche Daten ein Client sieht.
- Globale Einstellungen, einzelne Inhaltsbausteine und lokale Personalisierung haben unterschiedliche Lebenszyklen.
- Mobile App und Webversion sind eigenständige Verbraucher mit teilweise unterschiedlicher Interpretation.
- Eine spätere Bearbeitungsfunktion benötigt Validierung pro unterstütztem JSON-Typ und einen geprüften Schreibvertrag. Daraus folgt hier noch kein festgelegter Implementierungsauftrag.

## Abgestimmte Studio-Menüstruktur und Plugin-Zuständigkeit

Für die geplante Bedienung unter **Anwendungen → App** gilt seit dem 1. Januar 2027 das [Fachkonzept für Seiten und Navigation](./app-seiten-und-navigation.md#1-wo-die-redaktion-arbeitet). Es ersetzt die Menüaufteilung vom 15. November 2026. Die folgende Zuordnung beschreibt die Planung. Die bereits umgesetzten Funktionen sind weiter unten gesondert dokumentiert.

| Menüpunkt | Zugeordnete Bereiche |
| --- | --- |
| Allgemein | Grundeinstellungen einschließlich Karte und Standort, Design, Suche und Filter, Profile, Sprachen, Texte, Übersetzungen und Analytics |
| Seiten & Navigation | Reiter Startseite des Startseitenplugins sowie Hauptnavigation und Navigationsseiten des Navigationsplugins |
| Module | Einstellungen der jeweiligen Fachmodule, beispielsweise Wetter und Veranstaltungen |

Der gemeinsame Einstieg ändert keine Berechtigungen. Das Navigationsplugin verantwortet `globalSettings.navigation`, das Startseitenplugin `globalSettings.homeScreenConfig` und die zugeordneten Standardwerte in `sections`. Für die Navigation und Startseite gilt eine gemeinsame Vorschauversion. Jede unabhängige Quelle wird mit ihrem tatsächlichen Gültigkeitsbereich einzeln geprüft, gespeichert und zurückgelesen. Für die Modulseiten gilt weiterhin die bestehende Auswahl je Datei.

Für **Nachrichten, Events, Orte, Gutschein, Stellenanzeigen und Baustellen** bestehen laut Nutzer bereits Studio-Plugins. Die spätere App-Konfiguration wird dem jeweils vorhandenen zuständigen Plugin zugeordnet; dafür werden keine parallelen App-Einstellungsplugins vorgesehen. Technische Plugin-IDs, konkrete Erweiterungspunkte und Implementierungsumfang sind damit noch nicht festgelegt.

Die Studio-Inhaltstypen **FAQ, Cockpit Cards und Projects** gibt es laut Nutzer in der App nicht. Sie werden deshalb keiner App-Modulkonfiguration zugeordnet. Insbesondere ist die bisherige analytische Gruppe Beteiligung beziehungsweise ein App-Bezeichner mit „Project“ im Namen kein Beleg für eine Zuordnung zum Studio-Inhaltstyp Projects.

Für die weitere Einordnung sind drei Dimensionen getrennt zu halten:

- **Fachliche Modulzugehörigkeit:** Welche App-Funktion betrifft ein Schlüssel?
- **Position im App-Menü:** Wo erreicht die Redaktion die Einstellung unter **Anwendungen → App**? Die Zuordnung folgt dem [Navigationsvertrag](../../openspec/changes/add-shared-app-configuration/specs/plugin-platform/spec.md). Abweichende Ortsangaben der Folge-Issues zu #2180 sind vor der Umsetzung anzugleichen.
- **Zuständiges Studio-Plugin:** Welches bestehende oder später zu implementierende Plugin verantwortet diesen Bereich?

Die 32 analytischen Module und Querschnittsbereiche des lokalen Katalogs werden nicht unverändert als 32 Menüeinträge oder neue Plugins übernommen. Diese Festlegung dokumentiert die spätere Bedienstruktur und Zuständigkeit; sie ist kein Auftrag, bereits jetzt Studio-Anbindung oder weitere technische Schichten anzulegen.

Die zugehörigen Plugin-Issues und der gemeinsame JSON-Abgleich sind inzwischen erfasst: [#2180 mit verlinkter Gesamtübersicht](https://github.com/smart-village-solutions/sva-studio/issues/2180). Der oben genannte Analysebericht dokumentiert die konkrete Zuordnung und die Feldmatrizen. Die Issue-Erfassung ersetzt keine Implementierung oder Produktivfreigabe.

## Bestätigte Zuständigkeit für den gemeinsamen Abgleich

Der Studio-Mainserver-Service führt den gemeinsamen JSON-Abgleich über den vorhandenen authentifizierten GraphQL-Pfad aus. Studio listet JSON-Dateien samt Varianten und lädt die ausdrücklich gewählte ID. Beim Speichern liest der Service die Variante frisch, prüft Feldänderungen und schreibt mit der erwarteten Mainserver-Revision. Ein eigener Abruf bestätigt das Ergebnis. Die Mainserver-Vertragsergänzungen sind unter [SVA-1787](https://tpwd.atlassian.net/browse/SVA-1787), [SVA-1788](https://tpwd.atlassian.net/browse/SVA-1788), [SVA-1789](https://tpwd.atlassian.net/browse/SVA-1789) und [SVA-1792](https://tpwd.atlassian.net/browse/SVA-1792) dokumentiert.

Die Zuständigkeit für den gemeinsamen Ablauf liegt in `@sva/sva-mainserver`. Studio prüft Mandantenkontext und die Rechte des App-Arbeitsbereichs. Beim Speichern werden nur die zulässigen Feldänderungen in das JSON eingespielt. Die Architekturentscheidung steht unter [Gemeinsamer Abgleich der App-Konfiguration](../architecture/08-cross-cutting-concepts.md#gemeinsamer-abgleich-der-app-konfiguration).

Der erste Editor stellt unter **Anwendungen → App → App-Konfiguration** die tatsächlichen Dateien und Varianten zur Auswahl. Für `globalSettings` bearbeitet er die alternative Standortwahl und die Zeilenzahl der Kacheltitel. Die gewählte ID steuert den Schreibvorgang auch bei unversionierten Einträgen. Berechtigte können Varianten vollständig kopieren und gezielt per ID löschen. Der [OpenSpec-Change](../../openspec/changes/add-shared-app-configuration/proposal.md) beschreibt den Gesamtumfang.

Neue Versionen entstehen als vollständige Kopie einer vom Redakteur gewählten vorhandenen Variante. Studio sendet dazu den vollständigen Rohtext der Vorlage. Bereits vorhandene Zielversionen werden abgewiesen. Die Namensnormalisierung beim Anlegen begrenzt die Funktion auf Namen, die der Mainserver unverändert übernimmt. Vorlage und andere vorhandene Varianten werden durch die Neuanlage nicht verändert.

„Speichern“ schreibt nach einer Änderungsvorschau direkt in den Mainserver. Ein dauerhaft gespeicherter Studio-Entwurf und eine separate Veröffentlichung sind nicht vorgesehen; die App besitzt hierfür keinen Entwurfsmodus. Ungespeicherte Formularänderungen bleiben lokal. Die tatsächliche App-Wirkung folgt weiterhin dem vorhandenen Lade- und Cacheverhalten.

App-Konfiguration erhält eigene Rechte je zuständigem Plugin, getrennt von den Rechten der Inhaltsredaktion. Die Zuweisung erfolgt über die bestehende Rollenverwaltung; der Host prüft die namespaced Konfigurationsrechte serverseitig. Inhaltsrechte allein erlauben weder das Lesen noch das Ändern der App-Konfiguration. Feldänderungen sind an die jeweiligen Plugin-Rechte gebunden; das Anlegen und Löschen ganzer Dokumentvarianten erfordert zusätzlich `integration.manage`. So darf ein reines Plugin-Feldrecht nicht die Entfernung einer `globalSettings`-Variante mit Einstellungen anderer Plugins erlauben.

Die getrennten Fachformulare für weitere Feldgruppen und Plugins gehören zum Gesamtentwurf. Der erste Editor nutzt die vorhandenen Rechte des App-Arbeitsbereichs.

### Modulseiten und Versionen im Studio

Seit Dezember 2026 bearbeiten Modulseiten unter **Anwendungen → App → Module** einzelne Einstellungen mit eigenen Rechten je Plugin ([ADR-073](../adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md)). Das erste Modul ist Wetter (Plugin `weather`) mit diesen Pfaden in `globalSettings`:

| Feld im Studio | JSON-Pfad | Hinweis |
| --- | --- | --- |
| Unwetterwarnungen anzeigen | `settings.weather.showAlerts` | wirkt ab App 4.0.2 |
| Adresse des Messdienstes | `settings.waterTemperature.serverUrl` | wirkt ab App 3.0.0; beginnt mit `https://`, ohne Benutzername und Passwort, ohne Leerzeichen, Steuerzeichen und `\`, höchstens 2048 Zeichen |
| Zugangsschlüssel | `settings.waterTemperature.authSecret` | wirkt ab App 3.0.0; wird nie angezeigt; Leeren der Adresse entfernt ihn mit; ist er nicht lesbar (z. B. eine Zahl), lässt sich die Adresse erst nach seiner Korrektur im Mainserver ändern |

Das Modul Orte (Plugin `poi`, Rechte `poi.appConfiguration.read` und `poi.appConfiguration.update`) bearbeitet die Darstellung der Öffnungszeiten in `globalSettings`:

| Feld im Studio | JSON-Pfad | Hinweis |
| --- | --- | --- |
| Status „Geöffnet / Geschlossen“ anzeigen | `settings.showOpeningTimes` | wirkt ab App 4.0.1; ohne Wert zeigt die App den Status, bei `null` blendet sie ihn aus |
| Gleiche Öffnungszeiten zusammenfassen | `settings.openingTimes.groupByWeekday` | wirkt ab App 5.0.0; ohne Wert und bei `null` fasst die App zusammen; fehlt `settings.openingTimes`, legt Studio das Objekt beim ersten Speichern an |

Die Orte-Seite schreibt nur `true` oder `false`, nie `null`, und entfernt keinen der beiden Schlüssel. Andere Werte (z. B. `1` oder `"false"`) und ein `settings.openingTimes`, das kein Objekt ist, zeigt sie schreibgeschützt als nicht unterstützt an.

Das Modul Events (Plugin `events`, Rechte `events.appConfiguration.read` und `.update`) bearbeitet diese Pfade in `globalSettings`:

| Feld im Studio | JSON-Pfad | Hinweis |
| --- | --- | --- |
| Umschalter „Liste / Kalender“ anbieten | `settings.calendarToggle` | wirkt ab App 3.1.1; `null` gilt wie ohne Angabe |
| Termine des Tages unter dem Kalender zeigen | `settings.eventCalendar.subList` | wirkt ab App 3.2.3; `null` gilt wie ohne Angabe |
| Punkte pro Tag im Kalender | `settings.eventCalendar.dotCount` | wirkt ab App 3.2.3; ganze Zahl 1–10; `null` zeigt keine Punkte |
| Veranstaltungen pro Ladevorgang | `sections.limitEvents` | wirkt ab App 3.2.6; ganze Zahl 1–50; wirkt nur für die über den Startseitenblock geöffnete Liste; bei `null` greift der Standard 15 nicht |
| Termine zuerst anzeigen | `settings.eventDetail.numToRender` | wirkt ab App 4.0.1; ganze Zahl 1–50; `null` zeigt keine Termine |
| Text des Buttons für weitere Termine | `settings.eventDetail.appointmentsShowMoreButton` | wirkt ab App 4.0.1; 1–40 Zeichen; `null` zeigt den Button ohne Text |
| Hinweis über der Liste | `sections.eventListIntro.introText` | wirkt ab App 3.1.3; höchstens 500 Zeichen; nur Leerzeichen gilt als leer und entfernt den Hinweis |
| Button „Veranstaltung melden“ | `sections.eventListIntro.buttonType` | wirkt ab App 4.0.3; `top` oder `bottom-floating`; „Kein Button“ entfernt auch `buttonTitle`, `url` und `formIntroText` |
| Beschriftung des Buttons | `sections.eventListIntro.buttonTitle` | wirkt ab App 4.0.3; Pflicht mit Button; 1–40 Zeichen |
| Link | `sections.eventListIntro.url` | wirkt ab App 4.0.3; Pflicht bei „Über der Liste“ und „Link öffnen“; Regeln wie die Messdienst-Adresse (nur `https://`, Domain so, wie sie der Browser liest) |
| Einleitung im Formular | `sections.eventListIntro.formIntroText` | wirkt ab App 4.0.3; nur mit „Unten, schwebend“ und „Formular in der App“; Text bis 1000 Zeichen, gespeichert als `<p>` je Zeile; anderes HTML bleibt erhalten, bis es ersetzt wird |
| Weitere Inhalte im Kalender | `settings.eventCalendar.genericItemEventSources` | wirkt ab App 5.0.0; nur angezeigt, nie geändert |

Ein leeres `sections.eventListIntro` entfernt der Abgleich. `sections.showEvents`, `headlineEvents`, `buttonEvents` und `eventDetailTitle` bleiben unverändert.

Das Modul Nachrichten (Plugin `news`, Rechte `news.appConfiguration.read` und `.update`) bearbeitet diese Pfade in `globalSettings`:

| Feld im Studio | JSON-Pfad | Hinweis |
| --- | --- | --- |
| Datum in Nachrichtenlisten | `settings.news.listDateFormat` | drei Formate zur Auswahl; ein anderes gespeichertes Format bleibt als „Eigenes Format“; ohne Angabe `DD.MM.YYYY`; ab App 5.0.0 |
| Datum in der Nachricht | `settings.news.detailDateFormat` | wie oben |
| Nachrichten pro Ladevorgang | `sections.limitNews` | ganze Zahl 1–50 bei Änderung; Bestand darüber bleibt; ohne Angabe 15; gilt nur für die Liste, die über einen Bereich der Startseite geöffnet wird; ab App 3.2.6 |
| Nachrichtenbereiche | `sections.categoriesNews` | geordnete Liste; ohne Angabe ein Bereich „Nachrichten“ mit allen Nachrichten; höchstens 20, ein längerer Bestand darf nicht wachsen; ab App 1.3.5 |
| Überschrift, Titel in der Nachricht | `[*].categoryTitle`, `[*].categoryTitleDetail` | Pflicht in neuen und geänderten Bereichen, höchstens 80 Zeichen |
| Button-Text | `[*].categoryButton` | leer entfernt den Schlüssel (kein Button) |
| Kategorie | `[*].categoryId` | Zahl oder Ziffern-Text; leer = alle Nachrichten |
| Weitere Kategorien für die Übersicht | `[*].indexCategoryIds` | Liste von IDs; ab App 3.0.0 |

Das Studio schreibt nie eine leere Liste, weil die App damit nicht umgehen kann: Mit dem letzten Bereich entfällt der Schlüssel. `[*].rootRouteName`, `[*].parentCategoryId`, unbekannte Schlüssel, `sections.showNews`, `sections.headlineNews` und `sections.buttonNews` bleiben unverändert. `null` bei den Datumsformaten zeigt die App als unformatiertes Datum. Jede fremde Änderung an der Liste ist ein Konflikt der ganzen Liste (nur „Stand im Mainserver übernehmen“). Nachrichtenblöcke in `homeScreenConfig` mit eigenen `categoriesNews` oder eigenem `limitNews` gehen vor; die Seite weist darauf hin (`newsHomeOverride`).

Die Auswahl der Kategorien lädt `GET /api/v1/mainserver/categories?dataType=news_item`. Mit `news.appConfiguration.read` und aktivem Plugin `news` liefert die Route nur `id` und `name`; mit `categories.read` bleibt die Antwort vollständig.

Das Modul Gutscheine (Plugin `vouchers`, Rechte `vouchers.appConfiguration.read` und `.update`) bearbeitet die eigene Datei `voucherHome`. Ihre Wurzel ist eine Liste von Service-Kacheln; jede Kachel erscheint als Reiter. Die Datei wirkt ab App 4.0.0; das Studio legt sie nicht an.

| Feld im Studio | JSON-Pfad je Kachel | Hinweis |
| --- | --- | --- |
| Kachelbild | `[*].tile` | `https://`, ohne Zugangsdaten, höchstens 2048 Zeichen; ein gesetztes Bild lässt sich nicht leeren; ungenutzt, wenn die Kachel `iconName`, `svg` oder `icon` hat |
| Text für Screenreader | `[*].accessibilityLabel` | 1–200 Zeichen; Pflicht, sobald eine Kachel geändert wird |
| Titel der Gutscheinliste | `[*].params.title` | 1–200 Zeichen; Leeren entfernt den Schlüssel |
| Bild der Gutschein-Startseite | `[*].params.headerImage` | Regeln wie Kachelbild; „Festlegung entfernen“ entfernt den Schlüssel |
| Kategorie-Auswahl über der Liste zeigen | `[*].params.showFilter` | `null` gilt wie ohne Angabe (an) |
| Höchstzahl angezeigter Gutscheine | `[*].params.queryVariables.limit` | ganze Zahl 1–50 bei Änderung; Bestand darüber bleibt; leer entfernt den Schlüssel |
| Sortierung | `[*].params.queryVariables.order` | fünf Werte zur Auswahl; andere Werte aus `GenericItemOrder` bleiben als „Eigene Sortierung“ erhalten |

`routeName`, `params.query`, `params.queryVariables.categoryId`, `categoryIds`, `skipResourceFilters` und unbekannte Schlüssel bleiben unverändert. Kacheln mit einem anderen Ziel als `VoucherIndex` / `vouchers` sind schreibgeschützt. Abgleich je Kachel und Schlüssel: Kennung einer Kachel sind `routeName`, `params.query`, `categoryId` und `categoryIds`; sind Anzahl, Reihenfolge und Kennungen gleich und eindeutig, entsteht ein Konflikt nur am selben Schlüssel, sonst gilt die Listenregel (nur „Stand im Mainserver übernehmen“).

Die Seite **Anwendungen → App → Allgemein** (Plugin `app-general`, Rechte `app-general.appConfiguration.read` und `.update`) bearbeitet Standort und Intro in zwei Dateien und speichert beide mit einem Speichern. Leitdokument ist `globalSettings`, Folgedokument ist `appIntroSlides`.

| Feld im Studio | Datei und JSON-Pfad | Hinweis |
| --- | --- | --- |
| Standortfunktionen der App | `globalSettings` `settings.locationService` | Objekt-Schalter; ab App 2.1.3; ein Objekt oder `true` ist an; `false`, `null` und fehlend sind aus; Ausschalten schreibt `false`, Einschalten `{}`; gesperrt, solange das Objekt Schlüssel enthält, die das Studio nicht kennt (z. B. `sortByDistance`), oder ein Unterfeld nicht bearbeitbar ist |
| Alternative Standortwahl anbieten | `globalSettings` `settings.locationService.showAlternativeLocationButton` | ab App 4.1.0; nur bei eingeschalteten Standortfunktionen; ohne Angabe zeigt die App den Button; früher auf der Seite „App-Konfiguration“ |
| Ersatzstandort | `globalSettings` `settings.locationService.defaultAlternativePosition` (`lat`, `lng`) | ab App 2.3.0; nur beide Werte; Breitengrad −90 bis 90, Längengrad −180 bis 180, jeweils ungleich 0; Entfernen löscht den Schlüssel ganz; weitere Schlüssel darin machen das Feld schreibgeschützt |
| Intro beim ersten Start zeigen | `globalSettings` `settings.onboarding` | ab App 2.3.0; ohne Angabe aus; nicht entfernbar |
| Folien | `appIntroSlides` (Liste als Wurzel) | ab App 2.3.0; Reihenfolge, Entfernen; Titel (höchstens 200 Zeichen), Text (höchstens 2000 Zeichen) und Bild (`https://` ohne Zugangsdaten) sind Pflicht in geänderten Folien; leere Liste erlaubt (die App überspringt das Intro) |
| Beim Weiterblättern | `[*].onLeaveSlide` | `locationService`, `pushNotifications`, `matomoTracking`, `termsAndConditions` (ab App 4.1.0) oder ohne; ein unbekannter Wert im Bestand bleibt erhalten |
| Datenschutz-Datei | `[*].contentName` | ab App 4.1.2; nur mit `termsAndConditions`; Auswahl aus den Namen der HTML-Seiten des Mainservers; ein geänderter Name folgt deren Namensregel |

`false` und fehlend sind bei `settings.locationService` nicht gleich: Nur bei genau `false` blendet der Mängelmelder „Mein Standort“ aus. Der Abgleich legt `settings.locationService` nie nebenbei an: Ein Unterwert ohne eingeschaltete Standortfunktionen ergibt `invalid` mit `requiresEnabled`. `sortByDistance`, `tours`, die Sondervarianten der Folien (`video`, `button`, `layout`, `claim`, `darkModeFill`, `privacyContentName`, `termsContentName` u. a.) und unbekannte Schlüssel bleiben unverändert. Folien, die die App verwirft (Titel, Text oder Bild ist kein Text, unbekannte Aktion), zeigt das Studio mit dem Hinweis „Wird in der App nicht angezeigt“. Die Variante von `appIntroSlides` bestimmt der Server: die versionierte Variante mit genau demselben Bereich wie die gewählte `globalSettings`-Variante, oder eine einzige unversionierte Variante, die nur von der neuesten `globalSettings`-Variante aus bearbeitbar ist. `appIntroSlides` wird nur über diese Seite gespeichert, nie allein; fehlt die Datei, legt das Studio sie nicht an.

Die Modulseiten wählen die Variante über den Gültigkeitsbereich der App-Versionen: Eine Variante mit Version `v` gilt für Apps ab `v` bis vor der nächsthöheren Version, die unversionierte Variante für Apps vor der niedrigsten Version und für Apps ohne Versionsangabe. Versionsnummern werden wie `Gem::Version` verglichen; doppelte Nummern sind schreibgeschützt. Ohne Auswahl gilt die neueste Variante, ältere Varianten müssen ausdrücklich freigeschaltet werden. Dateinamen werden wie im Mainserver ohne Groß- und Kleinschreibung verglichen.

## Code-Einstiegspunkte

Die Pfade sind relativ zum jeweils oben genannten Repository beziehungsweise SaaS-Worktree angegeben.

| Bereich | Dateien |
| --- | --- |
| Mainserver: Daten und Mandant | `app/models/static_content.rb`, `app/models/concerns/municipality_scope.rb`, `app/services/municipality_service.rb` |
| Mainserver: GraphQL | `app/graphql/types/query_type.rb`, `app/graphql/types/query_types/public_json_file_type.rb`, `app/graphql/mutations/create_or_update_static_content.rb` |
| Mainserver: Vorlagen | `app/models/default_static_content.rb`, `app/models/municipality.rb`, `app/services/default_static_content/instantiate_service.rb` |
| Mainserver: Verwaltung | `app/controllers/static_contents_controller.rb`, `app/views/static_contents/_form.html.erb`, `app/services/static_content/structure_service.rb` |
| Mainserver: Fachverbraucher | `app/jobs/waste_notification_job.rb`, `app/controllers/notification/wastes_controller.rb`, `app/jobs/gtfs_importer_job.rb`, `app/services/language_service.rb`, `app/mailers/` |
| App: Laden und Cache | `src/hooks/staticContent.ts`, `src/queries/publicJsonFiles.js`, `src/helpers/graphqlHelper.js`, `src/helpers/refreshIntervalHelper.js`, `src/hooks/TimeHooks.ts` |
| App: Globale Einstellungen | `src/index.js`, `src/SettingsProvider.js`, `src/ConfigurationsProvider.tsx` |
| App: Navigation und Kacheln | `src/navigation/MainTabNavigator.tsx`, `src/navigation/DrawerNavigator.tsx`, `src/components/screens/ServiceTile.tsx`, `src/components/screens/ServiceTiles.js`, `src/hooks/personalizedTiles.ts` |
| App: Aktualisierung und Einführung | `src/hooks/HomeRefresh.ts`, `src/components/HomeService.js`, `src/screens/AppIntroScreen.tsx`, `src/jsonValidation/appIntroValidator.ts` |
| Webversion | `webversion/src/lib/api/homeContentApi.ts`, `webversion/src/lib/api/publicContentApi.ts`, `webversion/src/lib/api/mappers/`, `webversion/src/contexts/GlobalSettingsContext.tsx` |

Zur Einordnung: [Referenzindex](./README.md) und [Dokumentationsübersicht](../README.md).
