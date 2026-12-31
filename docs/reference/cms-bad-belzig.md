# SVA Studio für Bad Belzig · Technische Dokumentation zum CMS

**Arbeitspaket 2.9 · 31. Dezember 2026 · Prüffassung**

Grundlage ist der Studio-Quellstand `7521cc41dfe0a65a56f9ce778adc65309808f7f3`. Die Erweiterungen für Terminserien, Vorlagen und Ortsverknüpfungen beziehen sich auf PR #2644. Der zusätzliche lokale Entwicklungsstand zur Bildauslieferung ist gesondert gekennzeichnet. Die Zuordnung zur ausgelieferten Version und der Abrufnachweis für Bildvarianten stehen aus.

[Überblick](#1-überblick) · [Architektur](#2-technische-architektur) · [Nachrichten](#3-nachrichten) · [Veranstaltungen](#4-veranstaltungen) · [Orte](#5-orte-und-pois) · [Medien](#6-medienverwaltung-und-bildoptimierung) · [Zusammenspiel](#7-zusammenspiel-der-module) · [Diagnose](#8-betrieb-und-fehlerdiagnose) · [Referenzen](#9-technische-referenzen)

## 1. Überblick

Die Redaktion verwaltet Nachrichten (2.3), Veranstaltungen (2.4) und Orte (2.5) über eine gemeinsame Inhaltsübersicht. Die Mediathek (2.6) stellt Dateien für mehrere Beiträge bereit. Aus der Übersicht führt ein Eintrag zum jeweiligen Fachformular. Die dort verfügbaren Aktionen hängen von der ausgewählten Organisation und den Rechten des handelnden Kontos ab.

## 2. Technische Architektur

| Komponente | Aufgabe |
| --- | --- |
| Studio und Fachplugins | Die Oberfläche stellt Liste, Navigation und Medienauswahl bereit. Die Plugins prüfen die Eingaben und bilden sie auf die jeweiligen Inhaltsfelder ab. |
| Studio-Server | Prüft Sitzung, Mandant, Berechtigung und Eingaben. Übersetzt die Fachaufrufe für die GraphQL-Schnittstelle des Mainservers. |
| Studio-Datenbank | Hält eine mit dem Mainserver abgeglichene Kopie der Listendaten sowie Vorlagen, Medieninformationen und Verwendungsnachweise. |
| Mainserver | Speichert die Fachinhalte, berechnet Einzeltermine und stellt veröffentlichte Inhalte für die App bereit. |
| Medienverwaltung, Hintergrundprozesse und Objektspeicher | Die Medienverwaltung steuert Aufnahme und Zugriff. Ein Hintergrundprozess prüft und verarbeitet die Dateien. Der Objektspeicher hält Original und Varianten getrennt. |
| Mobile App | Ruft freigegebene Inhalte ab und stellt sie dar. Die Auswahl von Bildgrößen in der App ist nicht Gegenstand dieser Dokumentation. |

## 3. Nachrichten

**AP 2.3** · Die Redaktion erfasst Titel, Kategorien, Quelle und Inhaltsblöcke. Bilder können aus der Mediathek übernommen werden. Bei der Anlage sendet das Studio einen neuen Datensatz, bei der Bearbeitung zusätzlich die vorhandene ID. Der Mainserver speichert beide über die GraphQL-Operation `createNewsItem`.

Ein Entwurf bleibt unsichtbar. Bei sofortiger Veröffentlichung gibt die Redaktion den Beitrag direkt frei. Bei geplanter Veröffentlichung übermittelt das Studio zusätzlich den Freigabezeitpunkt. Der Status lässt sich auch aus der Übersicht ändern. Für Push-Mitteilungen gelten eigene Rechte und Versandzeiten.

## 4. Veranstaltungen

**AP 2.4** · Zum Veranstaltungsdatensatz gehören Termine, Ort, Beschreibung und bei Bedarf Veranstalter, Preise, Medien und Teilnahmebedingungen.

**Serien.** Start- und Enddatum begrenzen den Zeitraum. Das Intervall zählt Tage, Wochen, Monate oder Jahre. Bei Wochen bestimmt die Redaktion zusätzlich die Wochentage. Die Wiederholungsoption setzt die beiden Schnittstellenfelder `repeat` und `recurring` gemeinsam. Der Mainserver speichert die ausgenommenen Kalendertage und berechnet die Einzeltermine beim Ändern der Serie neu. Der Editor lädt wieder den Ausgangszeitraum. Der Kalender zeigt die Einzeltermine.

Beispiel für eine wöchentliche Serie vom 4. bis 18. Januar 2027 mit Montag als Wochentag und Intervall 1. Wird der 11. Januar ausgeschlossen, bleiben der 4. und der 18. Januar. Nach einer Änderung des Musters sind die Ausnahmen erneut zu prüfen.

**Vorlagen.** Die Redaktion speichert Formularwerte unter einem Namen für ihre Organisation. Das Studio übernimmt Titel, Kategorien, Beschreibung, Uhrzeiten, Ortsverknüpfung, Adressen, Kontakte, Links, Veranstalter, Preise, Teilnahmeangaben und bereits hochgeladene Medien als Verweise. Datum, Serienregel, Ausnahmen, Sichtbarkeit, Push und externe Kennung werden neu festgelegt. Bei der Neuanlage erzeugt die Übernahme eine unabhängige Kopie. Eine ausgewählte Vorlage lässt sich mit aktuellen Formularwerten aktualisieren. Erst das Speichern der Veranstaltung legt den Fachinhalt im Mainserver an. Änderungen an der Vorlage wirken sich auf bestehende Veranstaltungen nicht aus.

## 5. Orte und POIs

**AP 2.5** · Ein Point of Interest (POI) fasst Name, Beschreibung, Kategorien, Adressen, Kontakte, Öffnungszeiten und Medien zusammen. Die Redaktion kann Breiten- und Längengrad eingeben oder den Punkt auf der Karte setzen. Bei aktivierter Adresssuche kann sie passende Koordinaten übernehmen. Die Rückwärtssuche liefert zur Position einen Adressvorschlag. Das Studio speichert die geprüften Angaben beim Mainserver.

Bei der Auswahl eines POI in einer Veranstaltung übernimmt das Studio dessen ID und kopiert die erste Adresse mit Koordinaten in die erste Veranstaltungsadresse. Ein Wechsel ersetzt ID und erste Adresse. „Manueller Ort“ löst die Verknüpfung und lässt die Angaben zur weiteren Bearbeitung stehen. Ändert sich der POI später, muss die Redaktion den Veranstaltungsort bei Bedarf aktualisieren.

## 6. Medienverwaltung und Bildoptimierung

**AP 2.6** · Nach dem Upload prüft der Hintergrundprozess den Dateiinhalt. Für Bilder unterstützt er JPEG, PNG und WebP. MP3-Audio erfordert einen erfolgreichen Scan im geschützten Eingangsbereich. Erst nach Freigabe ist die Datei verwendbar.

| Ergebnis | Speicherung und Verwendung |
| --- | --- |
| Original | Ausgangsdatei mit eigener Medien-ID. Mehrere Inhalte können dieselbe Datei verwenden. |
| Automatische Varianten | Separate WebP-Dateien zum selben Bild. Zielgrößen sind 320 × 320 Pixel für die Vorschau, 800 × 450 für den Teaser und 1600 × 900 für das Titelbild. Kleinere Bilder werden nicht vergrößert. |
| Manuelle Bildkopie | Eine bewusste Bearbeitung erzeugt ein eigenes Medium mit neuer ID. Das Original bleibt erhalten. |

Im genannten Commit liefert die Auslieferungsschnittstelle die Adresse des Originals. **Im zusätzlichen lokalen Entwicklungsstand** wählt der Parameter `variant` eine der drei Größen aus. Für die Abnahme sind zwei Varianten desselben Bildes in der Zielumgebung abzurufen und jeweils Format, tatsächliche Maße, Dateigröße und sichtbare Qualität festzuhalten.

## 7. Zusammenspiel der Module

Eine Nachricht mit einem bereits für einen Ort verwendeten Bild durchläuft folgende Schritte.

1. Die Redaktion wählt das vorhandene Bild in der Mediathek. Ein erneuter Upload entfällt.
2. Das Nachrichtenformular übernimmt die dauerhafte Medienadresse und die Bildangaben in den Inhaltsblock. Veranstaltungen und Orte verwenden dasselbe Prinzip für ihre Medieneinträge.
3. Der Studio-Server prüft die Schreibberechtigung und übermittelt den Beitrag per GraphQL. Die Bilddatei bleibt im Objektspeicher.
4. Mit der bestätigten Inhalts-ID ordnet das Studio die Verwendung dem Medium zu. Die Inhaltsübersicht gleicht den Listeneintrag ab.
5. Nach Freigabe und Erreichen des Veröffentlichungszeitpunkts kann die App die Nachricht abrufen. Entfernt die Redaktion später das Bild aus dem Beitrag, bleibt es am Ort erhalten.

## 8. Betrieb und Fehlerdiagnose

Für Serienausnahmen zuerst den Mainserver mit Änderung !1173 und Datenbankmigration `20261231090000_add_recurring_exceptions_to_event_records.rb` bereitstellen. Anschließend beim Studio-Rollout Migration 0130 für die Terminvorlagen berücksichtigen.

| Beobachtung | Erste Prüfung |
| --- | --- |
| Ein Inhalt fehlt in der Liste | Organisation, Filter und Leserechte prüfen. Bei abweichender Detailansicht den letzten Listenabgleich prüfen. |
| Eine Serie zeigt unerwartete Termine | Zeitraum, Intervall, Wochentage und Ausnahmen vergleichen. Bei unbekannten Schnittstellenfeldern den Mainserver-Stand prüfen. |
| Eine Vorlage fehlt | Aktive Organisation prüfen. Bei einem Namenskonflikt vorhandene Vorlage auswählen oder einen anderen Namen vergeben. |
| Ein Medium ist noch gesperrt | Verarbeitungsstatus, Scanergebnis und verfügbaren Speicher prüfen. |
| Inhalt gespeichert, Medienzuordnung fehlgeschlagen | Bestehenden Inhalt erneut öffnen und Zuordnung prüfen. Eine erneute Anlage kann ein Duplikat erzeugen. |

## 9. Technische Referenzen

Die folgenden Pfade beziehen sich auf den Studio-Server. Er verwaltet die Verbindung zum Mainserver.

| Arbeitspaket | Schnittstelle und Daten |
| --- | --- |
| [2.3 Nachrichten](#3-nachrichten) | `/api/v1/mainserver/news` mit Inhaltsblöcken, `visible` und `publishedAt` |
| [2.4 Veranstaltungen](#4-veranstaltungen) | `/api/v1/mainserver/events` mit `recurringSource`, `recurringExceptions` und `pointOfInterestId` |
| [2.5 Orte](#5-orte-und-pois) | `/api/v1/mainserver/poi` mit `addresses` und `mediaContents` |
| [2.6 Medien](#6-medienverwaltung-und-bildoptimierung) | `GET /api/v1/iam/media/{assetId}/delivery` liefert eine URL. Lokal zusätzlich `?variant=thumbnail`, `?variant=teaser` oder `?variant=hero`. |

Für die drei Fachinhalte legt POST einen Datensatz an. Mit angehängter ID liest GET den Einzelinhalt, PATCH aktualisiert ihn und DELETE löscht ihn.
