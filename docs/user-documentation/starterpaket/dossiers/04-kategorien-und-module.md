# Dossier 4: Kategorien und Module

## `categories.overview` – Kategorien

- **Route / Typ / Owner:** `/categories`, Übersicht, Host.
- **Nutzerziel:** Mainserver-Kategorien und ihre Hierarchie verwalten.
- **Produktfakten:** Die Seite zeigt aktive und inaktive Kategorien mit Hierarchie, Position und
  Datentypen. Datentypen erscheinen mit ihrer lokalisierten Bezeichnung; nicht mehr registrierte
  Typen bleiben mit ihrer Kennung und dem Hinweis „nicht mehr verfügbar“ sichtbar. Ein Klick auf den
  Kategorienamen öffnet schreibgeschützte Details mit ID, Icon, Benachrichtigungs-E-Mail sowie
  Erstellungs- und Änderungszeitpunkt; fehlende Angaben werden als „—“ angezeigt. Die Details sind
  auch mit reiner Leseberechtigung erreichbar. Je nach Berechtigung lassen sich Kategorien anlegen,
  bearbeiten, als Unterkategorie einordnen und nach einer Bestätigung sicher löschen.
  Statusänderungen mit Unterkategorien werden vor dem Speichern bestätigt; bestehende Verwendungen
  blockieren das Löschen und werden nach Art und Anzahl angezeigt.
- **Kontextabhängig:** Laden erfordert `categories.read`, aktive Mainserver-Integration und passende
  persönliche oder organisatorische Credentials.
- **Redaktionelle Leitfragen:** Wie liest man die flache Hierarchiedarstellung? Welche Auswirkungen
  hat eine Statusänderung auf Unterkategorien? Welche Zuordnungen blockieren das Löschen?
- **Stichwörter / Querverweise:** Kategorie, Hierarchie, Datentyp, Status, Mainserver, Safe-Delete;
  weiter zu Inhaltstypen mit Kategorieauswahl.
- **Evidenz:** `packages/plugin-categories/src/categories.pages.tsx`,
  `packages/plugin-categories/src/plugin.translations.ts`.

## `modules.overview` – Module

- **Route / Typ / Owner:** `/modules`, Übersicht, Host.
- **Nutzerziel:** Modulfreigaben einer Instanz prüfen oder administrativ verwalten.
- **Produktfakten:** Im Tenantkontext zeigt die Seite alle bekannten Module mit aktivem oder
  inaktivem Status und Beschreibung. Ohne tenantgebundene Sitzung muss zuerst ausdrücklich eine
  Instanz ausgewählt werden; es gibt keine automatische Vorauswahl. Erst danach können deren Module
  zugewiesen oder entzogen werden; zusätzlich bestehen Aktionen zum Neuaufbau der
  IAM-Basis und zur Initialisierung der Tenant-Admin-Struktur.
- **Kontextabhängig:** Die Verwaltungsansicht benötigt Instanz- und Modulrechte. Beim Entziehen
  werden zugehörige Berechtigungen und IAM-Basis entfernt.
- **Redaktionelle Leitfragen:** Wann sieht man die reine Statusansicht? Was bewirkt Modulzuweisung im
  Unterschied zu Rollenrechten? Wann ist ein Neuaufbau der IAM-Basis fachlich zulässig?
- **Stichwörter / Querverweise:** Instanzmodul, Fachbereich, IAM-Basis, zuweisen, entziehen;
  weiter zu Instanzdetails, Rollen und Berechtigungen.
- **Evidenz:** `routes/admin/modules/-modules-page.tsx`,
  `i18n/resources/de/admin/instances/instanceModules.resources.ts`.

## Deutsche App-Texte und Sprachen

Root pflegt unter „App → Gemeinsame App-Texte“ die deutschen Standards. Importiert wird eine von der App-Entwicklung vorbereitete JSON-Datei mit Textkennungen, Ausgangswerten und Platzhalterregeln; `texts.js` wird vorerst manuell in dieses Format überführt. Der Import erzeugt einen Entwurf. „Textstand sichern“ bleibt lokal und veröffentlicht nichts an die Mobile-App.

Für die kommunale Redaktion weist die Plattformadministration unter „Module“ der gewünschten Instanz „App“ zu. Berechtigte Nutzer pflegen danach unter „App → App-Texte“ deutsche Texte und wählen dort die gemeinsame Basis. Beim Zuweisen von „Mehrsprachigkeit“ wird „App“ automatisch mit zugewiesen. Wurde „App“ ausdrücklich deaktiviert, muss es zuerst wieder aktiviert werden. Solange „Mehrsprachigkeit“ zugewiesen ist, kann „App“ nicht entzogen werden.

Der eigenständige Navigationspunkt „Sprachen“ entfällt. Nach Aktivierung des Mehrsprachigkeitsmoduls wird DeepL im Bereich „Schnittstellen“ angeboten. Ein berechtigter Instanzadministrator hinterlegt dort den eigenen API-Key und Tarif, speichert, führt „Verbindung prüfen und Sprachen laden“ ausdrücklich aus und wählt anschließend die gewünschten technisch unterstützten Zielsprachen. Alle von DeepL als stabile Zielsprachen gemeldeten Sprachen werden alphabetisch angeboten, unabhängig vom Umfang des Magdeburger Piloten. Deutsch bleibt Ausgangssprache. Pro Sprache wird genau eine Variante gewählt; bei mehreren Varianten erscheint das kompakte Dropdown rechts in derselben Zeile erst nach Auswahl der Sprache. Es gibt keine zweite Sprachfreigabeliste. Die Prüfung steht neben Speichern und Abbrechen; nach Erfolg bleiben ein dezenter Prüfstatus und „Verbindung erneut prüfen“ verfügbar. Änderungen an Sprachwahl oder Anzeigename sperren die Prüfung nicht und bleiben beim Aktualisieren des Prüfergebnisses erhalten. Änderungen an Key, Tarif oder Aktivierung müssen zunächst gespeichert werden. Das Modul zeigt bis dahin einen Einrichtungshinweis. Ohne `integration.manage` wird die Einrichtung durch einen berechtigten Administrator erklärt. Erst eine geprüfte Konfiguration mit mindestens einer gespeicherten Zielsprache erlaubt neue abhängige Katalogänderungen. Die deutsche Textpflege ist mit aktivem Modul „App“ auch bei fehlender DeepL-Einrichtung verfügbar. Vorhandene Texte bleiben bei Providerstörungen erhalten. Der Abschnitt verändert noch keine ausgelieferten Apps und keine Studio-Oberflächensprache.

Unter „App → Mehrsprachigkeit“ übernimmt die Aktion „Aktuelle Sprachauswahl übernehmen“ die erlaubten zusätzlichen Sprachen in den bestehenden Entwurf. Dort werden Fremdsprachen bearbeitet; deutsche Ausgangstexte bleiben im Hostbereich. Bestehende Sprachkorrekturen bleiben bei einer Sperre gespeichert.

Die Aktion „Fehlende Übersetzungen erstellen“ startet ausdrücklich einen DeepL-Auftrag für fehlende oder veraltete Standardtexte. Manuelle Korrekturen bleiben erhalten. Quelle ist der gewählte gemeinsame deutsche Ausgangsstand; eigene deutsche Texte lassen sich gezielt im Editor „Diesen deutschen Text übersetzen“. Die Aktion erscheint nur beim gespeicherten eigenen deutschen Text. Zuerst werden die Zielsprachen ausgewählt; das Überschreiben einer manuellen Korrektur muss anschließend für jede betroffene Sprache separat bestätigt werden. „Auf Standard zurücksetzen“ entfernt nur den eigenen Wert. Fortschritt wird gespeichert; eine konkurrierende Bearbeitung stoppt einen alten Auftrag. DeepL kann Kosten verursachen. „Textstand sichern“ bleibt eine getrennte lokale Aktion; die Apps werden dadurch noch nicht beliefert. Falls Texte fehlen oder eine Korrektur für die aktuelle Quelle beziehungsweise Sprachvariante bestätigt werden muss, zeigt die Aktion die betroffenen Sprachen und Textkennungen an. Ein Klick öffnet den Eintrag; „Korrektur bestätigen“ behält den manuellen Text bei. Gesicherte Textstände zeigen ihre enthaltenen Sprachen und ihren Bearbeitungsstand direkt in der Liste und über der Vorschau. Ein älterer gesicherter Stand ändert sich durch neue Übersetzungen im Entwurf nicht.

Gesicherte Textstände werden unter „App-Texte“ und „Mehrsprachigkeit“ vollständig mit allen enthaltenen Sprachen und dem zugehörigen Bearbeitungsstand angezeigt. Die unveränderliche Vorschau darf auch frühere, inzwischen nicht mehr aktivierte Sprachfassungen zeigen. Die Bearbeitung unter „App-Texte“ bleibt ausschließlich deutsch; die aktuelle Sprachfreigabe begrenzt weiterhin die Bearbeitung und das neue Sichern im Mehrsprachigkeitsmodul.

Bei vorhandenem kommunalem Entwurf wird die aktuell verwendete zentrale Basis mit Textbestand, Textstandnummer und Sprachen angezeigt. Die Auswahl bleibt geschlossen. Nur wenn eine andere zentrale Basis desselben Textbestands verfügbar ist, lässt sich „Ausgangsstand wechseln“ öffnen und anschließend ausdrücklich übernehmen oder abbrechen. „Eigenen App-Textentwurf anlegen“ erscheint ausschließlich ohne bestehenden Entwurf. Eigene gesicherte Instanzstände sind keine zentralen Basisangebote.

Vor einem Sammelauftrag werden die tatsächlich fehlenden oder veralteten Standardtexte insgesamt und je Zielsprache gezählt. Ist nichts zu übersetzen, werden weder ein Job noch eine DeepL-Anfrage erzeugt. Der gespeicherte Fortschritt unterscheidet übersetzte und übersprungene Texte und nennt die zuletzt bearbeitete Sprache. Bei einem Abbruch oder Fehler bleiben nicht gespeicherte Texte offen; der sichere Fehlerstatus erklärt die Ursache. Ein späterer Lauf setzt auf dem gespeicherten Stand auf.

## `mobile-app.configuration` – App-Konfiguration

- **Route:** `/app-configuration`. Die Module `app` und `application-workspace` müssen der Instanz zugewiesen sein.
- **App-Konfiguration:** Berechtigte können in der Seitenleiste **Anwendungen → App → App-Konfiguration** öffnen und dort eine JSON-Datei und die gewünschte Variante auswählen. Das Formular für `globalSettings` bearbeitet die Zeilen für Service-Kacheltitel; die alternative Standortwahl steht seit #2181 auf der Seite **Allgemein**. „Im Mainserver speichern“ gleicht die Änderung direkt ab. Wenn sich der Stand geändert hat, zeigt Studio Ausgangswert, eigene Änderung und aktuellen Mainserver-Wert. Bei einem Konflikt ist pro Feld eine Auswahl notwendig. Die Dateiliste lässt sich ausdrücklich aktualisieren.
- **Varianten verwalten:** Die gewählte Variante dient als Vorlage für eine vollständige Kopie. Eine leere Zielversion erzeugt eine unversionierte Variante. Studio prüft, ob die Zielversion bereits vorhanden ist. Dateien, deren Name sich beim Anlegen im Mainserver ändern würde, lassen sich derzeit nicht kopieren. Beim Löschen nennt der Dialog Datei, Version und ID. Die App kann danach eine andere Variante verwenden.
- **Rechte für App-Konfiguration:** `application-workspace.settings.read` zum Lesen, zusätzlich `application-workspace.settings.update` zum Speichern und zusätzlich `integration.manage` zum Anlegen oder Löschen von Varianten.

## `mobile-app.general` – Allgemein

- **Route / Typ / Owner:** `/app-configuration/general`, Detail, Plugin `app-general`. Die Module `app` und `app-general` müssen zugewiesen sein.
- **Bedienung (Deutsch):** Der Reiter „Standort“ legt mit „Standortfunktionen der App“ fest, ob die App nach dem Standort fragt, Orte nach Entfernung sortiert und in den App-Einstellungen den Eintrag „Standort“ zeigt. Erst bei eingeschaltetem Schalter erscheinen „Alternative Standortwahl anbieten“ und der Ersatzstandort mit Breiten- und Längengrad; beide Werte gehören zusammen, „Festlegung entfernen“ entfernt beide. Gehen beim Ausschalten Einstellungen verloren, fragt die Seite nach und nennt sie. Enthält die Datei Standort-Angaben, die das Studio nicht kennt, lässt sich der Schalter nicht ausschalten; das SVS-Team kann das im Mainserver tun. Der Reiter „Intro“ schaltet das Intro beim ersten Start ein oder aus und zeigt die Folien in der Reihenfolge der App. Je Folie sind Titel, Text und Bild Pflicht; „Bild ändern“ öffnet die Medienauswahl. „Beim Weiterblättern“ legt fest, was die App beim Verlassen der Folie tut; bei „Datenschutz zustimmen lassen“ wird die Datenschutz-Datei aus den HTML-Seiten des Mainservers gewählt. „Nach oben“, „Nach unten“ und „Folie entfernen“ ändern die Liste. Folien, die die App nicht anzeigt, sind markiert und bleiben unverändert, bis sie bearbeitet werden. Ein Speichern übernimmt beide Reiter.
- **Ältere App-Versionen:** Wie bei den Modulseiten: ältere Varianten erst nach „Diese Version bearbeiten“, Speichern mit Rückfrage. Die Folien gehören zur Variante von `appIntroSlides` mit denselben App-Versionen; gibt es nur eine unversionierte Datei, ist sie von der neuesten Variante aus bearbeitbar und gilt für alle App-Versionen. Fehlt die Datei, zeigt der Reiter einen Hinweis.
- **Instructions (English):** Use the “Location” tab to switch the app's location features on or off, offer the alternative location choice and set a fallback location (both coordinates). Use the “Intro” tab to switch the intro on or off and to edit, reorder or remove its slides. One save stores both tabs.
- **Berechtigung:** `app-general.appConfiguration.read` zum Ansehen, zusätzlich `app-general.appConfiguration.update` zum Speichern. Ohne Schreibrecht heißt die Seite „Allgemein ansehen“. Das Recht der Seite „App-Konfiguration“ öffnet diese Seite nicht.

## `mobile-app.modules` – App-Module

- **Route / Typ:** `/app-configuration/modules`, Übersicht. Das Modul `app` muss der Instanz zugewiesen sein.
- **Bedienung (Deutsch):** In der Seitenleiste **Anwendungen → App → Module** öffnen. Die Kacheln sind nach Themen gruppiert; sichtbar sind nur Module, die für die Kommune aktiv sind und für die ein Leserecht besteht. Oben wählt „App-Version“ die Variante von `globalSettings`, die auf den Modulseiten bearbeitet wird; ohne Auswahl gilt die neueste Version. Die Auswahl wird nicht gespeichert.
- **Instructions (English):** Open Applications → App → Modules. Tiles are grouped by topic and appear only for active modules you may read. The app version selector chooses which `globalSettings` variant the module pages edit; the newest is the default.
- **Berechtigung:** Leserecht eines App-Moduls, zum Beispiel `weather.appConfiguration.read` oder `poi.appConfiguration.read`. Der Versionswähler erscheint nur mit Leserecht für eine Einstellung aus `globalSettings`.

## `mobile-app.modules.places` – Orte

- **Route / Typ / Owner:** `/app-configuration/modules/places`, Detail, Plugin `poi`. Die Module `app` und `poi` müssen zugewiesen sein.
- **Bedienung (Deutsch):** Die Karte „Öffnungszeiten“ legt fest, wie die App Öffnungszeiten in der Ortsansicht darstellt. „Status „Geöffnet / Geschlossen“ anzeigen“ blendet den Hinweis ein, ob ein Ort gerade geöffnet ist; die Öffnungszeiten selbst bleiben immer sichtbar. „Gleiche Öffnungszeiten zusammenfassen“ fasst Wochentage mit gleichen Zeiten zu einer Zeile zusammen, ausgeschaltet steht jeder Tag einzeln. Ohne Angabe stehen beide Schalter an, so wie die App dann den Status zeigt und zusammenfasst; erst das Umschalten legt einen Wert fest. Steht in der Datei kein Wert (`null`), sagt die Seite das und nennt, was die App dann tut. Wer einen Schalter zurück in die Ausgangsstellung bringt, hat nichts geändert.
- **Ältere App-Versionen:** Der Status wirkt ab App 4.0.1, das Zusammenfassen ab App 5.0.0. In Varianten davor ist der jeweilige Schalter gesperrt und trägt einen Hinweis; sonst gilt dasselbe wie bei Wetter.
- **Instructions (English):** Use the two switches in the opening times card. Without a value both switches are on, as the app then shows the status and groups identical times. Switching back to the loaded position is no change.
- **Berechtigung:** `poi.appConfiguration.read` zum Ansehen, zusätzlich `poi.appConfiguration.update` zum Speichern. Inhaltsrechte für Orte (`poi.read`, `poi.update`) öffnen die Seite nicht. Ohne Schreibrecht heißt die Seite „Orte ansehen“.

## `mobile-app.modules.weather` – Wetter

- **Route / Typ / Owner:** `/app-configuration/modules/weather`, Detail, Plugin `weather`. Die Module `app` und `weather` müssen zugewiesen sein.
- **Bedienung (Deutsch):** Im Reiter „Unwetterwarnungen“ schaltet „Unwetterwarnungen anzeigen“ die amtlichen Warnungen in der App ein oder aus; ohne Angabe steht der Schalter aus, so wie die App sich dann verhält. Im Reiter „Wassertemperatur“ werden die HTTPS-Adresse des Messdienstes und ein optionaler Zugangsschlüssel gepflegt. Der Schlüssel wird nie angezeigt: „Schlüssel ersetzen“ öffnet ein Passwortfeld, „Schlüssel entfernen“ fragt nach. Eine neue Adresse verlangt einen neuen Schlüssel, wenn einer hinterlegt ist; die Seite sagt das schon vor dem Speichern. Leeren der Adresse entfernt Adresse und Schlüssel. Ist der hinterlegte Schlüssel nicht lesbar, lässt sich die Adresse erst ändern, wenn er im Mainserver korrigiert ist. Vor dem Speichern einer neuen Adresse oder eines neuen Schlüssels ruft Studio den Messdienst einmal ab; schlägt das fehl, wird nichts gespeichert.
- **Ältere App-Versionen:** Eine ältere Variante ist zunächst nur lesbar. „Diese Version bearbeiten“ schaltet sie frei; das Speichern fragt nach. Einstellungen, die erst ab einer neueren App wirken, sind in Varianten davor gesperrt und tragen einen Hinweis.
- **Instructions (English):** Use the weather alerts switch and the water temperature address and key. The key is never shown; replace or remove it explicitly. Saving a new address or key is checked against the service first.
- **Berechtigung:** `weather.appConfiguration.read` zum Ansehen, zusätzlich `weather.appConfiguration.update` zum Speichern. Ohne Schreibrecht heißt die Seite „Wetter ansehen“.

## `mobile-app.modules.news` – Nachrichten

- **Route / Typ / Owner:** `/app-configuration/modules/news`, Detail, Plugin `news`. Die Module `app` und `news` müssen zugewiesen sein.
- **Bedienung (Deutsch):** Unter „Anzeige“ legen Sie fest, wie das Datum in Nachrichtenlisten und in der geöffneten Nachricht aussieht und wie viele Nachrichten die Übersicht auf einmal lädt. Ein eigenes Datumsformat aus der Datei bleibt, bis Sie ein anderes wählen. Unter „Nachrichtenbereiche“ steht je Block der Startseite ein Bereich mit Überschrift, Titel in der Nachricht, Button-Text und Kategorie; weitere Kategorien gelten für die Übersicht. „Bereich hinzufügen“ legt einen neuen Bereich an, „Nach oben“ und „Nach unten“ ändern die Reihenfolge. Überschrift und Titel in der Nachricht sind Pflicht, ohne Button-Text erscheint kein Button. Entfernen Sie den letzten Bereich, fragt die Seite nach: Die App zeigt dann wieder einen Bereich „Nachrichten“ mit allen Nachrichten. Hat die Startseite der App eigene Nachrichtenblöcke, weist die Seite darauf hin; diese pflegen Sie auf der Seite „Startseite“. Wurden die Bereiche inzwischen im Mainserver geändert, übernehmen Sie dessen Stand und nehmen Ihre Änderungen danach neu vor.
- **Ältere App-Versionen:** Datumsformate wirken ab App 5.0.0, die Anzahl ab App 3.2.6 und weitere Kategorien ab App 3.0.0; davor sind die Felder gesperrt. Sonst gilt wie bei Wetter: ältere Varianten erst nach „Diese Version bearbeiten“, Speichern mit Rückfrage.
- **Instructions (English):** Set the date formats and the number of news items per load under “Display”. Under “News sections”, add, edit, reorder and remove the news blocks of the home screen, each with heading, title in the news item, optional button text and category. Removing the last section brings back the app's default section.
- **Berechtigung:** `news.appConfiguration.read` zum Ansehen, zusätzlich `news.appConfiguration.update` zum Speichern. Ohne Schreibrecht heißt die Seite „Nachrichten ansehen“. Die Inhaltsrechte des Plugins `news` reichen nicht; für die Auswahl der Kategorien ist kein weiteres Recht nötig.

## `mobile-app.modules.events` – Events

- **Route / Typ / Owner:** `/app-configuration/modules/events`, Detail, Plugin `events`. Die Module `app` und `events` müssen zugewiesen sein.
- **Bedienung (Deutsch):** Der Reiter „Liste und Kalender“ legt den Umschalter zwischen Liste und Kalender, die Termine des Tages unter dem Kalender, die Punkte pro Tag und die Anzahl Veranstaltungen pro Ladevorgang fest. Die Anzahl wirkt nur für die Liste, die über den Startseitenblock „Veranstaltungen“ geöffnet wird; ist der Block ausgeblendet, zeigt die Seite „Wirkt derzeit nicht“. Weitere Inhalte im Kalender (zum Beispiel „Baustellen“) werden nur angezeigt; sie erscheinen auch in der Liste, im Startseitenblock und im Widget. Der Reiter „Detailansicht“ legt fest, wie viele Termine eine Veranstaltung zuerst zeigt und wie der Button für weitere Termine heißt. Im Reiter „Veranstaltung melden“ stehen der Hinweis über der Liste und der Button, mit dem Bürgerinnen und Bürger Veranstaltungen melden: „Über der Liste“ öffnet immer einen Link, „Unten, schwebend“ einen Link oder das Formular der App. „Kein Button“ entfernt Beschriftung, Link und Einleitung. Eine Einleitung mit Formatierungen, die das Studio nicht bearbeiten kann, bleibt schreibgeschützt, bis sie über „Ersetzen“ neu geschrieben oder nach Rückfrage entfernt wird. Ohne Angabe zeigt ein Feld, was die App dann tut (Schalter in dieser Stellung, leeres Feld mit dem App-Standard als Platzhalter), und der Hilfetext nennt es; „Festlegung entfernen“ stellt den App-Standard wieder her.
- **Ältere App-Versionen:** In Apps vor 4.0.3 erscheint der Button immer über der Liste und nur mit Link; Varianten, die vor 4.0.3 enden, zeigen die Button-Einstellungen schreibgeschützt. Ein Button aus älteren Dateien ohne Button-Art erscheint als „Kein Button“ mit Hinweis. Steht für den Button ein unbekannter oder unlesbarer Wert in der Datei, sind die Button-Einstellungen schreibgeschützt, bis das SVS-Team ihn im Mainserver korrigiert; der Hinweis über der Liste bleibt bearbeitbar. Sonst gilt wie bei Wetter: ältere Varianten erst nach „Diese Version bearbeiten“, Speichern mit Rückfrage.
- **Instructions (English):** Set the list and calendar options, the dates shown on an event, and the “Report an event” note and button. “No button” removes the label, link and introduction. Formatted introductions stay read only until replaced.
- **Berechtigung:** `events.appConfiguration.read` zum Ansehen, zusätzlich `events.appConfiguration.update` zum Speichern. Ohne Schreibrecht heißt die Seite „Events ansehen“. Die Inhaltsrechte des Plugins `events` reichen nicht.

## `mobile-app.modules.vouchers` – Gutscheine

- **Route / Typ / Owner:** `/app-configuration/modules/vouchers`, Detail, Plugin `vouchers`. Die Module `app` und `vouchers` müssen zugewiesen sein.
- **Bedienung (Deutsch):** Jede Kachel der Gutschein-Startseite hat einen eigenen Reiter, auf dem Smartphone wählt man sie über „Gutschein-Kacheln“. Je Kachel lassen sich Kachelbild, Text für Screenreader, Titel der Gutscheinliste, Bild der Gutschein-Startseite, die Kategorie-Auswahl über der Liste, die Höchstzahl angezeigter Gutscheine und die Sortierung festlegen. „Bild ändern“ öffnet die Medienauswahl; ein Bild lässt sich aus der Medienbibliothek oder per Link übernehmen, Hochladen ist hier nicht vorgesehen. Sobald eine Kachel geändert wird, braucht sie einen Text für Screenreader. Hat eine Kachel ein Symbol, wird ihr Bild nicht genutzt. Ist in der App die persönliche Anordnung aktiv, setzt eine Änderung die Anordnung der Kachel zurück; die Seite weist darauf hin. Kategorien und Ziel einer Kachel stehen unter „Weitere Angaben aus der Datei“ und bleiben unverändert. Kacheln, die keine Gutscheinliste öffnen, sind nur sichtbar. Kacheln anlegen, entfernen oder umsortieren übernimmt das SVS-Team im Mainserver.
- **Ältere App-Versionen:** Die Gutschein-Startseite gibt es ab App 4.0.0; Varianten davor zeigen nur einen Hinweis. Sonst gilt wie bei Wetter: ältere Varianten erst nach „Diese Version bearbeiten“, Speichern mit Rückfrage.
- **Instructions (English):** Each tile of the voucher start page has a tab (a select on phones). Set the tile image, screen reader text, list title, start page image, category selection, maximum number of vouchers and sort order. Tiles are added, removed and reordered by the SVS team.
- **Berechtigung:** `vouchers.appConfiguration.read` zum Ansehen, zusätzlich `vouchers.appConfiguration.update` zum Speichern. Ohne Schreibrecht heißt die Seite „Gutscheine ansehen“. Die Inhaltsrechte des Plugins `vouchers` reichen nicht.

## `application-workspace.overview` – Anwendungen

- **Route / Typ / Owner:** `/plugins/application-workspace`, Übersicht, Plugin `application-workspace`.
- **Nutzerziel:** Kommunale Web-Anwendungen von einem gemeinsamen Arbeitsplatz öffnen.
- **Bedienung (Deutsch):** Nach Aktivierung für die Kommune erscheint oben das 3×3-Symbol „Anwendungen“. Die Seite zeigt Kacheln ohne Seitenleiste. SVA Studio steht immer zuerst; „Studio öffnen“ führt zurück. Andere Anwendungen öffnen in einem neuen Tab und können eine eigene Anmeldung oder weitere Rechte verlangen.
- **Instructions (English):** Once enabled for your municipality, use the Applications grid icon in the header. Studio always appears first and opens in the current tab. Other applications open in a new tab and retain their own login and access rules.
- **Berechtigung:** Alle angemeldeten Benutzer einer aktivierten Instanz, auch ohne Fachrolle. Keine öffentliche Anwendungsliste.

## `application-workspace.settings` – Plugin-Einstellungen

- **Route / Typ / Owner:** `/plugins/application-workspace/settings`, Detail, Plugin `application-workspace`.
- **Bedienung (Deutsch):** Unter „Module“ am aktiven Anwendungsmodul „Plugin-Einstellungen“ öffnen. Icon aus der durchsuchbaren Tabler-Auswahl, HTTPS-Zieladresse, Name, Beschreibung und Schaltflächentext pflegen. Die drei deutschen Texte sind Pflicht; weitere Sprachen sind optional und verwenden bei fehlenden Feldern Deutsch. Kacheln lassen sich per Schaltflächen sortieren und nach Bestätigung entfernen. Alle Änderungen gemeinsam speichern. Die Studio-Kachel bleibt unveränderlich.
- **Konflikte:** Bei einer zwischenzeitlichen Änderung bleibt der Entwurf erhalten. Zuerst „Gespeicherten Stand prüfen“, dann bei Bedarf bewusst „Aktuellen Stand übernehmen“. Bei unklarem Speicherergebnis wird kein automatischer Schreibversuch gestartet.
- **Instructions (English):** Open Modules → Plugin settings on the active Applications module. Select a Tabler icon and enter an HTTPS address, name, description and button text. German texts are required; missing translations fall back to German per field. Reorder tiles with the move buttons and confirm removals, then save the configuration. After a conflict or unknown save outcome, check the saved configuration before continuing.
- **Berechtigung:** `application-workspace.settings.read` zum Lesen; zusätzlich `application-workspace.settings.update` zum Ändern. Modulzuweisung bleibt eine separate Root-Admin-Aufgabe.
- **Evidenz:** Plugin-Vertrag, UI-/Handler-Tests und PostgreSQL-Tests im eigenständigen Repository `studio-plugin-application-workspace` (`src/`) sowie `packages/data-repositories/src/application-workspace.postgres.integration.test.ts`. Browser-/Produktabnahme ist gesondert nachzuweisen.
