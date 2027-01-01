# Fachkonzept für Seiten und Navigation der Smart Village App im SVA Studio

**Stand 1. Januar 2027 · Zielbild für Redaktion, Design und Entwicklung**

Eine Gemeinde soll ihren Teil einer Kreisapp selbst gestalten und einzelne Kacheln oder Listeneinträge veröffentlichen können. Der Landkreis behält die Kontrolle über die gemeinsame Startseite, die Hauptnavigation und die Zuordnung der Bereiche. Alle beteiligten App-Manager können nachvollziehen, wie die Seiten zusammenhängen und welche App-Versionen eine Änderung erreicht.

Dieses Dokument fasst die Produktentscheidungen und die Entwürfe auf der Figma-Seite [App · Navigation](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=523-3720) zusammen. Die folgenden Bedienabläufe beschreiben das Zielbild. Hinweise zum **heutigen App-Verhalten** beruhen auf dem lokalen Quellcode. **Vorschläge** und **offene Entscheidungen** sind gesondert gekennzeichnet. Die Figma-Prototypen verwenden Beispieldaten. Sie belegen weder eine produktive Umsetzung noch die Auslieferung an Mobilgeräte.

## Lieferabschnitte

1. **Zentrale App-Verwaltung.** Berechtigte App-Manager bearbeiten die wirksame öffentliche Konfiguration direkt. Vor dem Speichern zeigt Studio die betroffenen Dokumente, Varianten und Änderungen sowie die Wirkung beim nächsten Abruf. Lokale Änderungen im Editor sind keine privaten redaktionellen Entwürfe. Die Statusauswahl und die Vergabe von Gemeinderechten bleiben gesperrt.
2. **Dezentrale Pflege und Einzelveröffentlichung.** Erst nach dem Nachweis stabiler Seiten- und Eintragsidentitäten, getrennter Entwürfe, serverseitiger Organisationsrechte und konfliktfreier Veröffentlichung wird der Ablauf für Gemeinden freigegeben. Dieser Nachweis ist keine Voraussetzung für die zentrale Pflege.

## Technische Einordnung und Freigabe

**Prüfstand 1. Januar 2027.** Der visuelle Editor ist mit den vorhandenen Datenformaten grundsätzlich umsetzbar. Die App liest öffentliche Dokumente. Der Mainserver speichert jeweils ein vollständiges Dokument in einer bestimmten Version. Ein Entwurf, eine fremde Organisation und eine Verknüpfung sind darin keine eigenständig geschützten Objekte. Die folgenden Grenzen gelten für alle später beschriebenen Zielabläufe und die Figma-Beispiele.

| Kennzeichnung im Studio | Bedeutung |
| --- | --- |
| **Formular + JSON** | Die geprüfte App verwendet diese Struktur. Studio kann dafür einen Editor anbieten. Beide Modi arbeiten am selben Stand. |
| **Nur JSON** | Das Formular deckt den Bestand nicht vollständig ab. Die berechtigte Person darf die Originalstruktur sehen und bearbeiten. Bei unsicherer Wirkung zeigt Studio eine Warnung. |
| **🔒 Gesperrt** | Die benannte Funktion fehlt in der App, im Mainserver oder im sicheren Studio-Schreibweg. Die Aktion bleibt sichtbar und inaktiv. Der Grund steht am Schloss, erreichbar per Maus, Tastatur und Touch. |

Die Kennzeichnung zeigt die technische Machbarkeit. Sie ist keine Aussage darüber, welche Editorfunktionen schon ausgeliefert sind. Eine gesperrte Funktion sperrt **nur die betroffene Aktion**. Beispielsweise bleibt ein vorhandener Drawer-Eintrag mit einem historischen Icon-Schlüssel in JSON bearbeitbar, obwohl die App das Icon nicht anzeigt. Eine fehlende Berechtigung gilt dagegen in beiden Modi.

### Was mit dem heutigen Stand möglich ist

| Funktion | Einordnung und konkrete Grenze |
| --- | --- |
| Tableiste, Drawer, Reihenfolge, bestehende Kachel- und Listenseiten, konfigurierte Startseitenabschnitte | **Formular + JSON** für bekannte Strukturen der gewählten App-Version. Für abweichende Strukturen ist **Nur JSON** erforderlich. Die Editorfunktionen müssen in Studio noch umgesetzt werden. |
| Mehrere Einstiege und wiederverwendete Seiten | **Formular + JSON** für auflösbare Verweise. Studio kann einen Baum aus den wirksamen Dokumenten ableiten. Unbekannte oder nicht auflösbare Verweise sichtbar lassen. Ein fehlender Nachweis eines Links belegt keine ungenutzte Seite. |
| Getrennte Hauptnavigation für iOS und Android, Tabbar und Drawer gleichzeitig, Drawer-Icons und abweichender Drawer-Screenreader-Text | **🔒 Gesperrt** bis die App getrennte Optionen liest und darstellt. Aktiv bleibt die gemeinsame Auswahl einer Navigationsart. |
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

Die **Seitenstruktur** ist die Übersicht im Reiter **Navigationsseiten**. **Veröffentlichung** ist ein Status am einzelnen Navigationseintrag. Beide benötigen keinen eigenen Menüpunkt.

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

**Vorschlag für die Umsetzung.** Studio hält Entwürfe und Organisationszuordnungen außerhalb der öffentlichen App-JSONs. Beim Veröffentlichen wird nur die freigegebene Änderung in die neu gelesene Variante eingearbeitet. Ein Konflikt stoppt den Schreibvorgang. Die bisherige öffentliche Fassung bleibt bis zur erfolgreichen Veröffentlichung erhalten. Fremde Entwürfe sind auch im JSON-Modus ausgeschlossen. Wie die Identität eines Eintrags über Sortierung, Umbenennung und Varianten hinweg stabil bleibt, ist noch offen.

## 4. App-Version und tatsächlich bearbeitete Variante

Der Versionswähler folgt dem [Studio-Konzept für App-Versionen](../../openspec/changes/add-app-version-selection/proposal.md) und den [Figma-Entwürfen „App · Versionen“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=361-5507). Im visuellen Editor beantwortet die Oberfläche zwei unterschiedliche Fragen.

| Wo? | Frage | Beispiel |
| --- | --- | --- |
| Seitenkopf | Welche App-Version soll der gesamte Editor darstellen? | 5.0.0 |
| Eigenschaften der Seite | Welche Variante verwendet diese App und für wen gelten Änderungen? | „Rathaus“ ab 4.5.0 |

Für jede referenzierte Konfiguration gilt die jeweils passende Mindestversion. Der Mainserver wählt die höchste passende Mindestversion und greift, soweit vorhanden, auf die unversionierte Variante zurück. Beim Navigieren bleibt die ausgewählte App-Version gleich. Eine einzige App-Vorschau kann daher mehrere unterschiedliche Konfigurationsstände enthalten.

| Gewählte App | Vorhandene Varianten von „Rathaus“ | Wirksamer Bereich |
| --- | --- | --- |
| 5.0.0 | 3.0.0 und 4.5.0 | Ab 4.5.0, einschließlich der Apps zwischen 4.5.0 und 5.0.0 |
| 4.2.0 | 3.0.0 und 4.5.0 | Ab 3.0.0 bis vor 4.5.0 |
| 5.0.0 | Nur eine unversionierte Variante | Alle App-Versionen |

### Schutz vor unbeabsichtigten Änderungen

[Version auswählen](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-5994) · [Schreibschutz](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-7318) · [Ältere Variante bearbeiten](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-7757) · [Speichern bestätigen](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-8224) · [Varianten vergleichen](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-8716)

- Beim Einstieg ist die neueste Variante vorausgewählt. Ein grüner Hinweis nennt die Wirkung. Nach Neuladen oder Kontextwechsel beginnt die Auswahl wieder bei der neuesten Variante.
- Eine ältere Version öffnet schreibgeschützt mit gelbem Hinweis. Berechtigte können **Diese Version bearbeiten** oder **Zur neuesten Version wechseln** wählen. Das Entsperren hebt keine Organisationsgrenze auf.
- Beim Speichern einer älteren Variante bestätigt der Benutzer den tatsächlich betroffenen Bereich. Die Erfolgsmeldung benennt ihn erneut.
- Abweichende Felder zeigen beispielsweise „In 1 anderen Version abweichend“. Ein Vergleich macht die Werte je Variante sichtbar.
- Ungespeicherte Änderungen blockieren den Versionswechsel. Ungültige oder mehrdeutige Varianten dürfen nicht versehentlich überschrieben werden.
- Wenn ein Ziel in der gewählten App-Version fehlt, zeigt die Oberfläche die Ursache. Sie darf keine andere Variante stillschweigend anlegen oder überschreiben.

## 5. Navigationsseiten

### 5.1 Übersicht als Baum

[Baumübersicht in Figma](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=823-6460) · [Klickbarer Einstieg](https://www.figma.com/proto/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=823-6460)

Die Übersicht zeigt standardmäßig **alle Navigationsseiten der ausgewählten App-Version**. Mehrere oberste Einträge sind möglich. Ihre Herkunft wird sichtbar, etwa Startseite, Tabbar oder Drawer-Menü. Die folgende Darstellung zeigt einen Ausschnitt der Beispiel-App.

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

Nicht verknüpfte Seiten
├── Ferienprogramm                     Kacheln
└── Archiv                             Liste · Nur lesen
```

- Symbole unterscheiden Kachel- und Listenseiten. Zurückgenommene Farben, Schloss und „Nur lesen“ kennzeichnen fremde Seiten. Diese bleiben lesbar und können geöffnet werden.
- Suche, Organisationsfilter und Darstellungsfilter helfen beim Auffinden. Der Ausgangszustand zeigt alle Organisationen und beide Darstellungsformen. Es gibt keinen Schalter „Nur bearbeitbare Seiten“.
- Die Baumansicht enthält ausschließlich Navigationsseiten. Einzelziele wie Öffnungszeiten, Nachrichtenabfragen und Webseiten erscheinen im Seiteneditor. Es gibt keinen Umschalter für einzelne Navigationsziele.
- Beim Ein- oder Ausklappen bleibt die Reihenfolge der App erhalten. Beim Zurückkehren sollen Suchbegriff, Filter, aufgeklappte Zweige und Scrollposition wiederhergestellt werden.
- Eine mehrfach verlinkte Seite erscheint an jedem sichtbaren Verwendungsort. Beide Verweise öffnen dasselbe Objekt. Die Detailansicht zeigt die Pfade und weist auf die gemeinsame Wirkung hin.
- Nicht verknüpfte Seiten bleiben separat auffindbar. Eine Verknüpfung entfernen, eine weitere Verknüpfung anlegen und eine eigenständige Kopie erzeugen sind drei verschiedene Aktionen.

**Vorschlag für Sonderfälle.** Bei einem Rückverweis auf eine Seite im aktuellen Pfad endet dieser Zweig mit einem Verweis. Andere Pfade zur gleichen Seite bleiben sichtbar. Vor dem Löschen einer Seite sollte Studio die betroffenen Verwendungsorte anzeigen und verhindern, dass unbemerkt ungültige Verweise entstehen. Die genaue Löschregel und das Verschieben im Baum sind noch offen.

### 5.2 Detailseite als visueller Editor

[Eigene Kachelseite](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-5514) · [Gemeinsam genutzte Liste](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=823-8286) · [Fremde Seite](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=814-6904)

| Links · Elemente | Mitte · App-Vorschau | Rechts · Eigenschaften |
| --- | --- | --- |
| Zurück zur Übersicht, Suche, Navigationsseiten, Statische Seiten, Inhalte, Module und weitere Ziele | Pfad, Bearbeiten oder Vorschau, Smartphone im Design des Mandanten, Einfügepositionen und ausgewählter Eintrag | Seitenvariante, Organisation, Darstellungsform und Eigenschaften der Auswahl |

In **Bearbeiten** wählt ein Klick das Element aus. Einträge lassen sich hinzufügen, verschieben, duplizieren und entfernen. Neben Drag-and-drop braucht es eine per Tastatur bedienbare Alternative. In **Vorschau** öffnet ein Klick das Ziel. Bearbeitungswerkzeuge und Entwürfe verschwinden. Fremde Seiten zeigen eine Leseansicht ohne aktive Bearbeitungswerkzeuge.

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

**Welche Icons angeboten werden.** Maßgeblich sind der zugeordnete App-Build, die gewählte Konfigurationsvariante und die konkrete Komponente. Bei fester Bibliothek zeigt das Studio deren Namen an. Bei konfigurierbaren Apps berücksichtigt es `globalSettings.settings.iconFamilies` als Einzelwert oder geordnete Liste, die Vorgaben des Builds und dessen Namenszuordnungen. In Guben haben eingebettete SVGs bei gleichem Namen sogar Vorrang vor einem expliziten `iconSet`. Nur tatsächlich erreichbare Varianten anbieten. App-eigene Symbole werden mit ihrem vorhandenen Namen gespeichert. 🔒 Neue fest eingebettete Symbole erfordern einen passenden App-Build.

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

Die Tabbar steht oben, das Drawer-Menü darunter. Jeder Bereich enthält zuerst die Anzeigeoptionen, danach seine Einträge. Eine ausgeblendete Navigation lässt sich vorbereiten. Beim Umschalten bleiben ihre Einträge erhalten.

### 6.1 Anzeige und Plattformen

[Alle Umschaltzustände](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-9736) · [Drawer aktivieren](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-12169) · [Tabbar aktivieren](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-13099) · [Hinweis am Schloss](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=822-6470)

| Radiobutton | Tabbar bei einem neuen Mandanten mit App | Drawer-Menü beim selben Mandanten |
| --- | --- | --- |
| Immer anzeigen | Ausgewählt | Verfügbar |
| Nie anzeigen | Verfügbar | Ausgewählt |
| Nur bei iOS anzeigen | Gesperrt | Gesperrt |
| Nur bei Android anzeigen | Gesperrt | Gesperrt |

Die aktuelle App wählt über `globalSettings.navigation` genau eine Hauptnavigation, `tab` oder `drawer`. Die Abfrage der Konfiguration übermittelt Name und App-Version. Eine getrennte Auswahl pro Betriebssystem ist bei gleicher App-Version heute nicht möglich.

- Wer eine Navigation auf „Immer anzeigen“ setzt, stellt die andere automatisch auf „Nie anzeigen“.
- Wer die aktive Navigation auf „Nie anzeigen“ setzt, aktiviert automatisch die andere.
- Ein Hinweis benennt jeweils die automatisch geänderte Auswahl und erklärt, dass genau eine Navigation aktiv sein muss. Beispiel „Drawer-Menü automatisch auf ‚Immer anzeigen‘ gestellt. Die App benötigt eine aktive Hauptnavigation.“
- Die Plattformoptionen tragen ein Schloss. Der Hinweis erscheint am Schloss bei Mouseover und soll auch per Tastatur und Touch erreichbar sein. Es gibt keinen dauerhaften Hinweisblock.

> **Plattformspezifische Auswahl noch nicht verfügbar**
> Sobald die App getrennte Einstellungen für iOS und Android unterstützt, können Sie die gesperrten Optionen auswählen.

#### Vor dem Aktivieren

[Wechsel und Auswirkungen auf die Startseite](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-11157) · [Aktivierung gesperrt bei fehlendem Ziel](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-11681)

Die Radiobuttons ändern zunächst die lokale Auswahl. Vor der Bestätigung zeigt Studio für die wirksame Version, welche Navigation aktiv wird, welche Ziele fehlen und welche Startseitenabschnitte hinzukommen oder entfallen. Beim Wechsel zur Tabbar können beispielsweise Service und „Über die App“ verschwinden. Deren Konfiguration bleibt erhalten.

Der Server prüft vor der Umschaltung erneut die wirksamen Quellen, Revisionen, Pflichtangaben und erreichbaren Einstiege einschließlich belegter App-Standardwerte. Ein unvollständiges Ziel, ein ungeklärter Einstieg oder ein Konflikt verhindert die Aktivierung, die bisherige Navigation bleibt aktiv. Änderungen an der inaktiven Navigation zuerst separat speichern und zurücklesen. Erst danach darf der Host den Modus in `globalSettings.navigation` ändern. Kein automatischer Wechsel nach einem Teilfehler.

### 6.2 Einträge bearbeiten

Der ausgewählte Eintrag klappt unmittelbar in seiner Liste auf. Alle Felder folgen in einer Spalte. Die übrigen Einträge bleiben in ihrer Reihenfolge sichtbar. Die Aktion „Entfernen“ steht am Ende des Formulars.

| Eigenschaft | Tabbar | Drawer-Menü |
| --- | --- | --- |
| Umfang | Genau vier oder fünf Tabs | Beliebig viele redaktionelle Einträge |
| Beschriftung und Ziel | Bearbeitbar | Bearbeitbar |
| Reihenfolge | Verschiebbar | Redaktionelle Einträge verschiebbar |
| Icon und Icon bei Auswahl | Konfigurierbar für unterstützte Varianten | Gleiche Position, deaktiviert mit Schloss |
| Text für Screenreader | Optional abweichend, sonst Beschriftung | Aktuell die sichtbare Beschriftung |
| Hervorhebung | Optional für einen Tab | Keine entsprechende App-Funktion |

Bei vier Tabs ist das ersatzlose Entfernen gesperrt. Ersetzen bleibt möglich. Bei fünf Tabs ist Hinzufügen gesperrt. Die Anzeige nennt Anzahl und Grund. Bei neuen Mandanten ist die Startseite der erste Tab. Sie kann verschoben, ersetzt oder unter Einhaltung der Mindestanzahl gelöscht werden. Damit entfällt nur der Tab. **Offen** bleibt, ob die erste Position grundsätzlich die Einstiegsseite beim App-Start bestimmt.

**Bestandsschutz.** Die Grenze von vier bis fünf Tabs ist eine Studio-Vorgabe für neue oder in der Anzahl geänderte Tableisten. Im geprüften Bestand kommt auch eine Dreierleiste vor. Eine solche Variante mit Hinweis öffnen, im JSON-Modus vollständig bearbeiten und bei unveränderter Anzahl speichern lassen. Kein automatisches Auffüllen, Kürzen oder Ersetzen von Standard-Tabs. Beim Ändern der Anzahl die Zielgröße vier oder fünf prüfen. Vor Sortierung oder Entfernen auch indexbasierte Verweise wie `targetTabIndex` prüfen.

**Heutiges App-Verhalten.** Vordefinierte Standard-Tabs können feste Positionsansagen wie „Tab 2 von 5“ enthalten. Bei Änderungen der Reihenfolge oder Anzahl sind korrekte Ansagen nachzuweisen. Im Drawer sind die vorgegebene Startseite und die von der App ergänzten Einstellungen als App-Vorgaben gekennzeichnet. Das seitliche Menü aus `navigation` ist von der Informationsliste `about` zu unterscheiden.

### 6.3 Verwendungen vor Strukturänderungen prüfen

Vor Verschieben, Ersetzen oder Entfernen eines Tabs und vor dem Umbenennen, Ersetzen oder Löschen einer Seite zeigt Studio die betroffenen Verwendungsorte und Varianten. Die Prüfung umfasst gemeinsam genutzte Seiten, eingehende Links, `targetTabIndex`, Deep-Links, den App-Start und Positionsansagen für Screenreader. Das Entfernen eines Verweises löscht niemals die Zielseite.

Bei ungeklärten Abhängigkeiten oder drohenden falschen Zielen sperrt der Server nur die betroffene Strukturänderung, auch im JSON-Modus. Er nennt die Ursache und die auflösbaren Fundstellen. Keine automatische Umschreibung mehrerer Dokumente. Unabhängige Text- und Grafikänderungen bleiben möglich. Der erste Tab darf ersetzt werden, sobald Einstieg und Verweise nachweislich funktionieren.

## 7. Gemeinsamer Editor für Navigationsziele

[Formular](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-15418) · [JSON](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-15983) · [Klickbarer Dialog](https://www.figma.com/proto/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-15418)

Tabbar, Drawer, Kachel und Listenzeile nutzen dieselbe Zielauswahl. Der Eintrag zeigt eine kurze Zusammenfassung des Ziels und seiner wichtigsten Filter. „Navigationsziel auswählen“ oder das Bearbeiten-Symbol öffnet den Dialog. Unter den Einstellungen folgt die Ergebnisvorschau. „Ziel übernehmen“ kehrt zum Eintrag zurück. Erst „Speichern“ im übergeordneten Editor schreibt die Änderung. Bei Kacheln und Listenzeilen bestimmt zusätzlich der Veröffentlichungsstatus die öffentliche Sichtbarkeit.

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

Der JSON-Modus bietet Zeilennummern, Syntaxhervorhebung und Formatierung. Gültige Syntax allein belegt weder eine funktionierende App-Route noch eine zulässige Änderung. Der Server muss das freigegebene Ziel, Organisationsrechte und Versionskontext für beide Modi prüfen. Der [bisherige Feldvertrag](../../openspec/changes/add-app-configuration-module-contract/design.md) muss für frei bearbeitbare Sonderparameter präzisiert werden. Das Erhalten unbekannter Schlüssel und das aktive Ändern dieser Schlüssel sind getrennte Fälle.

### 7.3 Ergebnisvorschau

[Übernommene Ziele im Vergleich](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=826-9739) · [Ziel mit Zusatzparameter](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-14492) · [Sonderziel](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=820-14955)

Die Vorschau aktualisiert sich nach Änderungen. Sie unterscheidet Laden, Treffer, leere Ergebnisse, Abfragefehler und technisch nicht darstellbare Ziele. Null Treffer sind zulässig, beispielsweise vor Veröffentlichung der ersten Veranstaltung. Eine Gesamtzahl erscheint nur bei belastbarer Angabe der Datenquelle. Bei einem Fehler darf die Vorschau keine alten Ergebnisse als aktuell ausgeben.

### 7.4 Vollständige JSON-Bearbeitung für den Bestand

[Vollständiges Dokument „homeService“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-10021) · [Freigegebener Teilbereich „globalSettings.homeScreenConfig“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-10588)

Im Kopf des jeweiligen Editors öffnet **JSON bearbeiten** die wirksame Konfiguration. Die Auswahl zeigt den exakten Dokumentnamen, den Gültigkeitsbereich und bei mehreren Quellen die gerade bearbeitete Quelle. Bei einer Kachelseite lassen sich beispielsweise die Kachelliste und das ergänzende Inhaltsdokument getrennt wählen. Ein Einstieg **Weitere JSON-Konfigurationen** innerhalb des Bereichs macht nicht zugeordnete Dateien und Varianten auffindbar, auch wenn sie kein Formular und keinen bekannten Verwendungsort haben.

Die folgenden Beispiele sind ein Mindestumfang und **keine abschließende Liste von Schlüsseln**.

| Bereich | Was im JSON-Modus sichtbar und bearbeitbar sein muss |
| --- | --- |
| Hauptnavigation | Vollständiges `tabNavigation` mit Farben, `themeColors`, `tabBarIconFillOnFocus` und gemischten `tabConfigs` aus Standardnamen und Objekten. Auch `stackConfig`, `tabOptions`, `tilesScreenParams`, Bildvarianten, Icon- und Textstile sowie unbekannte Eigenschaften erhalten. |
| Drawer und Informationsmenüs | `navigation` einschließlich der ursprünglichen Objektschlüssel, Reihenfolge und direkt eingebetteten Parameter. `about` und `homeAbout` separat anbieten. Den effektiven Rückfall anzeigen, ohne die Quelle umzubenennen. |
| Startseite | `globalSettings.navigation`, `homeScreenConfig` einschließlich Wiederholungen, Typen, Abfragen und `publicJsonFile`, die zugehörigen `sections`, Widget-Konfigurationen und referenzierten Inhalte wie `homeButtons`, `homeLiveTicker`, `homeCarousel` und `homeDisturber`. Auch abweichend benannte Dateien, verschachtelte Aktionen und Zeiträume erfassen. |
| Kachelseiten | `homeService` und frei benannte Arrays, `routeName`, `params`, Bilder, `tile`, Icons, SVG, Stile und Spaltenangaben. Begleitdokumente `<Name>Content` mit `forAbove`, `forBelow` und den jeweiligen Vollbreitenoptionen erhalten. |
| Listenseiten | `NestedInfo` mit `params.name`, Seitentitel, `content` als HTML-Verweis, `children`, `subQuery` und Eigenschaften pro Kind. Eigenständige Listenformate wie `about` behalten ihre ursprüngliche Form. |
| Ziele in allen Bereichen | Verschachtelte Objekte und Arrays, unter anderem `query`, `queryVariables`, `queryOptions`, `subQuery`, `rootRouteName`, `targetTabIndex`, Web-, PDF-, Formular- und Modulziele. Die App wertet je Einstieg unterschiedliche Schlüssel aus. |
| Sonstige nicht modulspezifische App-Konfiguration | Auch globale Einstellungen ohne eigenes Formular, Design, Einführungsfolien und bislang unbekannte Varianten müssen über ihren zuständigen Bereich oder den JSON-Einstieg erreichbar bleiben. Interne Server- und Dienstkonfigurationen sind keine öffentlichen App-Einstellungen. |

**Abgrenzung zu Modulen.** Ein Feld darf hier nur entfallen, wenn seine Bearbeitung für die betreffende Variante in einem anderen Studio-Bereich tatsächlich nachgewiesen ist. Eine geplante Modulmaske genügt nicht. Beispielsweise bleibt ein Veranstaltungsfilter einer einzelnen Kachel im Navigationseditor, auch wenn die allgemeinen Veranstaltungseinstellungen ein Modul pflegt. Bei gemischten Dateien wie `globalSettings` bearbeitet Studio die berechtigten Teilbäume und erhält die übrigen unverändert. Ein Verweis führt zum zuständigen Modul. Weder der Dateiname noch ein unbekanntes Feld begründen zusätzliche Rechte.

**Schreibweg für bisher nicht registrierte Daten.** Der gemeinsame Host ermittelt anhand von Mandant, Quelle, Variante und Pfad den zuständigen Bereich. Für bislang nicht registrierte Konfigurationen muss er vor der Bearbeitung einen fachlich bestätigten Dokument- oder Teilbaumumfang mit Lese- und Schreibaktion zuordnen. Unbekannte Eigenschaften innerhalb dieses Umfangs dürfen bearbeitet werden, sofern kein fremder oder geschützter Pfad betroffen ist. Vor dem Schreiben prüft der Host alle geänderten, gelöschten und neu eingefügten Pfade einschließlich Änderungen durch Ersetzen übergeordneter Objekte. Ohne eindeutige Zuständigkeit bleibt der bisherige Pflegeweg erhalten. Die Ablösung ist dann für diesen Bestand offen.

### 7.5 Regeln gegen Datenverlust

1. **Original lesen.** Die Datei nach Mandant, exaktem Namen, ID und Version mit Revision laden. Die öffentliche, bereits aufgelöste App-Antwort reicht als Bearbeitungsgrundlage nicht aus. Ohne Änderung keinen Schreibvorgang auslösen.
2. **Nur die beabsichtigte Änderung übernehmen.** Formularfelder im bestehenden Objekt aktualisieren. Unbekannte Geschwister, Reihenfolge, Wiederholungen, Zeichenketten statt Zahlen, `false`, `0`, `null`, leere Werte und fehlende Schlüssel unterscheiden. Weder App-Standardwerte noch automatisch eingefügte Menüeinträge in die Quelle zurückschreiben. Beim Sortieren den vollständigen Eintrag samt Zusatzfeldern mitführen.
3. **Rohtext bei Sonderfällen erhalten.** Doppelte Schlüssel, ungültiges JSON und nicht verlustfrei darstellbare Zahlen vor einer normalisierenden Verarbeitung erkennen. 🔒 Formularwechsel, Formatierung und automatisches Speichern bleiben dann gesperrt. Berechtigte können den Originaltext sehen und gezielt korrigieren. Bei gemischten Rechten darf nur eine für den vollständigen betroffenen Bereich berechtigte Person den Rohtext reparieren.
4. **Prüfen und vergleichen.** Vor dem Übernehmen geänderte und entfernte Pfade zeigen. Den Unterschied zwischen fehlender Vorschau und unzulässiger Änderung erklären. Vorherigen Stand bei Abbruch behalten. Nie automatisch unbekannte Ziele, Schreibweisen oder leere Dokumente bereinigen.
5. **Konflikte stoppen.** Der vorhandene Mainserver-Abgleich prüft Berechtigung und Ausgangsrevision. Bei Konflikten neu lesen und Änderungen vergleichbar machen. Nach dem Schreiben die konkrete ID erneut lesen und alle unveränderten Bereiche einschließlich der Reihenfolge vergleichen. Keine vollständigen Konfigurationen in Protokolle übernehmen.

**Mehrere Quellen.** Studio meldet je Dokument, ob der Stand bestätigt, unverändert, fehlgeschlagen oder noch zu prüfen ist. Erst das unabhängige Rücklesen bestätigt den Erfolg. Bei Teilerfolg bleiben offene Änderungen erhalten. Vor einem erneuten Versuch die betroffenen Revisionen neu laden und bereits bestätigte Änderungen nicht wiederholen. Keine gemeinsame Transaktion voraussetzen.

## 8. Startseite als visueller Editor

[Dreispaltiger Startseiteneditor](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-8734) · [Zweiter Veranstaltungsblock mit eigenem Filter](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=829-9376)

Die Startseite verwendet denselben dreispaltigen Aufbau wie eine Navigationsseite. Die mittlere Fläche zeigt das aktuelle App-Design. Bei bestehenden Apps ist sie mit den wirksamen Abschnitten befüllt. Beim bewussten Neuaufbau kann sie als leere App-Hülle beginnen.

| Links · Elementbibliothek | Mitte · Canvas | Rechts · Eigenschaften |
| --- | --- | --- |
| Nach Funktion gruppierte Elemente, Suche, Verwendungshäufigkeit, Hinweis bei Einschränkungen | Elemente einfügen, auswählen, sortieren und ausblenden, zwischen Bearbeitung und Vorschau wechseln | Vertikal angeordnete Einstellungen des Abschnitts, etwa Überschrift, Datenquelle, Anzahl und Filter |

Elemente können mehrfach verwendet werden. Duplizieren übernimmt die Einstellungen. Bei einer referenzierten Datenquelle bleibt zunächst dieselbe Quelle verknüpft. Änderungen am referenzierten Inhalt können damit mehrere Abschnitte betreffen. Das muss vor dem Bearbeiten der Quelle erkennbar sein.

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

Die Entwürfe für [Navigation #2183](../../openspec/changes/add-app-navigation-configuration/proposal.md) und [Startseite #2187](../../openspec/changes/add-app-home-configuration/proposal.md) beschreiben den gemeinsamen Einstieg. Vor der Implementierung sind die abweichenden Ortsangaben der Folge-Issues zu #2180 mit der Planung abzugleichen. Die bestehenden Plugins bleiben fachlich zuständig.

Für die Umsetzung sind der [gemeinsame Navigationsvertrag](../../openspec/changes/add-shared-app-configuration/specs/plugin-platform/spec.md), die [Referenz der statischen App-JSONs](./static-jsons-mainserver-app.md) und die [IAM-Zugriffsumfänge](./iam-authorization-api-contract.md) maßgebliche Ausgangspunkte. Die bestehenden Host-Funktionen für Variantenauswahl, Rechteprüfung, Konflikterkennung und Rücklesen sollen weiterverwendet werden.

### Vor Freigabe der jeweils betroffenen Funktion zu klären

1. **Erst für die dezentrale Pflege:** Wie werden Seite, Organisation, Entwurf und veröffentlichter Stand über alle Varianten hinweg eindeutig zugeordnet? Was geschieht bei gleichzeitigen Änderungen zweier Gemeinden?
2. Wie bleiben Links bei einem Wechsel zwischen Kachel- und Listendarstellung gültig? Was geschieht mit Verweisen auf gelöschte oder fehlende Varianten?
3. Welche Sonderparameter darf das Studio neu schreiben und welche ausschließlich erhalten? Welche Ziele lassen sich in welchem App-Stand zuverlässig prüfen und anzeigen?
4. Welcher Bildschirm öffnet sich beim App-Start, wenn die Startseite aus der Tabbar entfernt wurde?
5. Wie soll eine bewusst leere Startseite gespeichert werden? Welche Abschnittsfilter müssen beim Öffnen einer weiterführenden Liste erhalten bleiben?
6. Welche Felder sind je Variante bereits in einem Modul bearbeitbar? Bis dieser Nachweis vorliegt, ist der Zugriff auf die übrige berechtigte JSON-Konfiguration ein Pflichtbestandteil.

### 9.1 Technischer Nachweis und Grenzen

| Quelle | Geprüfter Stand und Befund |
| --- | --- |
| Mobile App | `smart-village-app-app`, lokaler `master` bei `3bfea584`, App 5.0.0. Geprüft wurden unter anderem `src/screens/HomeScreen.js`, `TilesScreen.js`, `NestedInfoScreen.tsx`, die Navigatoren, `tabConfig.tsx`, `ServiceTiles.js`, `ServiceTile.tsx`, `personalizedTiles.ts` und die Listenabfragen. |
| SaaS-Mainserver | Lokal verfügbarer Stand `origin/saas` bei `8c91fb93`. `app/graphql/types/query_type.rb` trennt öffentliche Versionsauflösung von autorisiertem Lesen. Für `about` wird `homeAbout` nur herangezogen, wenn es gar keine passenden Dokumente mit dem Namen `about` gibt. Eine fehlerhafte Versionsnummer kann die Auflösung verhindern. |
| Speichern | `app/graphql/mutations/create_or_update_static_content.rb` prüft JSON-Syntax und bei Inhaltsänderung per ID die `expectedRevision`. Die Mutation aktualisiert ein Dokument. Sie bietet keine gemeinsame Transaktion für mehrere Verweise und keine privaten Eintragsentwürfe. Der geprüfte Schema-Stand verwendet MySQL `TEXT` und `utf8mb3`. Größen- oder Zeichensatzfehler müssen den Entwurf erhalten. |
| Studio | Stand `7521cc41d`. Das [Feldregister](../../packages/sva-mainserver/src/app-configuration-register.ts) bindet Workspace-, Wetter- und Orte-Felder ein. Das [Speicherschema](../../packages/sva-mainserver/src/app-configuration.ts) weist unbekannte Feldnamen zurück. Die [GraphQL-Operationen](../../packages/sva-mainserver/src/generated/static-content.ts) lesen Rohinhalt und Revision. Der Kopieraufruf setzt noch kein `preserveName`. Vollständige JSON-Bearbeitung benötigt eine Erweiterung dieses Abgleichs. |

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

**Vor Freigabe offen.** Den aktuellen Bestand und die ausgelieferten App- und Mainserver-Versionen erneut abgleichen. Je Quelle und Variante muss für jede berechtigte Einstellung eine tatsächliche Bearbeitungsmöglichkeit über Formular und JSON, nur JSON oder ein nachgewiesenes Modul bestehen. Ein unbekannter oder nicht zugeordneter Pfad ist ein offener Befund. Der lokale Vergleich ersetzt keinen Speichertest des künftigen Editors.

### 9.3 Iconbibliotheken und Bildkacheln

Am 1. Januar 2027 wurden 71 Release- und vier Staging-Zweige im GitLab-Projekt `ikusei/smart-village-app-app` gelesen. Die Zahlen enthalten Test- und Entwicklungszweige. Sie beschreiben Quellcode, keine installierten Apps. Von den vier Staging-Zweigen verwenden drei den IconProvider. In `staging/studio-inspect-2635` fehlte die untersuchte Komponente.

| Release-Zweige | Befund und Beispiele |
| --- | --- |
| 50 mit festem `IconSet` | Tabler (22), FontAwesome5 (13, etwa [Bernau](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/7d71de1aa2/src/config/icons/Icon.tsx)), Ionicons (5), MaterialCommunityIcons (3), FontAwesome (3), MaterialIcons (2), FontAwesome6 (1), SimpleLineIcons (1). |
| 21 mit `IconProvider` und `item.iconSet` | [Guben](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/805cd9c4e8/src/IconProvider.tsx) verwendet standardmäßig Tabler und Ionicons. [Spremberg](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/4c4579844f/src/IconProvider.tsx) stellt FontAwesome5 voran und ergänzt [heart-filled](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/4c4579844f/src/config/icons/mappings/customSvg.tsx). [Osnabrück](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/3640c9ac73/src/config/icons/mappings/streamline.tsx) enthält eine eigene Streamline-Zuordnung. |
| 71 mit `icon` und `tile` | 63 unterstützen zusätzlich `item.svg`. Es fehlt in Amt Schlieben, Brandenburg, Unna, Mayen-Koblenz sowie `dev/testing`, `int/development`, `test/goslar` und `test/hdvt`. Siehe [Kachel](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/805cd9c4e8/src/components/screens/ServiceTile.tsx#L214) und [Icon-Auflösung](https://gitlab.tpwd.de/ikusei/smart-village-app-app/-/blob/805cd9c4e8/src/config/icons/Icon.tsx#L254) in Guben. |

Im Export vom 15. November 2026 hatten 447 von 586 Objekten in `homeService` auf oberster Ebene ausschließlich `tile` als Grafik und keinen sichtbaren Titel. Davon hatten 438 einen Screenreader-Text und neun keinen. Weitere 16 kombinierten `tile` mit einer anderen Grafikquelle. Gezählt wurden Einträge über alle vorliegenden Varianten. Für die tatsächliche Nutzung je Gemeinde müssen die ausgelieferte Version und das wirksame Mainserver-Dokument gemeinsam geprüft werden.

## 10. Fachliche Abnahme

Für gesperrte Funktionen gilt bis zur Umsetzung zuerst die Prüfung auf eine inaktive Aktion mit verständlicher Begründung. Die folgenden Funktionsprüfungen beschreiben die Voraussetzung zum Entsperren.

| Prüffall | Erwartetes Ergebnis |
| --- | --- |
| Nur Startseitenrecht, Navigation deaktiviert | Startseite bleibt erreichbar. Direkte Aufrufe der Navigation und fremde JSON-Pfade bleiben gesperrt. |
| In `globalSettings` einen übergeordneten Schlüssel mit fremden Feldern ersetzen | Der Host lehnt den gesamten unberechtigten Schreibversuch ab. |
| Einen Tab mit ungeklärtem Indexverweis verschieben | Formular und JSON verhindern die Änderung. Der betroffene Verweis ist sichtbar. |
| Vom Drawer zur Tabbar wechseln | Die Vorschau nennt entfallende Startseitenbereiche. Bei ungültiger Tableiste oder fehlgeschlagenem Rücklesen bleibt der Drawer aktiv. |
| Zwei Quellen ändern, die zweite schlägt fehl | Nur die erste ist als bestätigt markiert. Der zweite Entwurf bleibt erhalten. |
| Bildkachel ersetzen und den Dialog abbrechen | Das alte Motiv, der Titel, der Screenreader-Text und das Ziel bleiben unverändert. |
| Ein mehrfach verwendetes Bild aus einer Kachel entfernen und speichern | Das Original und alle anderen Verwendungen bleiben erhalten. |
| Bei einer Kachel mit externer Bildadresse nur das Ziel ändern | Die URL bleibt im JSON unverändert. In der Mediathek entsteht kein neues Medium. |
| Gemeinde öffnet die Baumansicht | Alle Seiten der gewählten App-Version sind auffindbar. Fremde Seiten zeigen „Nur lesen“. Einzelne Inhaltsziele stehen nur im Editor. |
| „Freizeit & Kultur“ über zwei Einstiegspunkte öffnen | Beide Wege öffnen dieselbe Seite mit zwei Verwendungsorten. Das Entfernen eines Links lässt den anderen bestehen. |
| Gemeinde veröffentlicht eine Kachel mit einem zweiten Eintrag im Entwurf | Die öffentliche App zeigt nur die veröffentlichte Kachel. Andere Organisationen erhalten auch über direkte Aufrufe keinen Entwurf. |
| Fremde Seite über Formular oder JSON ändern | Beide Wege verweigern dieselbe unzulässige Änderung. Eigene Ziele lassen sich ohne zusätzliches Code-Recht bearbeiten. |
| Tabbar bei vier und fünf Einträgen bearbeiten | Kein dritter oder sechster Tab entsteht. Die Startseite lässt sich ersetzen. Die Ansage der Tabposition stimmt nach dem Umsortieren. |
| Eine der vier aktiven Anzeigeoptionen ändern | Genau eine Navigation bleibt aktiv. Der Hinweis nennt die automatisch geänderte Option. Die Plattformoptionen bleiben gesperrt. |
| Zwischen Formular und JSON wechseln und einen Titel ändern | Zusätzliche Parameter bleiben erhalten. Bei ungültigem JSON bleibt der Eingabetext korrigierbar und kann nicht übernommen werden. |
| Vorschau 5.0.0 öffnen und „Rathaus“ bearbeiten | Die Variante ab 4.5.0 und ihre Wirkung auf ältere Apps sind vor dem Speichern sichtbar. |
| Ältere Variante bearbeiten | Die Seite öffnet schreibgeschützt. Erst Entsperren und Bestätigen erlauben das Speichern. Der neueste Stand bleibt unverändert. |
| Zwei unterschiedlich gefilterte Veranstaltungsabschnitte anlegen | Die Vorschau zeigt die jeweiligen Ergebnisse. Die Wirkung der beiden weiterführenden Links wird separat geprüft. |
| Nur mit Tastatur arbeiten | Auswahl, Einfügen, Sortieren, Sperrhinweise, Moduswechsel, Speichern und Rückkehr zur vorherigen Position sind erreichbar. |
| Drei Standard- oder individuelle Tabs im Bestand öffnen | Der Editor zeigt die Abweichung. Eine reine Titeländerung lässt Anzahl, Standardnamen und Reihenfolge unangetastet. |
| Vollständige Konfiguration außerhalb eines Zielobjekts ändern | Eine Änderung etwa an `themeColors`, `forBelowFullWidth` oder einem eigenen Startseitenabschnitt bleibt nach Speichern und Neuladen erhalten. |
| Ein unbekanntes verschachteltes Feld im JSON-Modus bearbeiten, anschließend im Formular sortieren | Der neue Wert bleibt beim zugehörigen Eintrag. Alle anderen Werte, Schlüssel und Typen bleiben unverändert. |
| Doppelten Schlüssel oder ungültigen Rohtext öffnen | Original bleibt lesbar und gezielt reparierbar. Automatische Normalisierung und Überschreiben des Originals sind gesperrt. |
| Gemischte Konfiguration speichern | Die Navigation darf keine Modulfelder ändern. Für jedes ausgelagerte Feld ist die bearbeitbare Gegenstelle mit Dokument, Variante und Feldpfad belegt. |
| Zwei Personen ändern dieselbe Variante zeitversetzt | Die zweite Speicherung erkennt die abweichende Revision. Kein unbemerkter Verlust der ersten Änderung. |
| Abdeckung je Variante vor Umstellung ermitteln | Null unzugängliche berechtigte App-Felder, null unbeabsichtigte Änderungen im Rücklesevergleich. Ungeklärte Fälle bleiben einzeln ausgewiesen. |
