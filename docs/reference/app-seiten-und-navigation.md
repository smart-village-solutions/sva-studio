# Fachkonzept für Seiten und Navigation der Smart Village App im SVA Studio

**Stand 1. Januar 2027 · Zielbild für Redaktion, Design und Entwicklung**

Zuerst soll das zentrale App-Management bestehende Apps ohne Entwicklungsunterstützung pflegen können. Alle berechtigten Einstellungen müssen erreichbar bleiben und Änderungen dürfen keine unbeteiligten Werte überschreiben. Später gestaltet jede Gemeinde ihren Teil einer Kreisapp und veröffentlicht einzelne Kacheln oder Listeneinträge. Der Landkreis behält die Kontrolle über Startseite, Hauptnavigation und die Zuordnung der Bereiche.

Dieses Dokument beschreibt die geplante Bedienung. Die [Figma-Entwürfe „App · Navigation“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=523-3720) illustrieren das Zielbild mit Beispieldaten. Bei abweichenden Entwürfen gelten die folgenden Entscheidungen. [Abschnitt 9](#9-einordnung-in-die-bestehende-planung) trennt die Nachweise aus Quellcode und Bestandsdaten von der noch ausstehenden Abnahme auf Mobilgeräten.

## Einstieg für die Entwicklung

Beginne mit [Aufgabe 0.1 im Umsetzungsplan](../../openspec/changes/add-app-navigation-configuration/tasks.md). Diese Liste führt durch alle Abschnitte und verlinkt die Aufgaben für den gemeinsamen Host und die Startseite. Dieses Fachkonzept legt die Bedienung und die [Abnahme](#10-fachliche-abnahme) fest. Der [technische Entwurf](../../openspec/changes/add-app-navigation-configuration/design.md) beschreibt die Auflösung der Quellen an einem nachbaubaren Beispiel. Die verlinkten OpenSpec-Szenarien gelten auch für direkte Serveraufrufe.

**Erstes überprüfbares Ergebnis** ist eine lesende Ansicht der vorhandenen Seiten mit ihren Verwendungsorten und offenen Verweisen. Die Redaktion muss weder JSON-Dateien hochladen noch einen Seitenbaum von Hand anlegen. Für den ersten automatisierten Test genügen die Beispieldaten im Entwurf. Für den Nachweis an einem konkreten App-Stand gelten die [Freigaben in Abschnitt 9](#9-einordnung-in-die-bestehende-planung).

## Lieferabschnitte

| Abschnitt | Was die Redaktion danach kann | Voraussetzung für die Freigabe |
| --- | --- | --- |
| **0 · Bestand lesen** | Vorhandene Einstiege, Seiten und Verweise je Vorschauversion nachvollziehen | Autorisierte Mainserver-Abfrage, nachgewiesene Zuordnung von Quellen und Zielen, sichtbare Lücken, keine Schreibvorgänge |
| **1a · Bestehende Navigation** | Individuelle Tabs beschriften und Einträge im Seitenmenü oder in einer Informationsliste umsortieren | Wirksame Variante je Quelle, geschützte JSON-Bearbeitung, unveränderte Zusatzparameter und bestätigtes Rücklesen |
| **1b · Navigationsseiten** | Kacheln und Listen bearbeiten, Bilder ersetzen, Ziele ändern und gemeinsame Verwendungen erkennen | Eindeutige Quellen und Zuständigkeiten, verlustfreier Listenabgleich, gemeinsamer Mediendialog |
| **1c · Startseite** | Den Standardaufbau pflegen, bewusst einen eigenen Aufbau erstellen und Listen mit eigenen Filtern wiederholen | Übernahme des wirksamen Aufbaus geprüft, ältere Apps und gemeinsam verwendete Werte geschützt |
| **1d · Strukturänderungen** | Hauptnavigation wechseln, Tabstruktur ändern, Seiten anlegen, kopieren und gezielt löschen | Je Aktion geprüfte Einstiege, Verwendungen und Varianten. Für Neuanlagen zusätzlich exakter Name und überprüfte Identität |
| **2 · Dezentrale Pflege** | Einzelne Einträge eigenständig veröffentlichen und Bereiche an Gemeinden vergeben | Stabile Identitäten, private Entwürfe, serverseitige Organisationsrechte und getestete Konfliktbehandlung |

**Für 1a bis 1d** gilt die direkte Pflege öffentlicher Varianten. Vor jedem Speichern zeigt Studio die Quelle, die Änderungen und ihre Wirkung beim nächsten Abruf. Ungespeicherte Eingaben bleiben lokal. Jeder Abschnitt umfasst die berechtigte JSON-Bearbeitung seiner Quellen. Der bisherige Pflegeweg bleibt für offene Fälle bestehen. Erst die [Abnahme der Bestandsabdeckung](#ablösung-des-bisherigen-pflegewegs) erlaubt seine Ablösung.

**Für Lieferabschnitt 2** gelten das [Kreisbeispiel](#2-durchgängiges-beispiel-einer-kreisapp) und die Gemeinderechte aus Abschnitt 3. Bis dahin gibt es keine Freigabe privater Entwürfe oder Delegation an Gemeinden.

## Technische Einordnung und Freigabe

**Prüfstand 1. Januar 2027.** Die App liest öffentliche Dokumente. Der Mainserver speichert jeweils ein vollständiges Dokument in einer bestimmten Version. Ein Entwurf, eine fremde Organisation und eine Verknüpfung sind darin keine eigenständig geschützten Objekte. Der Lieferabschnitt bestimmt, wann eine Funktion angeboten wird. Die folgende Kennzeichnung beschreibt, wie sie mit den vorliegenden Daten bedienbar ist.

| Kennzeichnung im Studio | Bedeutung |
| --- | --- |
| **Formular + JSON** | Die geprüfte App verwendet diese Struktur. Studio kann dafür einen Editor anbieten. Beide Modi arbeiten am selben Stand. |
| **Nur JSON** | Das Formular deckt den Bestand nicht vollständig ab. Die berechtigte Person darf die Originalstruktur sehen und bearbeiten. Bei unsicherer Wirkung zeigt Studio eine Warnung. |
| **🔒 Gesperrt** | Bei einer Einschränkung an vorhandenen Daten bleibt die betroffene Aktion inaktiv. Die Begründung ist per Maus, Tastatur und Touch erreichbar. Künftige Optionen ohne Bezug zum Bestand entfallen in der Oberfläche. |

Die Kennzeichnung zeigt die technische Machbarkeit. Sie ist keine Aussage darüber, welche Editorfunktionen schon ausgeliefert sind. Eine gesperrte Funktion sperrt **nur die betroffene Aktion**. Beispielsweise bleibt ein vorhandener Drawer-Eintrag mit einem historischen Icon-Schlüssel in JSON bearbeitbar, obwohl die App das Icon nicht anzeigt. Eine fehlende Berechtigung gilt dagegen in beiden Modi.

### Was mit dem heutigen Stand möglich ist

| Funktion | Einordnung und konkrete Grenze |
| --- | --- |
| Tableiste, Drawer, Reihenfolge, bestehende Kachel- und Listenseiten, konfigurierte Startseitenabschnitte | **Formular + JSON** für bekannte Strukturen der gewählten App-Version. Für abweichende Strukturen ist **Nur JSON** erforderlich. Die Editorfunktionen müssen in Studio noch umgesetzt werden. |
| Mehrere Einstiege und wiederverwendete Seiten | **Formular + JSON** für auflösbare Verweise. Studio kann einen Baum aus den wirksamen Dokumenten ableiten. Unbekannte oder nicht auflösbare Verweise sichtbar lassen. Ein fehlender Nachweis eines Links belegt keine ungenutzte Seite. |
| Getrennte Hauptnavigation für iOS und Android, Tabbar und Drawer gleichzeitig, Drawer-Icons und abweichender Drawer-Screenreader-Text | Keine entsprechenden Bedienelemente ohne Unterstützung der App. Vorhandene Sonderwerte bleiben im berechtigten JSON erhalten. Ab 1d gibt es eine gemeinsame Auswahl der Navigationsart. |
| Private Entwürfe einzelner Einträge, getrennte Freigabe und sichere Delegation an Gemeinden | **🔒 Gesperrt** bis Studio private Entwürfe, Seitenidentität, Zuständigkeit und berechtigtes Veröffentlichen getrennt von öffentlichen Dokumenten abbildet. Ein Feld wie `isVisible` schützt keine Daten. |
| Kachelseite verlustfrei zur Liste umwandeln und zurück, Verweise automatisch umschreiben | **🔒 Gesperrt** bis alle betroffenen Verweise und Begleitdokumente bekannt sind und der Wechsel ohne Teilzustände gelingt. Beide vorhandenen Formate bleiben einzeln bearbeitbar. |
| Neue frei benannte Seiten oder Varianten mit exaktem Schlüssel | **🔒 Im bisherigen Studio-Kopierweg gesperrt**, wenn der Name verändert werden könnte. Der geprüfte SaaS-Code bietet `preserveName` für neue JSON-Dokumente. Studio muss diesen Weg anbinden und Name, Version und ID zurückprüfen. |
| Fest erzwungene Filter, automatische Übernahme aller Filter in „Alle anzeigen“ | **🔒 Gesperrt** ohne Nachweis je Bildschirm. Voreinstellungen und vorhandene Parameter bleiben editierbar. |
| Unabhängige Widget-Gruppen, frei platzierte beliebige Listen, garantiert leere veröffentlichte Startseite | **🔒 Gesperrt** im aktuellen Startseitenrenderer. Unterstützte Quellen und der bestehende Standardaufbau bleiben verfügbar. |
| Exakte Simulation jeder alten App-Version, persönlicher Kachelreihenfolgen und Live-Trefferzahlen | **🔒 Gesperrt** ohne passenden Renderer, Nutzerkontext oder belastbare Abfrage. Die Vorschau kennzeichnet Beispieldaten und verbleibende Abweichungen. |

**Freigabegrenze für den Editor.** Vorhandene JSON-Konfigurationen dürfen nicht durch einen unvollständigen Formularumfang verdrängt werden. Bis eine Zuständigkeit und ein verlustfreier, berechtigter Schreibweg belegt sind, bleibt der bisherige Pflegeweg erhalten. Ein allein lesbarer JSON-Viewer erfüllt die Anforderung nicht.

## 1. Wo die Redaktion arbeitet

Unter **Anwendungen → App** gibt es drei Menüpunkte. Innerhalb von **Seiten & Navigation** gibt es drei Reiter.

```text
Anwendungen
└── App
    ├── Allgemein
    ├── Seiten & Navigation
    │   ├── Startseite
    │   ├── Hauptnavigation
    │   └── Navigationsseiten
    └── Module
```

| Bereich | Aufgabe |
| --- | --- |
| Allgemein | Grundeinstellungen, Design, Suche und Filter, Nutzerprofile, Sprachen, App-Texte und Übersetzungen sowie Analytics verwalten |
| Seiten & Navigation | Den Aufbau der App gestalten und festlegen, wie Nutzer zu den Inhalten gelangen |
| Module | Fachfunktionen wie Abfall, Veranstaltungen, Wetter und Mängelmelder konfigurieren |

Die Menüstruktur bündelt die Bedienung. Startseite und Navigation behalten ihre eigenen Plugins, ebenso Design und die weiteren Fachbereiche unter Allgemein. Aktivierung, Leserecht und Schreibrecht werden für jeden Beitrag getrennt geprüft. Wer nur die Startseite verwalten darf, erreicht genau diesen Reiter. Der gemeinsame Einstieg verleiht keine zusätzlichen Rechte. Die zentrale Verwaltung der Sprachfreigaben bleibt von der kommunalen Textpflege getrennt.

Die **Seitenstruktur** ist die Übersicht im Reiter **Navigationsseiten**. Ab Lieferabschnitt 2 ist **Veröffentlichung** ein Status am einzelnen Navigationseintrag. Beide benötigen keinen eigenen Menüpunkt.

### Seiten, Einträge und Ziele

| Begriff | Bedeutung | Beispiel |
| --- | --- | --- |
| Navigationsseite | App-spezifische, geordnete Sammlung von Einträgen mit Titel, Darstellungsform und verantwortlicher Organisation | „Rathaus“ der Gemeinde Wiesenau |
| Navigationseintrag | Einzelne Kachel oder Listenzeile mit Beschriftung, Position, Ziel und Veröffentlichungsstatus | „Öffnungszeiten“ |
| Navigationsziel | Der Bildschirm oder Inhalt, den ein Eintrag öffnet, einschließlich seiner Parameter | Statische Seite „Öffnungszeiten im Rathaus“ |
| Dynamische Liste | Ergebnis einer Abfrage, das sich mit dem Datenbestand ändert | Veranstaltungen der Kategorie „Konzerte“ in Wiesenau |
| Statische Seite | Eigenständig gepflegter redaktioneller Inhalt, auch außerhalb der App verwendbar | Kontakt, Impressum oder Öffnungszeiten |

**Statische Seiten bleiben bei den Datentypen** unter [Inhalte → Statische Seiten](./static-pages.md). Das Kulturamt kann dort beispielsweise einen Text pflegen, ohne „Anwendungen“ in seiner Seitenleiste zu sehen. Das App-Management wählt diesen Inhalt als Ziel aus. Ein direkter Wechsel in den Inhaltseditor setzt das entsprechende Recht voraus.

## 2. Durchgängiges Beispiel einer Kreisapp

1. Der Landkreis verknüpft die Seite „Gemeinden“ mit der Startseite. Auf „Gemeinden“ verweist ein Eintrag auf „Wiesenau“. Der Landkreis ordnet diesen Bereich der Gemeinde zu.
2. Die Gemeinderedaktion öffnet **Navigationsseiten**. Sie sieht auch Lindenfeld und Eichenberg. Die Seiten anderer Gemeinden sind als „Nur lesen“ gekennzeichnet.
3. Unter „Wiesenau“ legt sie „Freizeit & Kultur“ als Liste an. Sie fügt „Konzerte“ mit einem Veranstaltungsfilter und „Vereine“ mit einem Ortsfilter hinzu.
4. Sie veröffentlicht „Konzerte“ und behält „Vereine“ als Entwurf. Dafür ist keine Freigabe durch den Landkreis erforderlich.
5. Der Landkreis verlinkt dieselbe Seite zusätzlich unter „Tourismus“. Beide Einstiege zeigen auf dieselbe Seite. Die Gemeinde bleibt für deren Einträge zuständig.
6. Entfernt der Landkreis die Verknüpfung unter „Tourismus“, bleiben die Seite, ihre Einträge und der Zugang über „Wiesenau“ erhalten.

## 3. Organisationsrechte und Veröffentlichung

Entscheidend sind die verantwortliche Organisation einer Seite und die dem Benutzer erteilten Rechte. Die Position im Baum überträgt keine Rechte. Für eine Verknüpfung entscheidet das Bearbeitungsrecht an der Seite, auf der der Eintrag steht. Für den verlinkten Inhalt gilt dessen eigene Zuständigkeit.

| Tätigkeit | Zentrales App-Management mit umfassenden Rechten | Gemeinde mit zugewiesenem Bereich |
| --- | --- | --- |
| Alle Navigationsseiten und öffentliche Verwendungsorte im Mandanten sehen | Ja | Ja |
| Veröffentlichte fremde Seiten öffnen und als Ziel wählen | Ja | Ja |
| Unveröffentlichte Einträge sehen | Im erteilten Berechtigungsumfang | Im eigenen Bereich |
| Seiten anlegen, bearbeiten, duplizieren und löschen | Im erteilten Berechtigungsumfang | Im eigenen Bereich |
| Einträge sortieren, bearbeiten und veröffentlichen | Im erteilten Berechtigungsumfang | Im eigenen Bereich, eigenverantwortlich |
| Verantwortliche Organisation ändern | Mit Zuweisungsrecht | Kein Bestandteil der dezentralen Pflege |
| Zentrale Startseite, Hauptnavigation und App-Design ändern | Mit den jeweiligen Rechten | Kein Bestandteil der dezentralen Pflege |
| Formular und JSON verwenden | Bei Schreibrecht beide Modi | Bei Schreibrecht beide Modi |

Die Spalten beschreiben mögliche Berechtigungsumfänge. Sie setzen keine neuen fest verdrahteten Rollen voraus. Wer als Systemadministrator umfassende Rechte besitzt, kann beide Bearbeitungsmodi verwenden. Für die eingeschränkte Gemeindeverwaltung müssen die tatsächlich erteilten Rechte den Bereich begrenzen.

### 🔒 Einträge einzeln veröffentlichen und Zuständigkeiten delegieren

Die folgenden Regeln sind Abnahmekriterien für die noch fehlende Entwurfs- und Rechteverwaltung. Bis dahin muss Studio beim direkten Speichern öffentlicher Varianten auf die Wirkung nach dem nächsten Abruf hinweisen. Es darf keine vermeintlich private Entwurfsfassung in ein öffentliches Dokument schreiben.

- Der Status **Entwurf** oder **Veröffentlicht** gehört zur einzelnen Kachel oder Listenzeile. Auf einer Seite können beide Zustände vorkommen.
- Der Bearbeitungsmodus kennzeichnet eigene Entwürfe. Die App-Vorschau und fremde Leseansichten zeigen nur veröffentlichte Einträge.
- Das Veröffentlichen eines Eintrags lässt andere Entwürfe und fremde Bereiche unverändert. Ein Entwurf darf auch über die öffentliche JSON-Auslieferung, Trefferzahlen oder Verwendungsorte nicht vorzeitig sichtbar werden.
- Ein Link auf eine fremde Seite gibt weder deren Bearbeitung noch deren Entwürfe frei. Die Prüfung gilt serverseitig ebenso für direkte Aufrufe, JSON-Änderungen und die Rückmeldung bei Konflikten.

**Vorschlag für Lieferabschnitt 2.** Die Gemeinde erhält die Zuständigkeit für eine Seite mit allen bestätigten Varianten. Unterseiten werden einzeln zugewiesen. Ein neuer Link überträgt keine Zuständigkeit. Beim Bearbeiten einer veröffentlichten Kachel bleibt der bisherige Stand öffentlich, bis die Redaktion diese Änderung veröffentlicht. „Entwurf verwerfen“ lässt den öffentlichen Stand unverändert. „Veröffentlichung zurücknehmen“ entfernt nach Bestätigung nur diesen Eintrag aus der gewählten öffentlichen Variante und erhält ihn privat.

Bei einem Wechsel der Gemeinde sind offene Entwürfe vorher zu veröffentlichen oder bewusst zu verwerfen. Ein ungeklärter Schreibvorgang muss zuerst abgeglichen werden. Danach wechselt der Zugriff ohne Übertragung privater Inhalte. Für die spätere kommunale Anlage, Kopie und Löschung eigener Seiten ist ein begrenztes Seitenrecht vorgeschlagen. Bis zur Freigabe übernimmt die zentrale Verwaltung diese Aktionen. Die [Aufgaben für Abschnitt 2](../../openspec/changes/add-app-navigation-configuration/tasks.md#2-dezentrale-pflege) enthalten den technischen Ablauf und die dafür erforderlichen Entscheidungen.

## 4. App-Version und tatsächlich bearbeitete Variante

Der Versionswähler folgt dem [Studio-Konzept für App-Versionen](../../openspec/changes/add-app-version-selection/proposal.md) und den [Figma-Entwürfen „App · Versionen“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=361-5507). Im visuellen Editor beantwortet die Oberfläche zwei unterschiedliche Fragen.

| Wo? | Frage | Beispiel |
| --- | --- | --- |
| Seitenkopf | Welche App-Version soll der gesamte Editor darstellen? | 5.0.0 |
| Eigenschaften der Seite | Welche Variante verwendet diese App und für wen gelten Änderungen? | „Rathaus“ ab 4.5.0 |

Die Auswahl gilt über alle drei Reiter. Studio verwendet die vorhandene Versionsberechnung. Jede Quelle liefert für die gewählte App-Version ihre höchste passende Mindestversion oder die unversionierte Variante. Die Bereiche dürfen voneinander abweichen. Ein Seitenwechsel ändert die gewählte App-Version nicht. Auch eine über mehrere Einstiege erreichte Seite öffnet dieselbe wirksame Variante.

| Gewählte App | Vorhandene Varianten von „Rathaus“ | Wirksamer Bereich |
| --- | --- | --- |
| 5.0.0 | 3.0.0 und 4.5.0 | Ab 4.5.0, einschließlich der Apps zwischen 4.5.0 und 5.0.0 |
| 4.2.0 | 3.0.0 und 4.5.0 | Ab 3.0.0 bis vor 4.5.0 |
| 5.0.0 | Nur eine unversionierte Variante | Alle App-Versionen |

### Schutz vor unbeabsichtigten Änderungen

[Version auswählen](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-5994) · [Schreibschutz](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-7318) · [Ältere Variante bearbeiten](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-7757) · [Speichern bestätigen](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-8224) · [Varianten vergleichen](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-8716)

- Beim Einstieg ist die für den Mandanten bestätigte aktuelle App-Version ausgewählt. Fehlt eine eindeutige Bestätigung, fordert Studio zur Auswahl einer Vorschauversion auf. Die höchste Konfigurationsnummer, etwa `9.9.9`, ist kein Nachweis einer ausgelieferten App. Nach Neuladen oder Kontextwechsel gilt wieder diese Einstiegsregel.
- Eine ältere App-Version oder eine ältere Variante der gewählten Quelle öffnet schreibgeschützt. „Diese Variante bearbeiten“ gilt nur für diese Quelle und hebt keine Organisationsgrenze auf. Ein Wechsel der Quelle oder App-Version beendet die Freischaltung.
- Vor dem Speichern zeigt Studio den gesamten betroffenen Versionsbereich der Quelle, einschließlich anderer App-Versionen und gemeinsam verwendeter Einstiege. Bei einer älteren Auswahl ist eine Bestätigung erforderlich. Die Rückmeldung nennt den Bereich erneut.
- Abweichende Felder zeigen beispielsweise „In 1 anderen Version abweichend“. Ein Vergleich macht die Werte je Variante sichtbar.
- Ungespeicherte Änderungen blockieren den Versionswechsel. Ungültige oder mehrdeutige Varianten dürfen nicht versehentlich überschrieben werden.
- Wenn ein Ziel in der gewählten App-Version fehlt, zeigt die Oberfläche die Ursache. Sie darf keine andere Variante stillschweigend anlegen oder überschreiben.

**Gemeinsame Vorschau, getrenntes Speichern.** Für App 5.0.0 kann `globalSettings` ab 5.0.0 gelten und „Rathaus“ ab 4.5.0. Beim Speichern von „Rathaus“ prüft der Host erneut die wirksame ID, den Bereich und die Revision dieser Quelle. Ändert sich die Zuordnung, muss die Redaktion die Wirkung erneut prüfen. Studio schreibt ausschließlich die bestätigte Quelle. Der bisherige Abgleich fest gekoppelter Moduldokumente mit gleichen Versionsbereichen bleibt unverändert.

## 5. Navigationsseiten

### 5.1 Übersicht als Baum

[Baumübersicht in Figma](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=823-6460) · [Klickbarer Einstieg](https://www.figma.com/proto/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=823-6460)

**So entsteht die Übersicht.** Beim Öffnen liest Studio die vorhandenen JSON-Dokumente des Mandanten. Es prüft zuerst die für die gewählte App-Version gültigen Quellen, dann die darin enthaltenen Verweise. Zu jedem Treffer kann die berechtigte Person von der Quelle zum Ziel und zurück zu allen erkannten Verwendungen wechseln. Ein erneutes Laden berücksichtigt zwischenzeitliche Änderungen im Mainserver. Offene Eingaben bleiben bis zur Entscheidung der Redaktion erhalten.

Beispielsweise öffnet der Standard-Tab „Service“ die Kacheln aus `homeService`. Eine Kachel verweist über `NestedInfo` auf die Liste „Rathaus“. Eine Zeile dieser Liste öffnet über `TilesScreen` die Kacheln „Formulare“. Zeigt auch das Informationsmenü auf „Formulare“, erhält dieselbe Seite zwei Verwendungsorte. Gibt es die Liste „Rathaus“ erst ab 5.0.0, bleibt dieser Weg in der Vorschau 4.5.0 mit dem Hinweis auf die fehlende passende Variante sichtbar.

Die Übersicht leitet den Baum aus den wirksamen Dokumenten der ausgewählten App-Version ab. Sie zeigt alle erkennbaren Navigationsseiten mit ihren Einstiegen, etwa Startseite, Tabbar oder Drawer-Menü. Für die zentrale Pflege genügt zur Identifikation die Dokument-ID der Variante im Mandanten. Beim Sortieren ordnet der vorhandene Listenabgleich die Einträge ihrem geladenen Ursprung zu. Ein separat gespeicherter Seitenbaum oder dauerhafte Eintrags-IDs sind dafür nicht erforderlich.

```text
Gemeinden                              Startseite · Nur lesen
├── Wiesenau                           Gemeinde Wiesenau
│   ├── Rathaus                        Kacheln
│   └── Freizeit & Kultur              Liste · 2 Verwendungsorte
└── Lindenfeld                         Nur lesen

Bürgerservice                          Tabbar · Nur lesen
└── Formulare                          Liste

Tourismus                              Tabbar · Nur lesen
└── Freizeit & Kultur                  Liste · 2 Verwendungsorte

Seiten ohne bekannten Verweis
├── Ferienprogramm                     Kacheln
└── Archiv                             Liste · Nur lesen
```

- Symbole unterscheiden Kachel- und Listenseiten. Zurückgenommene Farben, Schloss und „Nur lesen“ kennzeichnen fremde Seiten. Diese bleiben lesbar und können geöffnet werden.
- Suche, Organisationsfilter und Darstellungsfilter helfen beim Auffinden. Der Ausgangszustand zeigt alle Organisationen und beide Darstellungsformen. Es gibt keinen Schalter „Nur bearbeitbare Seiten“.
- Die Baumansicht enthält ausschließlich Navigationsseiten. Einzelziele wie Öffnungszeiten, Nachrichtenabfragen und Webseiten erscheinen im Seiteneditor. Es gibt keinen Umschalter für einzelne Navigationsziele.
- Beim Ein- oder Ausklappen bleibt die Reihenfolge der App erhalten. Beim Zurückkehren sollen Suchbegriff, Filter, aufgeklappte Zweige und Scrollposition wiederhergestellt werden.
- Eine mehrfach verlinkte Seite erscheint an jedem sichtbaren Verwendungsort. Beide Verweise öffnen dasselbe Objekt. Die Detailansicht zeigt die Pfade und weist auf die gemeinsame Wirkung hin.
- **Seiten ohne bekannten Verweis** bleiben separat auffindbar. Bei unvollständiger Prüfung weist Studio auf die Lücke hin. Eine Verknüpfung zu entfernen, eine weitere anzulegen und eine eigenständige Kopie zu erzeugen sind drei verschiedene Aktionen.
- Bei einem Rückverweis auf eine Seite im aktuellen Pfad endet dieser Zweig mit einem Verweis. Andere Pfade zur gleichen Seite bleiben sichtbar. Die Reihenfolge der Einträge wird auf der jeweiligen Quellseite bearbeitet.

**Unklare Zuordnung.** Die Ansicht unterscheidet einen fehlenden Zielnamen, eine fehlende passende Variante, eine mehrdeutige Zuordnung, unlesbaren Inhalt und einen noch unbekannten Zieltyp. Bei einem unvollständigen Abruf zeigt Studio „Prüfung unvollständig“ mit erneuter Lademöglichkeit. Einträge ohne belegten Einstieg bleiben auffindbar, auch wenn sie nur aufeinander verweisen. Berechtigte Personen sehen die betroffene Quelle und Stelle. Geschützte Fundstellen, Inhalte und Anzahlen bleiben verborgen.

**Löschen einer Zielseite.** Erst ab 1d und nur mit dem erforderlichen Recht darf die Redaktion die ausdrücklich gewählte Variante löschen. Zuvor müssen alle betroffenen Verwendungen und mögliche Rückfälle auf andere Varianten geklärt sein. Bekannte Verweise sind vorab separat zu entfernen oder umzuhängen. Bei Restverweisen oder unvollständiger Prüfung bleibt das Löschen gesperrt. Es gibt keine automatische Bereinigung anderer Dokumente.

### 5.2 Detailseite als visueller Editor

[Eigene Kachelseite](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-5514) · [Gemeinsam genutzte Liste](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=823-8286) · [Fremde Seite](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-6904)

| Links · Elemente | Mitte · App-Vorschau | Rechts · Eigenschaften |
| --- | --- | --- |
| Zurück zur Übersicht, Suche, Navigationsseiten, Statische Seiten, Inhalte, Module und weitere Ziele | Pfad, Bearbeiten oder Vorschau, Smartphone im Design des Mandanten, Einfügepositionen und ausgewählter Eintrag | Seitenvariante, Organisation, Darstellungsform und Eigenschaften der Auswahl |

In **Bearbeiten** wählt ein Klick das Element aus. Einträge lassen sich hinzufügen, verschieben, duplizieren und entfernen. Neben Drag-and-drop gibt es eine per Tastatur bedienbare Alternative. In **Vorschau** öffnet ein Klick das Ziel. Bearbeitungswerkzeuge und private Entwürfe verschwinden. Fremde Seiten zeigen eine Leseansicht ohne aktive Bearbeitungswerkzeuge.

Die Vorschau zeigt den Aufbau, die für den geprüften App-Stand bekannten Darstellungen, die Ziele und die Auswirkungen auf weitere Verwendungen. Sie kennzeichnet Beispieldaten und unbekannte Darstellungen. Gerätespezifische Details, Personalisierung und das tatsächliche Navigationsverhalten werden in der Test-App abgenommen.

Kacheln und Listen sind zwei Darstellungen derselben fachlichen Sammlung. **🔒 Darstellungswechsel gesperrt.** Bestehende Seiten zeigen ihre Darstellungsform an. Die spätere Umwandlung muss Reihenfolge, Ziele, Status, Verweise, Einleitungen und Zusatzinhalte erhalten. Ein Kachelbild muss nach dem Wechsel zur Liste und zurück wieder verfügbar sein. Auch lokale Personalisierungen können von Titel oder Screenreader-Text abhängen.

### 5.3 Grafik einer Kachel

[Grafikquelle](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-7566) · [Icon-Auswahl](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-8078) · [Bildkachel](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-8610) · [Unbekanntes Icon](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-9103)

Auf der Startseite und auf Navigationsseiten zeigt die rechte Spalte unter **Grafik** zuerst das vorhandene Motiv und seine Quelle. Darunter folgen die zur Quelle passenden Felder, der optionale sichtbare Titel und der Screenreader-Text. Das Ziel bleibt unabhängig bearbeitbar.

| Auswahl | Verhalten im Formular |
| --- | --- |
| **Icon** | Durchsuchbares Raster mit Vorschau und Herkunft, einschließlich „App-eigene Icons“. Voreinstellung „App-Standard“ speichert nur `iconName`. Eine explizite Bibliothek über `iconSet` ist nur bei Unterstützung durch die gewählte App-Version wählbar. |
| **SVG per URL** | `svg` mit Vorschau. 🔒 Gesperrt, wenn die Kachelkomponente dieses Feld nicht auswertet. |
| **Kleines Bild** | Bildadresse in `icon`. Das Bild nimmt den Platz des Symbols ein. |
| **Bildkachel** | Vollständiges Motiv in `tile`. Bild in den vorhandenen Proportionen einpassen, weder beschneiden noch einfärben. Enthält das Motiv bereits Schrift, darf der sichtbare Titel leer bleiben. Einen vorhandenen Titel weiterhin anzeigen. |

**Bildkacheln bleiben regulär bearbeitbar.** „Bild ersetzen“ ändert nur die Bildquelle. Bei fehlendem Screenreader-Text auf die fehlende Beschriftung hinweisen. Vor einer Umbenennung warnen, wenn die App Titel oder Screenreader-Text zur Wiedererkennung personalisierter Kacheln nutzt. Keine automatische Umwandlung beim Öffnen, Verschieben oder Speichern.

**Gemischte Daten erhalten.** Im geprüften Gubener Stand hat `iconName` Vorrang vor `svg`, dann folgen `icon` und `tile`. Ein vorhandenes `tile` steuert zusätzlich die Größe, selbst wenn ein anderes Motiv erscheint. Das Formular zeigt in diesem Fall „Große Kachel“ und die wirksame Grafik getrennt. Beim Quellenwechsel die betroffenen Felder und die neue Vorschau vor der Bestätigung zeigen. Ohne eindeutige Abbildung bleibt der Wechsel 🔒 gesperrt. Alle Originalfelder bleiben im JSON bearbeitbar.

**Welche Icons angeboten werden.** Maßgeblich sind der zugeordnete App-Build, die gewählte Konfigurationsvariante und die konkrete Komponente. Bei fester Bibliothek zeigt das Studio deren Namen an. Bei konfigurierbaren Apps berücksichtigt es `globalSettings.settings.iconFamilies` als Einzelwert oder geordnete Liste, die Vorgaben des Builds und dessen Namenszuordnungen. In Guben haben eingebettete SVGs bei gleichem Namen sogar Vorrang vor einem expliziten `iconSet`. Nur tatsächlich erreichbare Varianten anbieten. Dafür genügt der Nachweis für den zugeordneten Build. Eine automatische Erfassung sämtlicher Release-Zweige ist nicht erforderlich. App-eigene Symbole werden mit ihrem vorhandenen Namen gespeichert. 🔒 Neue fest eingebettete Symbole erfordern einen passenden App-Build.

Fehlt der Nachweis für eine Variante, bleiben der Originalwert und „Vorschau nicht verfügbar“ sichtbar. Nur die ungesicherte grafische Auswahl sperren. Kein Ersatz durch ein ähnlich benanntes Studio-Icon. In der Tableiste reguläre und ausgewählte Grafik sowie `themeImages` gemäß Tab-Komponente getrennt berücksichtigen. Keine Bildkachel als Tab-Icon anbieten. Drawer-Icons bleiben gesperrt.

### 5.4 Bilder auswählen, ersetzen und entfernen

Für Bildkacheln und kleine Bilder verwendet das Studio den [gemeinsamen Mediendialog](media-management.md#medienauswahl-in-inhaltsplugins). Bei SVG-Dateien stehen nur die Wege offen, die sowohl der Mediendialog als auch die gewählte App-Version unterstützen.

- **Bild auswählen** öffnet je nach Berechtigung die Auswahl über Mediathek, Upload oder Link.
- **Bild ersetzen** öffnet denselben Dialog. Als Zielverhalten ist das bisherige Medium vorausgewählt, sofern es in der Mediathek zugeordnet werden kann. Bei externen Bildern zeigt der Dialog die bisherige Adresse. Erst „Medium übernehmen“ ersetzt die Quelle im Entwurf. Abbrechen oder eine fehlgeschlagene Auswahl lässt den bisherigen Eintrag unverändert.
- **Bild entfernen** löst ausschließlich die Verknüpfung dieser Kachel. Das Original in der Mediathek und weitere Verwendungen bleiben erhalten.

Für neue Verknüpfungen wird die dauerhafte Auslieferungsadresse gespeichert. Bestehende externe URLs bleiben ohne ausdrückliche Änderung unverändert und im JSON bearbeitbar. Das Studio importiert sie nicht automatisch in die Mediathek.

### 5.5 Iconbibliotheken unter Allgemein

Unter **Anwendungen → App → Allgemein → Design → Icons** zeigt das Studio die [Bibliotheken der gewählten App-Version](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-9734). Bei konfigurierbaren Varianten kann die Redaktion unterstützte Bibliotheken hinzufügen und die Suchreihenfolge ändern. Bei fest eingebauter Bibliothek bleibt die Auswahl 🔒 gesperrt. Die Icon-Auswahl für Kacheln und Tabs nutzt diese Einstellungen und zeigt app-eigene Symbole separat an.

## 6. Hauptnavigation

[Einspaltige Hauptnavigation in Figma](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-11655) · [Klickbarer Prototyp](https://www.figma.com/proto/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-11655)

Unter **Aktive Navigation** steht eine einzige Auswahl für die wirksame Variante. Darunter folgen die beiden unabhängig bearbeitbaren Bereiche. Die App bezeichnet das Seitenmenü als „Drawer“.

### 6.1 Anzeige und Plattformen

```text
Aktive Navigation
  ◉ Tableiste
  ○ Seitenmenü

Tableiste                  Aktiv für 5.0.0
  Einträge bearbeiten

Seitenmenü                 Inaktiv für 5.0.0
  Einträge bearbeiten
```

Die App wählt über `globalSettings.navigation` genau eine Hauptnavigation, `tab` oder `drawer`. Neue Mandanten starten mit der Tableiste. Bis 1d zeigt Studio nur den wirksamen Modus. Ab 1d gilt die gemeinsame Auswahl für beide Plattformen. Getrennte Betriebssystemoptionen und gekoppelte Schalter entfallen. Der Wechsel erhält beide Konfigurationen.

Die früheren Figma-Entwürfe für [Umschaltzustände](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-9736), [Drawer](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-12169), [Tableiste](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-13099) und [Sperrhinweise](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=822-6470) zeigen noch die überholte doppelte Auswahl.

**Inaktiv gilt nur für die gewählte App-Version.** Verwendet 5.0.0 den Drawer und 4.5.0 eine gemeinsame unversionierte Tableiste, verändert das Speichern der Tableiste bereits die Navigation von 4.5.0. Vor diesem Speichern nennt Studio die betroffenen Bereiche und verlangt die Bestätigung der öffentlichen Wirkung. Ungeklärte Auswirkungen verhindern die betroffene Änderung.

#### Vor dem Aktivieren

[Wechsel und Auswirkungen auf die Startseite](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-11157) · [Aktivierung gesperrt bei fehlendem Ziel](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-11681)

Die Auswahl ändert zunächst nur die Vorschau. Studio zeigt für alle betroffenen Versionsbereiche, welche Navigation aktiv würde, welche Ziele fehlen und welche Startseitenabschnitte hinzukommen oder entfallen. Beim Wechsel zur Tableiste können Service und „Über die App“ verschwinden. Deren Konfiguration bleibt erhalten.

Änderungen an der Zielnavigation zuerst separat speichern und zurücklesen. Anschließend prüft der Host die wirksamen Quellen, Revisionen, Pflichtangaben und erreichbaren Einstiege einschließlich belegter App-Standardwerte erneut. Ein unvollständiges Ziel, ein ungeklärter Einstieg oder ein Konflikt verhindert die Umschaltung. Erst nach Bestätigung ändert der Host ausschließlich `globalSettings.navigation` und liest die Variante zurück. Scheitert dieses letzte Rücklesen, ist der Modus **noch zu prüfen**. Keine automatische Wiederholung und keine Zusage, welcher Modus aktiv ist.

### 6.2 Einträge bearbeiten

Der ausgewählte Eintrag klappt unmittelbar in seiner Liste auf. Alle Felder folgen in einer Spalte. Die übrigen Einträge bleiben in ihrer Reihenfolge sichtbar. Die Aktion „Entfernen“ steht am Ende des Formulars.

| Eigenschaft | Tabbar | Drawer-Menü |
| --- | --- | --- |
| Umfang | Vier oder fünf Tabs bei Neuanlage oder geänderter Anzahl | Beliebig viele redaktionelle Einträge |
| Beschriftung und Ziel | Bei individuellen Tabs bearbeitbar, Zielwechsel ab 1d nach Prüfung | Bearbeitbar |
| Reihenfolge | Ab 1d nach Prüfung verschiebbar | Redaktionelle Einträge verschiebbar |
| Icon und Icon bei Auswahl | Konfigurierbar für unterstützte Varianten | Keine grafische Auswahl |
| Text für Screenreader | Optional abweichend, sonst Beschriftung | Aktuell die sichtbare Beschriftung |
| Hervorhebung | Optional für einen Tab | Keine entsprechende App-Funktion |

Die Anzahl und Reihenfolge der Tabs sind bis 1d geschützt. Bei vier Tabs ist das ersatzlose Entfernen gesperrt, bei fünf das Hinzufügen. Die Anzeige nennt Anzahl und Grund. Bei neuen Mandanten ist die Startseite der erste Tab. Verschieben, Ersetzen oder Entfernen des ersten Tabs bleibt gesperrt, bis App-Start, Deep-Links, Indexverweise und Positionsansagen für den betroffenen App-Stand nachgewiesen sind. Das Entfernen eines Tabs erhält die Zielseite.

**Bestandsschutz.** Die Grenze von vier bis fünf Tabs ist eine Studio-Vorgabe für neue oder in der Anzahl geänderte Tableisten. Im geprüften Bestand kommt auch eine Dreierleiste vor. Eine solche Variante mit Hinweis öffnen und die freigegebenen Eigenschaften auch im JSON-Modus bearbeiten lassen. Die Sperre der Tabstruktur bis 1d gilt weiterhin. Kein automatisches Auffüllen, Kürzen oder Ersetzen von Standard-Tabs. Beim Ändern der Anzahl die Zielgröße vier oder fünf prüfen. Vor Sortierung oder Entfernen auch indexbasierte Verweise wie `targetTabIndex` prüfen.

**Heutiges App-Verhalten.** Im geprüften App-Stand verweist die Deep-Link-Konfiguration fest auf `Stack0` mit `Home`. Unbekannte Standardnamen können beim Aufbau entfallen. Vordefinierte Standard-Tabs können feste Ansagen wie „Tab 2 von 5“ enthalten. Deshalb sind bei Strukturänderungen die tatsächlich erzeugten Tabs und ihre Ansagen zu prüfen. Im Drawer sind die vorgegebene Startseite und die von der App ergänzten Einstellungen als App-Vorgaben gekennzeichnet. Das seitliche Menü aus `navigation` ist von der Informationsliste `about` zu unterscheiden.

### 6.3 Verwendungen vor Strukturänderungen prüfen

Vor Verschieben, Ersetzen oder Entfernen eines Tabs und vor dem Ersetzen oder Löschen einer Seite zeigt Studio die betroffenen Verwendungsorte und Varianten. Die Prüfung umfasst gemeinsam genutzte Seiten, eingehende Links, `targetTabIndex`, Deep-Links, den App-Start und Positionsansagen für Screenreader. Das Entfernen eines Verweises löscht niemals die Zielseite.

Bei ungeklärten Abhängigkeiten oder drohenden falschen Zielen sperrt der Server nur die betroffene Strukturänderung, auch im JSON-Modus. Er nennt die Ursache und die auflösbaren Fundstellen. Keine automatische Umschreibung mehrerer Dokumente. Unabhängige Text- und Grafikänderungen bleiben möglich. Für den ersten Tab gelten zusätzlich die Nachweise aus Abschnitt 6.2. Ein geänderter Anzeigetitel lässt den technischen Dateinamen unverändert. Soll sich der Schlüssel ändern, erst die neue Variante anlegen, dann die Verweise einzeln umstellen und zuletzt die bisherige Variante gesondert prüfen.

## 7. Gemeinsamer Editor für Navigationsziele

[Formular](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-15418) · [JSON](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-15983) · [Klickbarer Dialog](https://www.figma.com/proto/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-15418)

Tabbar, Drawer, Kachel und Listenzeile nutzen dieselbe Zielauswahl. Der Eintrag zeigt eine kurze Zusammenfassung des Ziels und seiner wichtigsten Filter. „Navigationsziel auswählen“ oder das Bearbeiten-Symbol öffnet den Dialog. Unter den Einstellungen folgt die Ergebnisvorschau. „Ziel übernehmen“ kehrt zum Eintrag zurück. Erst „Speichern“ im übergeordneten Editor schreibt die Änderung. Ab Lieferabschnitt 2 gilt für Kacheln und Listenzeilen zusätzlich der jeweilige Veröffentlichungsstatus.

### 7.1 Formular

Die Auswahl eines Zieltyps bestimmt die weiteren Felder. Einfache Ziele benötigen nur eine Auswahl. Bei dynamischen Listen legt die Redaktion die Abfrage über fachliche Begriffe fest. Die folgenden Beispiele sind je Bildschirm, Einstiegsart und App-Version zu prüfen.

| Ziel | Typische Einstellung |
| --- | --- |
| Startseite | Keine zusätzliche Abfrage |
| Navigationsseite oder Statische Seite | Suche nach der konkreten Seite, bei Bedarf nach Organisation eingrenzen |
| Nachrichten | Kategorien, Datenanbieter, Ausschlüsse, Zeitraum, Einträge je Ladevorgang |
| Veranstaltungen | Kategorien, Ort, Datenanbieter, Zeitraum, Sortierung und Ladeumfang |
| Orte | Kategorien, Datenanbieter, Ort, Startansicht als Liste oder Karte |
| Touren | Kategorien, Datenanbieter, Ort und Sortierung |
| Modul, App-Funktion oder Webseite | Verfügbarer Einstieg, gegebenenfalls Zielparameter oder URL |

Ein Organisationsfilter bei der Seitensuche begrenzt die angezeigte Auswahl. Ein Inhaltsfilter bestimmt das Ergebnis in der App. Beides ist von der Berechtigung zur Pflege einer Seite unabhängig.

**Heutiges App-Verhalten.** Gespeicherte Filter der App-Nutzer können übergebene Werte überschreiben. Eine Vorauswahl garantiert daher keine feste Eingrenzung. Eine Option „Fest vorgegeben“ sollte erst mit nachgewiesener Unterstützung aktiv werden. Inhaltsfilter sind keine Zugriffskontrolle.

### 7.2 JSON und verlustfreier Moduswechsel

[Zusatzparameter im Formular](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-16540) · [Derselbe Parameter im JSON](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-17105) · [Syntaxfehler](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-17665) · [Sonderkonfiguration](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-18192)

Formular und JSON bearbeiten einen gemeinsamen Entwurf. Im Zieldialog umfasst JSON den ausgewählten Zielteil. Zusätzlich ist eine vollständige JSON-Bearbeitung auf Ebene der Konfiguration erforderlich, damit auch Eigenschaften außerhalb des Ziels zugänglich sind. Ein Tab verwendet beispielsweise `screen` und `params`, der Drawer übergibt weitere Eigenschaften direkt am Eintrag, Kacheln und Listenzeilen verwenden `routeName` und `params`. Die App führt bereits unterstützte Abfragen aus. Freier GraphQL-Code ist kein Eingabeformat.

Beispiel für den Zielteil eines individuell konfigurierten Tabs „Termine“ mit fiktiven Kategorie-IDs.

```json
{
  "screen": "Index",
  "params": {
    "title": "Kultur",
    "query": "eventRecords",
    "queryVariables": {
      "categoryIds": ["12", "17"],
      "location": "Wiesenau",
      "order": "listDate_ASC",
      "limit": 15
    }
  }
}
```

| Zustand | Verhalten |
| --- | --- |
| Alle Eigenschaften darstellbar | Wechsel in beide Richtungen mit demselben Entwurf und derselben Vorschau |
| Zusätzlicher Parameter wie `onlyUniqEvents` | Hinweis im Formular, Parameter beim Ändern anderer Felder erhalten und im JSON hervorheben |
| Unbekannter Zieltyp | Formular gesperrt, JSON zugänglich, fehlende fachliche Prüfung kenntlich machen |
| Fehlerhaftes JSON | Fehlerstelle und Korrekturhinweis anzeigen, Entwurf erhalten, Wechsel ins Formular und Übernahme sperren |
| Zielwechsel mit möglichem Datenverlust | Betroffene Angaben benennen und Bestätigung einholen. Abbrechen erhält das bisherige Ziel. |
| Ziel nachweislich inkompatibel | 🔒 Als neues Formularziel gesperrt. Bestehende Sonderkonfiguration im JSON-Modus mit Warnung bearbeiten. |
| Änderung außerhalb des erlaubten Bereichs | 🔒 In beiden Modi gesperrt. Keine fremden Werte in Fehlermeldungen ausgeben. |

Der JSON-Modus bietet Zeilennummern, Syntaxhervorhebung und Formatierung. Gültige Syntax allein belegt weder eine funktionierende App-Route noch eine zulässige Änderung. Der Server muss das freigegebene Ziel, Organisationsrechte und Versionskontext für beide Modi prüfen. Der [Feldvertrag](../../openspec/changes/add-app-configuration-module-contract/design.md) und die Zuständigkeiten aus Abschnitt 7.4 gelten auch für Sonderparameter. Das Erhalten unbekannter Schlüssel und das aktive Ändern dieser Schlüssel sind getrennte Fälle.

### 7.3 Ergebnisvorschau

[Übernommene Ziele im Vergleich](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-9739) · [Ziel mit Zusatzparameter](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-14492) · [Sonderziel](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-14955)

Die Vorschau aktualisiert sich nach Änderungen. Sie unterscheidet Laden, Treffer, leere Ergebnisse, Abfragefehler und technisch nicht darstellbare Ziele. Null Treffer sind zulässig, beispielsweise vor Veröffentlichung der ersten Veranstaltung. Eine Gesamtzahl erscheint nur bei belastbarer Angabe der Datenquelle. Bei einem Fehler darf die Vorschau keine alten Ergebnisse als aktuell ausgeben.

### 7.4 Vollständige JSON-Bearbeitung für den Bestand

[Vollständiges Dokument „homeService“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-10021) · [Freigegebener Teilbereich „globalSettings.homeScreenConfig“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-10588)

Im Kopf des jeweiligen Editors öffnet **JSON bearbeiten** die wirksame Konfiguration. Die Auswahl zeigt den exakten Dokumentnamen, den Gültigkeitsbereich und bei mehreren Quellen die gerade bearbeitete Quelle. Bei einer Kachelseite lassen sich beispielsweise die Kachelliste und das ergänzende Inhaltsdokument getrennt wählen. Der Einstieg **Weitere JSON-Konfigurationen** zeigt nur Dateien und Varianten, für die das jeweilige Leserecht besteht. Das gilt auch bei fehlendem Formular oder unbekanntem Verwendungsort.

Die folgenden Beispiele beschreiben den Mindestumfang bis zur Ablösung des bisherigen Pflegewegs. Für jede Quelle genügt ein gezieltes Formular mit Zugriff auf das zugehörige JSON oder die berechtigte JSON-Bearbeitung allein. Eine automatische Erzeugung von Formularen für alle beobachteten Schlüssel ist nicht vorgesehen.

| Bereich | Was im JSON-Modus sichtbar und bearbeitbar sein muss |
| --- | --- |
| Hauptnavigation | Nur hier und erst ab 1d den Modus `globalSettings.navigation` nach der Aktivierungsprüfung ändern. Vollständiges `tabNavigation` mit Farben, `themeColors`, `tabBarIconFillOnFocus` und gemischten `tabConfigs` aus Standardnamen und Objekten. Auch `stackConfig`, `tabOptions`, `tilesScreenParams`, Bildvarianten, Icon- und Textstile sowie unbekannte Eigenschaften erhalten. |
| Drawer und Informationsmenüs | `navigation` einschließlich der ursprünglichen Objektschlüssel, Reihenfolge und direkt eingebetteten Parameter. `about` und `homeAbout` separat anbieten. Den effektiven Rückfall anzeigen, ohne die Quelle umzubenennen. |
| Startseite | `globalSettings.homeScreenConfig` einschließlich Wiederholungen, Typen, Abfragen und `publicJsonFile`, die zugehörigen `sections`, Widget-Konfigurationen und referenzierten Inhalte wie `homeButtons`, `homeLiveTicker`, `homeCarousel` und `homeDisturber`. Auch abweichend benannte Dateien, verschachtelte Aktionen und Zeiträume erfassen. |
| Kachelseiten | `homeService` und frei benannte Arrays, `routeName`, `params`, Bilder, `tile`, Icons, SVG, Stile und Spaltenangaben. Begleitdokumente `<Name>Content` mit `forAbove`, `forBelow` und den jeweiligen Vollbreitenoptionen erhalten. |
| Listenseiten | `NestedInfo` mit `params.name`, Seitentitel, `content` als HTML-Verweis, `children`, `subQuery` und Eigenschaften pro Kind. Eigenständige Listenformate wie `about` behalten ihre ursprüngliche Form. |
| Ziele in allen Bereichen | Verschachtelte Objekte und Arrays, unter anderem `query`, `queryVariables`, `queryOptions`, `subQuery`, `rootRouteName`, `targetTabIndex`, Web-, PDF-, Formular- und Modulziele. Die App wertet je Einstieg unterschiedliche Schlüssel aus. |
| Sonstige nicht modulspezifische App-Konfiguration | Auch globale Einstellungen ohne eigenes Formular, Design, Einführungsfolien und bislang unbekannte Varianten müssen über ihren zuständigen Bereich oder den JSON-Einstieg erreichbar bleiben. Interne Server- und Dienstkonfigurationen sind keine öffentlichen App-Einstellungen. |

**Abgrenzung zu Modulen.** Ein Feld darf hier nur entfallen, wenn seine Bearbeitung für die betreffende Variante in einem anderen Studio-Bereich tatsächlich nachgewiesen ist. Eine geplante Modulmaske genügt nicht. Beispielsweise bleibt ein Veranstaltungsfilter einer einzelnen Kachel im Navigationseditor, auch wenn die allgemeinen Veranstaltungseinstellungen ein Modul pflegt. Bei gemischten Dateien wie `globalSettings` bearbeitet Studio die berechtigten Teilbäume und erhält die übrigen unverändert. Ein Verweis führt zum zuständigen Modul. Weder der Dateiname noch ein unbekanntes Feld begründen zusätzliche Rechte.

**Zuständigkeit im vorhandenen Feldregister.** Der Host prüft Mandant, Quelle, Variante, Pfad, aktives Plugin und die zugehörigen Lese- und Schreibrechte. Das gilt auch für neue oder entfernte Pfade, ersetzte Elternobjekte und verschobene Listeneinträge.

| Quelle | Umfang der Bearbeitung |
| --- | --- |
| Vollständig zugeordnete Navigationsdatei | Das gesamte Dokument einschließlich unbekannter Parameter ist im bestätigten Umfang bearbeitbar. |
| Gemischte Datei wie `globalSettings` | Nur die für diesen Beitrag freigegebenen Felder und Teilbäume anzeigen und ändern. Fremde Geschwister serverseitig unverändert erhalten. |
| Geschützte Werte | Bestehende Schutzregeln gelten auch für Rohtext, Vergleich und Konfliktantwort. Beispielsweise darf der hinterlegte Messdienstschlüssel des Wettermoduls nie erscheinen. |
| Ungeklärte Zuordnung | Keine Schreibfreigabe. Den bisherigen Pflegeweg erhalten und die Lücke vor Ablösung schließen. |

Unbekannte Eigenschaften innerhalb eines bestätigten Bereichs dürfen bearbeitet werden, soweit kein speziellerer Schutz greift. Der JSON-Modus darf fachliche Sperren, etwa für den Moduswechsel oder das Löschen, nicht umgehen.

### 7.5 Regeln gegen Datenverlust

1. **Original lesen.** Die Datei nach Mandant, exaktem Namen, ID und Version mit Revision laden. Die öffentliche, bereits aufgelöste App-Antwort reicht als Bearbeitungsgrundlage nicht aus. Ohne Änderung keinen Schreibvorgang auslösen.
2. **Nur die beabsichtigte Änderung übernehmen.** Formularfelder im bestehenden Objekt aktualisieren. Unbekannte Geschwister, Reihenfolge, Wiederholungen, Zeichenketten statt Zahlen, `false`, `0`, `null`, leere Werte und fehlende Schlüssel unterscheiden. Weder App-Standardwerte noch automatisch eingefügte Menüeinträge in die Quelle zurückschreiben. Beim Sortieren den vollständigen Eintrag samt Zusatzfeldern mitführen.
3. **Rohtext bei Sonderfällen erhalten.** Doppelte Schlüssel, ungültiges JSON und nicht verlustfrei darstellbare Zahlen vor einer normalisierenden Verarbeitung erkennen. Formularwechsel, Formatierung und automatisches Speichern bleiben dann gesperrt. Eine gezielte Rohtextreparatur setzt vollständige Lese- und Schreibrechte für den betroffenen Umfang und den sicheren Ausschluss geschützter Werte voraus. Bei unklaren Grenzen zeigt Studio nur den Befund.
4. **Prüfen und vergleichen.** Vor dem Übernehmen geänderte und entfernte Pfade zeigen. Den Unterschied zwischen fehlender Vorschau und unzulässiger Änderung erklären. Vorherigen Stand bei Abbruch behalten. Nie automatisch unbekannte Ziele, Schreibweisen oder leere Dokumente bereinigen.
5. **Konflikte stoppen.** Der vorhandene Mainserver-Abgleich prüft Berechtigung und Ausgangsrevision. Bei Konflikten neu lesen und Änderungen vergleichbar machen. Nach dem Schreiben die konkrete ID erneut lesen und alle unveränderten Bereiche einschließlich der Reihenfolge vergleichen. Keine vollständigen Konfigurationen in Protokolle übernehmen.

**Mehrere Quellen.** Studio meldet je Dokument, ob der Stand bestätigt, unverändert, fehlgeschlagen oder noch zu prüfen ist. Erst das unabhängige Rücklesen bestätigt den Erfolg. Bei Teilerfolg bleiben offene Änderungen erhalten. Vor einem erneuten Versuch die betroffenen Revisionen neu laden und bereits bestätigte Änderungen nicht wiederholen. Keine gemeinsame Transaktion voraussetzen.

## 8. Startseite als visueller Editor

[Dreispaltiger Startseiteneditor](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-8734) · [Zweiter Veranstaltungsblock mit eigenem Filter](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-9376)

Die Startseite verwendet denselben dreispaltigen Aufbau wie eine Navigationsseite. Die mittlere Fläche zeigt das aktuelle App-Design und den wirksamen Aufbau. Zwei Zustände bestimmen die Bearbeitung.

- **Standardaufbau verwenden.** Bei fehlender, leerer oder auf `null` gesetzter Liste `globalSettings.homeScreenConfig` zeigt Studio den Standardaufbau. Für Nachrichten, Orte und Touren sowie Veranstaltungen ändern die Schalter die jeweiligen `sections.show*`. Reihenfolge und Anzahl sind hier vorgegeben. Normale Bearbeitung legt keine Liste an.
- **Eigenen Aufbau erstellen.** Ab App 4.3.0 übernimmt Studio auf ausdrücklichen Wunsch den wirksamen Standardaufbau als lokale Ausgangsliste. Studio übernimmt Reihenfolge, Sichtbarkeit und Quellen einschließlich der nur im Drawer sichtbaren Bereiche. Ein bisher durch `sections.showEvents: null` ausgeblendeter Veranstaltungsblock erhält zum Beispiel ausdrücklich `show: false`. Vor dem ersten Speichern zeigt Studio den Vergleich und die Wirkung auf ältere Apps. Erst die Bestätigung schreibt die nicht leere Liste in die bestehende Variante. Abbrechen erhält den bisherigen Stand. Kann Studio einen Abschnitt nicht sicher übernehmen, bleibt die Umstellung gesperrt.

Mit eigenem Aufbau lassen sich Abschnitte sortieren, ergänzen und entfernen. Beim Entfernen des letzten Abschnitts zeigt Studio vor einer gesonderten Bestätigung die Rückkehr zum Standardaufbau. Die Einstellungen für ältere Apps bleiben bei der Umstellung unverändert.

| Links · Elementbibliothek | Mitte · Canvas | Rechts · Eigenschaften |
| --- | --- | --- |
| Nach Funktion gruppierte Elemente, Suche, Verwendungshäufigkeit, Hinweis bei Einschränkungen | Elemente einfügen, auswählen, sortieren und ausblenden, zwischen Bearbeitung und Vorschau wechseln | Vertikal angeordnete Einstellungen des Abschnitts, etwa Überschrift, Datenquelle, Anzahl und Filter |

**Lokale und gemeinsame Einstellungen.** Beim Duplizieren übernimmt der Abschnitt die Einstellungen und behält seine verknüpfte Quelle. Vor deren Bearbeitung zeigt Studio die weiteren Verwendungen. Die Redaktion kann den Abschnitt ändern, ohne die verknüpfte Quelle zu verändern.

Im eigenen Aufbau ändert die Redaktion bei Veranstaltungen sowie Orten und Touren Überschrift und Button-Text am einzelnen Abschnitt über `title` und `buttonTitle`. Auch bei bisher geerbten Texten entsteht dabei nur ein lokaler Wert. „Standardwert verwenden“ entfernt ausschließlich die gewählte lokale Angabe. Gemeinsame Texte unter `sections` sind ausdrücklich als Standardwerte gekennzeichnet. Vor ihrer Änderung zeigt Studio die betroffenen Abschnitte. So kann die erste Veranstaltungsliste „Konzerte“ heißen, während die zweite weiterhin „Termine“ anzeigt.

### 8.1 Möglichkeiten und Grenzen der heutigen App

| Element | Mehrfachverwendung und Einschränkungen |
| --- | --- |
| Nachrichten | Eigene Kategorien und Abfrageparameter je Abschnitt |
| Veranstaltungen | Eigene Überschrift, Button-Text und Abfrageparameter. Der weiterführende Button übernimmt nicht automatisch alle Abschnittsfilter. |
| Orte und Touren | Eigene Überschrift, Button-Text und Parameter der kombinierten Abfrage, etwa IDs oder Bildpflicht. Die separate Ortsliste bietet andere Filter. |
| Karussell, Laufschrift, Störer und Buttons | Unterschiedliche Inhalte über eigene `publicJsonFile`-Verweise. Einzelne Einstellungen wie Überschriften können global sein. |
| Service-Kacheln und Informationsliste „Über die App“ | Eigene Datenquellen möglich. Auf der Startseite erscheinen diese Abschnitte derzeit nur im Drawer-Modus. |
| Widgets | Wiederholte Abschnitte verwenden dieselbe globale Widget-Konfiguration. Studio lässt zunächst einen Widget-Bereich zu. |

Die Bibliothek lässt unterstützte Elemente nach dem Einfügen verfügbar. Bei Tabbar-Navigation erklärt ein Schloss an den betroffenen Startseitenelementen die Einschränkung. Sie gilt nicht pauschal für eigenständige Kachel- oder Listenseiten.

**Versionsgrenze.** Ab App 4.3.0 kann `globalSettings.homeScreenConfig` die Abschnitte und ihre Reihenfolge vorgeben. Ohne diese Liste und bei einer leeren Liste greift der Standardaufbau. Ältere Apps verwenden den Standardaufbau mit den dafür unterstützten Einstellungen. Eine leere Arbeitsfläche darf deshalb nicht als garantiert leere veröffentlichte Startseite dargestellt werden.

**Bisheriger Nachweis.** Ein isolierter Test der lokalen Aufbaulogik mit je zwei Exemplaren aller zehn Abschnittstypen erzeugte 20 eindeutige Schlüssel. Im Drawer-Modus wurden 20 Elemente erzeugt, im Tabbar-Modus 16. Die beiden Exemplare von Service und „Über die App“ entfielen jeweils. Das Rendering mit produktiven Daten auf iOS und Android ist damit noch nicht geprüft.

## 9. Einordnung in die bestehende Planung

Für [Navigation #2183](../../openspec/changes/add-app-navigation-configuration/proposal.md) und [Startseite #2187](../../openspec/changes/add-app-home-configuration/proposal.md) gilt der gemeinsame Einstieg **Anwendungen → App → Seiten & Navigation**. Die abweichenden Ortsangaben der Folge-Issues zu #2180 sind vor der Umsetzung nachzuführen. Die bestehenden Plugins bleiben fachlich zuständig.

Für die Umsetzung sind der [gemeinsame Navigationsvertrag](../../openspec/changes/add-shared-app-configuration/specs/plugin-platform/spec.md), die [Referenz der statischen App-JSONs](./static-jsons-mainserver-app.md) und die [IAM-Zugriffsumfänge](./iam-authorization-api-contract.md) maßgebliche Ausgangspunkte. Die bestehenden Host-Funktionen für Variantenauswahl, Rechteprüfung, Konflikterkennung und Rücklesen sollen weiterverwendet werden.

### Entscheidungen und Nachweise je Abschnitt

| Wann | Wer liefert was? | Was passiert, wenn der Nachweis fehlt? |
| --- | --- | --- |
| 0 | Betrieb benennt Testmandant, berechtigten Zugang und tatsächlich eingesetzte Mainserver-Version. App-Team bestätigt Build und bekannte Einstiege je Plattform. | Mit synthetischen Daten entwickeln. Nur explizite Vorschau anbieten, ungesicherte Verwendungen kennzeichnen. |
| 1a und 1b | Entwicklung und Modulverantwortliche bestätigen je Quelle die bearbeitbaren Felder, Sonderparameter und zuständigen Editoren. Die Redaktion prüft am Testmandanten einen Menü- und einen Seitenwechsel. | Ungeklärte Bereiche bleiben vor Änderungen geschützt. Der bisherige Pflegeweg bleibt verfügbar. |
| 1c | App-Team und Redaktion vergleichen je Listenart den Abschnitt und das Ziel von „Alle anzeigen“ mit denselben Testdaten. | Abweichungen zeigen. Eine ungeprüfte Filterübernahme darf die Vorschau nicht versprechen. |
| 1d | App-Team prüft Start, Deep-Links, Indexziele und Positionsansagen je betroffenem Build. Entwicklung belegt Namensschutz, Rückfälle und Schutz vor konkurrierenden Änderungen. | Nur die jeweils ungeklärte Strukturaktion bleibt gesperrt. |
| 2 | Produktverantwortliche bestätigen Reichweite der Zuweisung, Rechte für kommunale Seitenaktionen, Rücknahme und Umgang mit Entwürfen beim Wechsel nach [Abschnitt 3](#3-organisationsrechte-und-veröffentlichung). Entwicklung und Betrieb weisen die Trennung zweier Gemeinden über alle Schreibwege nach. | Zentrale Pflege fortführen. Für die betroffene Seite keine Delegation aktivieren. |

Der Wechsel zwischen Kachel- und Listendarstellung, getrennte Plattformnavigation und unabhängige Widget-Gruppen bleiben außerhalb dieser Lieferabschnitte. Ihre technischen Voraussetzungen blockieren die zentrale Pflege nicht.

### 9.1 Technischer Nachweis und Grenzen

| Quelle | Geprüfter Stand und Befund |
| --- | --- |
| Mobile App | `smart-village-app-app`, lokaler `master` bei `3bfea584`, App 5.0.0. Geprüft wurden unter anderem `src/screens/HomeScreen.js`, `TilesScreen.js`, `NestedInfoScreen.tsx`, die Navigatoren, `tabConfig.tsx`, `ServiceTiles.js`, `ServiceTile.tsx`, `personalizedTiles.ts` und die Listenabfragen. |
| SaaS-Mainserver | Lokal verfügbarer Stand `origin/saas` bei `8c91fb93`. `app/graphql/types/query_type.rb` trennt öffentliche Versionsauflösung von autorisiertem Lesen. Für `about` wird `homeAbout` nur herangezogen, wenn es gar keine passenden Dokumente mit dem Namen `about` gibt. Eine fehlerhafte Versionsnummer kann die Auflösung verhindern. |
| Speichern | `app/graphql/mutations/create_or_update_static_content.rb` prüft JSON-Syntax und bei Inhaltsänderung per ID die `expectedRevision`. Die Mutation aktualisiert ein Dokument. Sie bietet keine gemeinsame Transaktion für mehrere Verweise und keine privaten Eintragsentwürfe. Der geprüfte Schema-Stand verwendet MySQL `TEXT` und `utf8mb3`. Größen- oder Zeichensatzfehler müssen den Entwurf erhalten. |
| Studio | Beim Review auf `main` (`09e88f921`) umfasst das [Feldregister](../../packages/sva-mainserver/src/app-configuration-register.ts) den Arbeitsbereich, Allgemein, Wetter, Orte, Veranstaltungen, Gutscheine und Nachrichten. Das [Speicherschema](../../packages/sva-mainserver/src/app-configuration.ts) weist unbekannte Feldnamen zurück. Die [GraphQL-Operationen](../../packages/sva-mainserver/src/generated/static-content.ts) laden bisher Metadaten in der Übersicht und Rohinhalt mit Revision per ID. Der Kopieraufruf setzt noch kein `preserveName`. Bestätigte JSON-Bereiche erfordern eine Erweiterung des vorhandenen Abgleichs. |

**Abfragen.** Für die vier geprüften Listenabfragen in `src/queries` der App finden sich alle verwendeten Argumentnamen in den jeweiligen SaaS-Resolvern unter `app/graphql/resolvers`. Dies ist ein Namensabgleich der Basisabfragen, kein Nachweis jeder Kombination, Berechtigung oder Filterwirkung. Bei der Startseite hat die kombinierte Abfrage für Orte und Touren eigene Variablen.

| App-Abfrage | Geprüfte Argumente im Mainserver |
| --- | --- |
| `newsItems` | `ids`, `limit`, `skip`, `dataProvider`, `dataProviderId`, `dataProviderIds`, `dateRange`, `excludeDataProviderIds`, `excludeMowasRegionalKeys`, `categoryId`, `categoryIds` |
| `eventRecords` | `ids`, `limit`, `take`, `location`, `locations`, `skip`, `order`, `categoryId`, `categoryIds`, `dateRange`, `dataProvider`, `dataProviderId`, `onlyUniqEvents` |
| `pointsOfInterest` und `tours` | Jeweils `ids`, `limit`, `skip`, `order`, `category`, `categoryId`, `categoryIds`, `dataProvider`, `dataProviderId`, `location` |

Die App übergibt zum Beispiel `offset` als `skip`. Einstellungen wie `initialFilter` für die Kartenansicht werden lokal ausgewertet. Das Studio muss im gespeicherten JSON die App-Parameter bewahren. Es darf sie nicht pauschal durch die Namen der Serverargumente ersetzen.

### 9.2 Bestandsprüfung vom 1. Januar 2027

**Kein aktueller Produktionsnachweis.** Der Quantum-Proxy lieferte beim lesenden Zugriff auf die SaaS-Datenbank wiederholt HTTP 502. Der Abgleich basiert auf dem lokalen Export vom **15. November 2026** und dem [Strukturkatalog im Repository](https://github.com/smart-village-solutions/sva-studio/blob/main/docs/reports/2026-11-15-static-json-strukturkatalog.md). Der Export enthält 866 JSON-Datensätze. Bei allen 866 stimmten Datensatz-ID, Dokumentname und Inhaltsgröße mit dem Katalog überein. Die zehn separat katalogisierten Vorlagen waren nicht Bestandteil dieses Exports.

- Von 46 Tableisten hatten 23 vier Tabs, 22 fünf Tabs und eine drei Tabs. 14 kombinierten Standardnamen und Objekte. Ein Eintrag verwendete `Screen` statt `screen`. Solche Unterschiede müssen sichtbar bleiben.
- Vier Drawer-Dokumente waren Objekte mit eigenen Schlüsseln. 247 Dokumente enthielten auf oberster Ebene Arrays mit mindestens einem `routeName`, 232 hatten solche Einträge unter `children`. Sieben Dokumente enthielten `forAbove` oder `forBelow`. Diese Strukturmerkmale allein entscheiden noch keine Modulzuständigkeit.
- Der Katalog verzeichnet 3.606 Navigationsvorkommen in 594 Dokumenten mit 271 Parameterformen. Ein Editor, der nur bekannte Formularfelder speichert, deckt diese Vielfalt nicht verlässlich ab.
- Drei Datensätze waren syntaktisch ungültig. In einer `globalSettings`-Variante kam ein Schlüssel doppelt vor. Bei den 863 syntaktisch lesbaren Dokumenten zeigte ein lokaler Vergleich nach JavaScript-Parsing und erneuter Serialisierung keine Abweichung der ausgewerteten Werte oder Reihenfolge. Doppelte Schlüssel gehen bereits beim Parsen verloren. Der gesonderte Rohtextbefund ist daher entscheidend.

**Verweise im Bestand.** Für eine angenommene App-Version 5.0.0 blieben in 45 Kommunen 749 wirksame Dokumente einschließlich der drei unlesbaren Datensätze. Geprüft wurden Einträge in Arrays auf oberster Ebene und in `children[]`. Als Treffer zählte nur eine für dieselbe Kommune aufgelöste Variante mit passender Zielform. Die Zählung umfasst auch Dokumente ohne nachgewiesenen Weg von der Startseite.

| Ziel laut Eintrag | Geprüft | Aufgelöst | Im Mandanten kein Dokument dieses Namens |
| --- | ---: | ---: | ---: |
| `TilesScreen` über `params.staticJsonName` | 68 | 54 | 14 |
| `NestedInfo` über `params.name` | 183 | 182 | 1 |
| **Gesamt** | **251** | **236** | **15** |

Die 236 aufgelösten Verweise verbinden 75 Quellen mit 229 verschiedenen Zieldokumenten in 28 Kommunen. Sieben Ziele haben mehrere Quelldokumente, 32 Ziele verweisen selbst weiter. Beispielsweise führt ein Weg vom Service-Tab über `homeService` durch vier Listen. Die 15 offenen Verweise verteilen sich auf fünf Kombinationen aus Kommune und Zielname in drei Kommunen. Auch unter den anderen Versionen der jeweiligen Kommune war kein entsprechendes Dokument im Export. Ob diese Wege heute in der App erreichbar sind, bleibt offen. Die Zählung erfasst weder alle Routen noch implizite Einstiege und ist keine Fehlerquote produktiver Apps.

**Reichweite des Standardaufbaus.** Von 75 `globalSettings`-Varianten aus 44 Kommunen enthielten neun Varianten aus sieben Kommunen eine nicht leere `homeScreenConfig`. Bei 37 Kommunen fehlte sie in sämtlichen Varianten. Deshalb gehört der bewusste Übergang zum eigenen Aufbau zu 1c.

**Unterschiedliche Versionsbereiche.** Für die angenommene App-Version 5.0.0 wurde je Kommune die passende Variante von `globalSettings` ermittelt und die [bestehende Folgedokumentregel](../../packages/sva-mainserver/src/app-version-ranges.ts) auf die jeweils verfügbare Quelle angewandt. Die Regel hätte die Bearbeitung bei `tabNavigation` in 7 von 35 Kommunen verhindert, bei `homeService` in 9 von 36, bei `about` in 3 von 25 und bei `homeAbout` in 3 von 23. Die Werte zählen jede Quelle separat. Die Rechnung prüft die Eignung der bisherigen Regel, sie belegt weder installierte App-Versionen noch Fehler produktiver Editoren.

**Vor Ablösung des bisherigen Pflegewegs.** Den aktuellen Bestand und die ausgelieferten App- und Mainserver-Versionen erneut abgleichen. Je Quelle und Variante muss für jede berechtigte Einstellung eine tatsächliche Bearbeitungsmöglichkeit über Formular und JSON, nur JSON oder ein nachgewiesenes Modul bestehen. Ein unbekannter oder nicht zugeordneter Pfad ist ein offener Befund. Der lokale Vergleich ersetzt keinen Speichertest des künftigen Editors.

### 9.3 Iconbibliotheken und Bildkacheln

Am 1. Januar 2027 wurden 71 Release- und vier Staging-Zweige im GitLab-Projekt `ikusei/smart-village-app-app` gelesen. Die Zahlen enthalten Test- und Entwicklungszweige. Sie beschreiben Quellcode, keine installierten Apps. Von den vier Staging-Zweigen verwenden drei den IconProvider. In `staging/studio-inspect-2635` fehlte die untersuchte Komponente.

| Release-Zweige | Befund und Beispiele |
| --- | --- |
| 50 mit festem `IconSet` | Tabler (22), FontAwesome5 (13, etwa [Bernau](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/7d71de1aa2/src/config/icons/Icon.tsx)), Ionicons (5), MaterialCommunityIcons (3), FontAwesome (3), MaterialIcons (2), FontAwesome6 (1), SimpleLineIcons (1). |
| 21 mit `IconProvider` und `item.iconSet` | [Guben](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/805cd9c4e8/src/IconProvider.tsx) verwendet standardmäßig Tabler und Ionicons. [Spremberg](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/4c4579844f/src/IconProvider.tsx) stellt FontAwesome5 voran und ergänzt [heart-filled](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/4c4579844f/src/config/icons/mappings/customSvg.tsx). [Osnabrück](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/3640c9ac73/src/config/icons/mappings/streamline.tsx) enthält eine eigene Streamline-Zuordnung. |
| 71 mit `icon` und `tile` | 63 unterstützen zusätzlich `item.svg`. Es fehlt in Amt Schlieben, Brandenburg, Unna, Mayen-Koblenz sowie `dev/testing`, `int/development`, `test/goslar` und `test/hdvt`. Siehe [Kachel](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/805cd9c4e8/src/components/screens/ServiceTile.tsx#L214) und [Icon-Auflösung](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/805cd9c4e8/src/config/icons/Icon.tsx#L254) in Guben. |

Im Export vom 15. November 2026 hatten 447 von 586 Objekten in `homeService` auf oberster Ebene ausschließlich `tile` als Grafik und keinen sichtbaren Titel. Davon hatten 438 einen Screenreader-Text und neun keinen. Weitere 16 kombinierten `tile` mit einer anderen Grafikquelle. Gezählt wurden Einträge über alle vorliegenden Varianten. Für die tatsächliche Nutzung je Gemeinde müssen die ausgelieferte Version und das wirksame Mainserver-Dokument gemeinsam geprüft werden.

## 10. Fachliche Abnahme

Die Abnahme erfolgt je Lieferabschnitt. Für noch nicht freigegebene Aktionen ist die serverseitige Ablehnung auch bei direktem Aufruf und im JSON-Modus zu prüfen. Bei sichtbaren Einschränkungen ist der Grund mit Maus, Touch und Tastatur erreichbar.

### 0 · Bestand lesen

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| Testbestand aus dem [technischen Entwurf](../../openspec/changes/add-app-navigation-configuration/design.md#prüfbestand-für-die-entwicklung) erstmals öffnen | Ohne Einrichtung des Baums erscheinen beide Wege zum selben Ziel, ein Rückverweis und eine offene Fundstelle. Keine Mutation. |
| Vorschauversion wechseln und extern einen Verweis ergänzen | Nach dem Neuladen ändern sich nur die betroffenen Varianten und Verwendungen. Alte Pfade und frühere Freischaltungen werden verworfen. |
| Ein Ziel gibt es nur in einem anderen Mandanten | Kein Treffer, kein fremder Name oder Inhalt aus der anderen Instanz. |
| Ungültige Quelle, eingeschränkte Leserechte oder abgebrochener Abruf | Erlaubte Befunde bleiben nutzbar. Es gibt keine geschützten Details, keine falsche Leermeldung und keine Löschfreigabe. |

### Gemeinsame Prüfungen ab 1a

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| In `globalSettings` einen übergeordneten Schlüssel mit fremden Feldern ersetzen | Der Host lehnt den gesamten unberechtigten Schreibversuch ab. |
| Zwischen Formular und JSON wechseln und einen Titel ändern | Zusätzliche Parameter bleiben erhalten. Bei ungültigem JSON bleibt der Eingabetext korrigierbar und kann nicht übernommen werden. |
| Vorschau 5.0.0 öffnen und „Rathaus“ bearbeiten | Die Variante ab 4.5.0 und ihre Wirkung auf ältere Apps sind vor dem Speichern sichtbar. |
| Ältere Variante bearbeiten | Die Seite öffnet schreibgeschützt. Erst Entsperren und Bestätigen erlauben das Speichern. Andere Varianten bleiben unverändert. |
| Ein unbekanntes verschachteltes Feld im JSON-Modus bearbeiten, anschließend im Formular sortieren | Der neue Wert bleibt beim zugehörigen Eintrag. Alle anderen Werte, Schlüssel und Typen bleiben unverändert. |
| Zwei Personen ändern dieselbe Variante zeitversetzt | Die zweite Speicherung erkennt die abweichende Revision. Kein unbemerkter Verlust der ersten Änderung. |
| Nur mit Tastatur arbeiten | Alle im jeweiligen Abschnitt verfügbaren Aktionen und Sperrhinweise sind erreichbar. Nach dem Bearbeiten kehrt der Fokus zur vorherigen Position zurück. |
| App-Version 5.0.0 ist bestätigt, eine Konfiguration trägt 9.9.9 | Studio startet bei 5.0.0. Ohne Bestätigung verlangt es eine Vorschauauswahl. |
| `globalSettings` ab 5.0.0 und „Rathaus“ ab 4.5.0 laden | Beide werden angezeigt. Nur die bestätigte Quelle wird geschrieben. Eine zwischenzeitlich geänderte Zuordnung stoppt das Speichern. |
| Ein geschützter Wert steht neben einem freigegebenen Pfad | Weder JSON, Vergleich noch Konfliktantwort enthalten den geschützten Wert. Bei unklarer Trennung bleibt die Rohtextreparatur gesperrt. |
| Ein Rücklesen ist unbestätigt | Studio hält die Eingabe, meldet den offenen Ausgang und gleicht vor einem erneuten Versuch den tatsächlichen Stand ab. |
| Zwei Quellen ändern, die zweite schlägt fehl | Nur die erste ist als bestätigt markiert. Der zweite Entwurf bleibt erhalten. |

### 1a · Bestehende Navigation

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| „Kontakt“ im Menü verschieben und die Beschriftung eines eigenen Tabs ändern | Der vollständige Menüeintrag behält sein Ziel und alle Zusatzfelder. Die Tabreihenfolge bleibt erhalten. |
| Bestehende Dreierleiste mit einem individuellen Tab öffnen | Der Editor zeigt die Abweichung. Eine reine Titeländerung lässt Anzahl, Standardnamen und Reihenfolge unangetastet. |
| In 5.0.0 eine inaktive Tableiste ändern, die 4.5.0 verwendet | Vor dem Speichern ist die öffentliche Wirkung für 4.5.0 zu bestätigen. Abbruch schreibt nichts. Der Modus bleibt unverändert. |

### 1b · Navigationsseiten

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| „Freizeit & Kultur“ über zwei Einstiegspunkte öffnen | Beide Wege öffnen dieselbe Seite mit zwei Verwendungsorten. Das Entfernen eines Links lässt den anderen bestehen. |
| Bildkachel ersetzen und den Dialog abbrechen | Das alte Motiv, der Titel, der Screenreader-Text und das Ziel bleiben unverändert. |
| Ein mehrfach verwendetes Bild aus einer Kachel entfernen und speichern | Das Original und alle anderen Verwendungen bleiben erhalten. |
| Bei einer Kachel mit externer Bildadresse nur das Ziel ändern | Die URL bleibt im JSON unverändert. In der Mediathek entsteht kein neues Medium. |
| Einen Rückverweis und einen ungeklärten Verweis öffnen | Der betroffene Zweig endet mit einem Hinweis. Weitere Pfade bleiben sichtbar. Kein fehlender Nachweis gilt als Löschfreigabe. |

### 1c · Startseite

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| Nur Startseitenrecht, Navigation deaktiviert | Startseite bleibt erreichbar. Direkte Aufrufe der Navigation und fremde JSON-Pfade bleiben gesperrt. |
| Ohne Abschnittsliste Veranstaltungen ausblenden | Nur `sections.showEvents` ändert sich. Die App behält den Standardaufbau. |
| „Eigenen Aufbau erstellen“ öffnen, abbrechen und anschließend bestätigt speichern | Abbruch ändert nichts. Nach Bestätigung bleiben Reihenfolge, wirkende Schalter und Quellen erhalten. Vor 4.3.0 bleibt der bisherige Standard wirksam. |
| Zwei Veranstaltungsblöcke erben denselben Titel und Button | Die Änderung am zweiten Block betrifft nur ihn. „Standardwert verwenden“ entfernt nur den jeweiligen lokalen Wert. |
| Zwei unterschiedlich gefilterte Veranstaltungsabschnitte anlegen | Die Vorschau zeigt die jeweiligen Ergebnisse. Die Wirkung der beiden weiterführenden Links wird separat geprüft. |
| Letzten Abschnitt entfernen | Die Vorschau zeigt den Standardaufbau. Ohne Bestätigung bleibt die Liste unverändert. |

### 1d · Strukturänderungen

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| Einen Tab mit ungeklärtem Indexverweis verschieben | Formular und JSON verhindern die Änderung. Der betroffene Verweis ist sichtbar. |
| Ersten Tab ersetzen oder die Anzahl ändern | Ohne Nachweis für Start, Deep-Links, Indexziele und Positionsansagen bleibt die Aktion gesperrt. Nach erfolgreicher Prüfung sind vier oder fünf wirksame Tabs zulässig. |
| Aktive Navigation auswählen | Nur eine Auswahl ist möglich. Vor Bestätigung bleibt der gespeicherte Modus unverändert. |
| Vom Drawer zur Tableiste wechseln | Fehlende Ziele oder unbestätigte Zielkonfiguration verhindern den Wechsel. Die Vorschau nennt entfallende Startseitenbereiche. Scheitert erst das Rücklesen des Modus, bleibt der Ausgang offen. |
| Seite anlegen und später löschen | Name, ID und Variante sind bestätigt. Ein verbleibender oder ungeklärter Verweis verhindert die Löschung. |

### 2 · Dezentrale Pflege

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| Gemeinde öffnet die Baumansicht | Alle Seiten der gewählten App-Version sind auffindbar. Fremde Seiten zeigen „Nur lesen“. Einzelne Inhaltsziele stehen nur im Editor. |
| Gemeinde veröffentlicht eine Kachel mit einem zweiten Eintrag im Entwurf | Die öffentliche App zeigt nur die veröffentlichte Kachel. Andere Organisationen erhalten auch über direkte Aufrufe keinen Entwurf. |
| Fremde Seite über Formular oder JSON ändern | Beide Wege verweigern dieselbe unzulässige Änderung. Eigene Ziele lassen sich ohne zusätzliches Code-Recht bearbeiten. |
| Eine veröffentlichte Kachel ändern, verwerfen und anschließend die Veröffentlichung zurücknehmen | Bis zur Rücknahme bleibt die bestätigte Fassung öffentlich. Danach ist nur noch der private Eintrag für Berechtigte sichtbar. |
| Externe Umsortierung oder Timeout beim Veröffentlichen | Ohne eindeutige Zuordnung und bestätigtes Ergebnis wird kein Eintrag überschrieben oder doppelt eingefügt. |
| Zuständigkeit bei offenem Entwurf wechseln | Der Wechsel wartet auf die Klärung. Danach verliert die bisherige Gemeinde auch in einer offenen Sitzung den Schreibzugriff. |

### Ablösung des bisherigen Pflegewegs

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| Vollständige Konfiguration außerhalb eines Zielobjekts ändern | Eine Änderung etwa an `themeColors`, `forBelowFullWidth` oder einem eigenen Startseitenabschnitt bleibt nach Speichern und Neuladen erhalten. |
| Doppelten Schlüssel oder ungültigen Rohtext öffnen | Original nur bei nachweislich vollständigem Zugriff ohne geschützte Werte gezielt reparierbar. Keine automatische Normalisierung. Offene Fälle behalten ihren Pflegeweg. |
| Gemischte Konfiguration speichern | Die Navigation darf keine Modulfelder ändern. Für jedes ausgelagerte Feld ist die bearbeitbare Gegenstelle mit Dokument, Variante und Feldpfad belegt. |
| Abdeckung je Variante vor Umstellung ermitteln | Null unzugängliche berechtigte App-Felder, null unbeabsichtigte Änderungen im Rücklesevergleich. Ungeklärte Fälle bleiben einzeln ausgewiesen. |
