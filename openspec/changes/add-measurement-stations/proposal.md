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

## Erweiterung um Redaktion und Inhaltskarte

Die Redaktion soll im bestehenden Messstelleneditor einen Standort auf der Karte korrigieren, beschreiben und nach Prüfung in der eigenen Wasserkarte aktualisieren können. Die interne Inhaltskarte dient auch zur Pflege ausgeblendeter Messstellen. Sie übernimmt den gemeinsamen Tabellenwechsel, Filter, Zugriffsschutz und die Navigation aus der Inhaltsverwaltung. Im Editor bleiben numerische Eingaben neben der verschiebbaren Markierung nutzbar. Vorhandene Datensätze bleiben ohne erneute Eingabe lesbar.

Zur öffentlichen Auswahl gehören Bezeichnung, Koordinaten, Beschreibung, Vegetation, Flächennutzung, öffentliche Erläuterung der Messwerte und ein freigegebenes Standortbild mit Alternativtext. Sensor- und Installationsangaben, Wartungsnotiz und Betriebsstatus bleiben intern. Der erste Nachweis verwendet die vier vorhandenen fiktiven Standorte und ausschließlich die eigene Demokopie. Weder die Originalkarte noch reale Geräte, andere Mandanten oder historische Messreihen werden verändert.

Speichern versioniert die lokalen Daten. Eine separate Aktion zeigt die öffentlichen Änderungen und überträgt den gespeicherten Stand nach ausdrücklicher Bestätigung. Sie ändert keine Kartenfreigabe. Die bestehende Brücke prüft Gerätezuordnung, Ausgangsstand und Vorgangskennung. Der Server liest die freigegebenen Felder aus der autorisierten Revision und prüft das Ergebnis am Gerät und bei sichtbaren Stationen zusätzlich im Kartenexport. Konflikte, Teilerfolg und ein veralteter Export dürfen keine Erfolgsmeldung erzeugen. Das Deaktivieren der Übertragung lässt die lokale Redaktion und die bisherige Karte verfügbar.

## Korrektur des Zugriffs auf bestehende Messstellen

Berechtigte Personen sollen eine vorhandene Messstelle und das vorhandene Messnetz auch im persönlichen Kontext verwalten können. Maßgeblich sind die effektiven Berechtigungen je Aktion und Ziel. Betroffen sind die tenantbezogene Prüfung von Sammlungen im Dispatcher, der SDK-Ausführungskontext, der vorhandene Messstellen-Host, das lokale Inhaltsupdate und die Anzeige fehlgeschlagener Abrufe. Die Prüfung bestehender Eigentümer und der Schutz vor konkurrierenden Änderungen bleiben erhalten. Keine Umwidmung von Daten, neue Rolle, Änderung an anderen Fachmodulen oder Änderung an der Wasserkarte. Das erstmalige Anlegen bleibt organisationsgebunden. Siehe die oben verlinkten arc42-Abschnitte.
