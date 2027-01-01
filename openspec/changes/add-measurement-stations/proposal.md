# Messstellen als kommunale Inhalte verwalten

## Why

Die Wassermeisterei pflegt Standorte heute über ThingsBoard. Der im [Tutorial](https://wassermeisterei.org/2025/11/20/things-board-anmelden-tutorial-5/) beschriebene Ablauf verlangt getrenntes Speichern und teilweise Ersatzangaben für fehlende Tiefen. Die bestehenden Inhaltstypen besitzen weder eine dauerhafte Messstellenidentität mit wechselnden Geräten noch eine Rückschreibung an ThingsBoard. Für [#2649](https://github.com/smart-village-solutions/sva-studio/issues/2649) soll eine berechtigte Person eine erkannte Station einrichten, fachlich korrigieren und die Kartenfreigabe nachverfolgen können.

Ziel des Piloten ist, den Standort nach technischer Registrierung ohne erneute Stammdateneingabe, Wechsel in die Geräteverwaltung oder Codeänderung zu bearbeiten. Vor einer Produktzusage denselben Fall mit der Wassermeisterei durchspielen und Zeit, Systemwechsel, Fehler und benötigte Unterstützung vor und nach Einführung protokollieren.

## What Changes

- Ein Content-Plugin `measurement-stations` mit dem Typ `measurement-stations.station` verwaltet eigenständige Messstellen, Gerätezuordnungen und das Bodenfeuchteprofil. Geräte und Telemetrie bleiben in ThingsBoard.
- Der Host ergänzt die verschlüsselte Schnittstellenverwaltung um ThingsBoard. Die Package-Einstellungen referenzieren die Verbindung. Im Bereich Anwendungen lässt sich die bestehende Wasserkarte öffnen und ihr bestätigter Stand prüfen.
- Der erste durchgängige Fall nutzt die lokale Kopie. Weitere Karten (#2648) und Geodatensätze (#2647) können später dieselbe fachliche Identität verwenden.
- Geteilte Endgeräte bleiben lesend. Externe Änderungen erfordern einen nachgewiesenen Schutz gegen konkurrierende Schreibzugriffe. Für öffentliche Daten muss die Kartenkopie den Export technisch auf erlaubte Felder begrenzen. Bis dahin bleiben die betroffenen Funktionen gesperrt.
- Ausgeschlossen sind Hardware- und Netzwerkprovisionierung, Löschung externer Geräte, Rohdatenarchiv, beliebige Formeleditoren, automatische historische Neuberechnung, eigenes Kartenprodukt und Deployment. Eine eigene gehostete Wasserkarte ist eine mögliche spätere Betriebsentscheidung.

## Impact

Betroffen sind Plugin-Katalog und SDK-Beiträge, Host-Inhaltsverwaltung, Schnittstellen, IAM, Datenbank, Studio-UI und der bestehende serverseitige Integrationspfad. Die Änderung ist additiv und je Instanz deaktivierbar. Der Pilot erfordert keine Änderung fremder Mandanten, des Mainservers oder der produktiven Wasserkarte.

Die Umsetzung aktualisiert [arc42 Bausteine](../../../docs/architecture/05-building-block-view.md), [Laufzeit](../../../docs/architecture/06-runtime-view.md) und [Querschnitt](../../../docs/architecture/08-cross-cutting-concepts.md). Architektur und Risikonachweise stehen in [design.md](design.md), Lieferabschnitte in [tasks.md](tasks.md). Der [Figma-Prototyp](https://www.figma.com/design/vtARXnoRF0IAWZTV1DkyDn) beschreibt die Abläufe. Maßgeblich für die Umsetzung sind die echten Studio-Komponenten.
