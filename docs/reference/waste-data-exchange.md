# Waste-Fachdaten austauschen

Der Waste-Datenaustausch überträgt realistische Fachdaten zwischen Studio-Instanzen. Er ist kein Tenant- oder Datenbankklon: Zielseitig vorhandene Datensätze werden nicht gelöscht, Instanzidentität, Zugangsdaten, IAM-, Audit-, Job- und Monitoringdaten bleiben im Ziel.

## Datenschutzgrenze

Nicht exportiert oder importiert werden:

- E-Mail-Abonnements und deren ausgewählte Empfängeradressen
- Consent-Zeitpunkte und -Versionen
- DOI- und Abmeldetoken beziehungsweise deren Hashes
- Reminder-Outbox, Versandpayloads, Leases, Retries und Fehlerzustände
- Datenbank-URLs, Credentials und technische Instanzidentitäten

Die Reminder-Konfiguration einer Fraktion bleibt enthalten. Sie beschreibt nur das fachliche Kanalverhalten und enthält keine Abonnenten. Beim Import portabler Einstellungen bleibt eine bereits vorhandene E-Mail-Konfiguration des Ziels unverändert.

## Profile und Formate

Für Fraktionen, Geografie und Abholpunkte, Abstandspresets, Touren, Abholpunkt-Tour-Zuordnungen, Tour-Einsätze, Ausweichtermine, Feiertagsregeln sowie portable Einstellungen existiert jeweils ein versioniertes JSON-Profil. Ein einzelnes Profil kann als JSON exportiert und importiert werden. Mehrere ausgewählte Profile werden als ZIP-Paket mit Manifest, Abhängigkeiten, Datensatzanzahlen und SHA-256-Prüfsummen übertragen.

Das Profil `waste-management.ausweichtermine` exportiert Terminänderungen in Version `2.0.0`. Ein tourbezogener Ausfall enthält `actualDate: null`, das ursprüngliche ISO-Kalenderdatum und Jahresbezug. Globale und tourbezogene Verschiebungen enthalten weiterhin ein Ersatzdatum. Studio kann Exporte der Version `1.0.0` mit Ersatzdaten einlesen. Beim Import eines Ausfalls werden seine Tour und der ursprüngliche Abfuhrtermin geprüft. Die Importvorschau verwendet bei solchen Dateien eine zurückgerollte Transaktion, damit auch neu im Paket enthaltene Touren geprüft werden können.

Die bisherigen CSV-/XLSX-Importe bleiben als kompatible, einseitige Eingangsadapter bestehen. Sie sind kein vollständiger Roundtrip-Vertrag. Der CSV-Spezialimport „Tourzuordnungen nach Fraktionen“ bleibt separat und erzeugt fehlende Fachdaten weiterhin mit seinen dokumentierten Defaults.

Für einen datierten Halt die CSV-Vorlage „Tourzuordnungen nach Fraktionen“ verwenden. Eine gültige Kopfzeile ist `Einsatz-ID;Ort;Abholdatum;Hinweis;Schadstoffmobil`, wobei `Schadstoffmobil` für die konkrete Fraktion steht. In der Fraktionsspalte steht der zugehörige Tourname. Bei der Importaufbereitung für jeden eigenständigen Halt eine eigene Einsatz-ID vergeben. Das Abholdatum akzeptiert `TT.MM.JJJJ` und `JJJJ-MM-TT`, auch gemischt in einer Datei. Studio prüft das Kalenderdatum und normalisiert es für Vorschau und Import auf `JJJJ-MM-TT`. Uhrzeit und Standort gehören gemeinsam in `Hinweis`. Zusatzspalten wie `Straße` und `Hausnummern` stehen bei Bedarf vor `Abholdatum` und `Hinweis`.

## Feldsemantik

- `required`: Der Wert muss im Import vorhanden und gültig sein.
- `optional`: Der Wert darf fehlen. Explizites `null` leert ein nullable Zielfeld.
- `defaultable`: Beim Anlegen wird bei fehlendem Wert der dokumentierte Default verwendet. Beim Aktualisieren bleibt ein ausgelassener Wert unverändert.

Systemexporte schreiben alle enthaltenen Felder deterministisch aus. Technische Zeitstempel werden im Ziel neu verwaltet. Stabile fachliche IDs bleiben erhalten, damit Referenzen zwischen Profilen auflösbar sind.

## Schadstoffmobil-Jahresliste

Unter **Abfallkalender → Datentools → Importe → Schadstoffmobil-Termine** die vollständige Jahresliste als CSV hochladen und einen Tourentwurf für Einzel-Einsätze wählen. Das Originalformat mit `Ortsteil`, `Datum`, `Wochentag`, `Zeit` und `Standort` kann direkt verwendet werden. `Region` und `PLZ` helfen bei der Zuordnung, falls sie in der Datei vorhanden sind. UTF-8 und Windows-1252 werden unterstützt.

Die Vorschau ordnet eindeutige Treffer aktiven ortsweiten Abholorten zu. Abweichende Schreibweisen und Mehrdeutigkeiten lassen sich über die Abholort-Auswahl klären. Mehrere Halte mit verschiedenen Uhrzeiten oder Standortangaben bleiben einzeln erhalten. Technische IDs werden im Studio ermittelt.

Die bestätigte Vorschau gleicht die Einzel-Einsätze des Jahres in diesem Entwurf ab. Ein geänderter Halt erscheint als entfallender und neuer Eintrag. Andere Jahre, bestehende Stammdaten und die Veröffentlichung sind vom Import ausgenommen. Sind noch alte Abholtermine im früheren Datenmodell vorhanden, kann für den Import ein leerer Tourentwurf verwendet werden.

## Ablauf im Studio

1. Unter „Datentools“ mit `waste-management.export.execute` ein Profil für JSON oder mehrere Profile für ZIP auswählen.
2. Den Exportjob starten und nach erfolgreichem Abschluss das geschützte Artefakt herunterladen. Der Download wird erneut gegen Instanz, Actor und Berechtigung geprüft und läuft nach 24 Stunden ab.
3. In der Zielinstanz mit `waste-management.import.execute` das passende JSON-Profil oder „Waste-Datenpaket“ wählen und die Datei hochladen. Der Upload wird vor dem Job instanzgebunden im geschützten Objektspeicher abgelegt; Jobdaten enthalten nur eine nicht erratbare Referenz und niemals Datei- oder Base64-Inhalte.
4. Optional zuerst einen Dry-Run ausführen. Er validiert Vertrag, Version, Pflichtwerte, Defaults und Referenzen und schreibt keine Fachdaten.
5. Den Import starten. Einzelprofile und Pakete werden ohne fachlichen Teilerfolg geschrieben. Portable Schnittstelleneinstellungen werden vor dem Waste-Datenbank-Commit gespeichert; schlägt der Commit danach fehl, stellt das System die vorherige Schnittstellenkonfiguration wieder her.

Unter **Datentools → Letzter Prozess** stehen die Bezeichnung des Vorgangs
und sein Status. **Jobdetails öffnen** führt mit entsprechender Berechtigung
zu den technischen Angaben.

Portable Kalender- und Feiertagseinstellungen werden zusätzlich in der ausgewählten Schnittstellenkonfiguration aktualisiert. Binäre Branding-Artefakte werden nicht kopiert; lediglich ihre konfigurierte Referenz ist portabel.

## Paketgrenzen

Ein Export akzeptiert höchstens neun Profile. JSON ist auf genau ein Profil beschränkt. Mehrprofil-Exporte lesen alle Waste-Daten innerhalb eines schreibgeschützten `REPEATABLE READ`-Snapshots. Ein ZIP wird vollständig vor der Mutation validiert und in kanonischer Abhängigkeitsreihenfolge importiert. Erforderliche Referenzlisten müssen mindestens einen nicht leeren Eintrag enthalten; Enum-Felder werden bereits im Preflight gegen die fachlichen Vertragswerte geprüft. Für Importuploads und importierte ZIP-Pakete gelten folgende Grenzen:

- höchstens 16 MiB komprimierte Paketgröße
- höchstens 16 MiB Uploadgröße; größere Dateien werden vor dem Speichern abgewiesen
- höchstens zehn flache, eindeutig benannte Einträge, einschließlich Manifest
- höchstens 16 MiB unkomprimierte Größe je Eintrag
- höchstens 64 MiB unkomprimierte Gesamtgröße
- höchstens 256 KiB für `manifest.json`

Einträge werden anhand ihrer ZIP-Metadaten vor der Dekompression abgewiesen, sobald eine Grenze überschritten wird. Exportartefakte liegen nicht öffentlich im Media-Speicher und werden nicht als Bürger-Feed angeboten.
