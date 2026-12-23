# Technischer Entwurf: Allgemein (Standort und Intro)

Gekürzt nach der Funktionsliste Allgemein (Carsten, 09.12.2026). Jede Regel hat eine Quelle: App-Code, Ticket, Figma, Vertrag oder eine Entscheidung von Carsten.

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Zwischen `v5.0.0` und `4adebd72` ändern sich die Leser von Standort und Intro nicht.

### Standort (`globalSettings`)

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `settings.locationService` | `src/index.js` Z. 199–202, `SettingsScreen.js` Z. 434, `OnboardingManager.tsx` | Hauptschalter: Menüpunkt „Ortungsdienste“, Standortabfrage nach dem Intro, Sortierung. Jeder wahre Wert schaltet ein, auch `{}`. | aus | editierbar |
| dasselbe, nur `false` | `SueMapScreen.tsx` Z. 93–94, `SueReportLocation.tsx` Z. 124–125 | Button „Mein Standort“ im Mängelmelder ist nur bei genau `false` ausgeblendet | Button sichtbar | Befund 3 |
| `settings.locationService.showAlternativeLocationButton` | `LocationSettings.js` Z. 21–22 | Button „Alternativen Standort wählen“ in den Ortungsdiensten | an | editierbar (im Studio schon vorhanden) |
| `settings.locationService.defaultAlternativePosition.lat` / `.lng` | `src/index.js` Z. 204–210, `positionHelper.ts` Z. 59–71, `locationHooks.ts` Z. 136–140 | Ersatzstandort, solange Nutzer die Ortung aus haben; auch Kartenmitte. `0` gilt als fehlend (`positionHelper.ts` Z. 66–67). | kein Ersatzstandort | editierbar (Paar) |
| `settings.locationService.sortByDistance` | `Overviews.js` Z. 306–309 | Orte-Listen nach Entfernung sortieren | an | erhalten (Carsten, 09.12.2026) |
| `settings.locationService.tours.initialMapMinZoom` | kein Aufruf in `src/` | – | – | erhalten |

### Intro

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `globalSettings.settings.onboarding` | `OnboardingManager.tsx` Z. 106–111 | Intro an/aus | aus: kein Intro, Datenschutz gilt als akzeptiert | editierbar |
| `appIntroSlides[*].title`, `.text`, `.image` | `AppIntroScreen.tsx`, `appIntroValidator.ts` | Titel, Text, Bild der Folie | fehlt eins, wird die Folie verworfen | editierbar (Pflicht) |
| `appIntroSlides[*].onLeaveSlide` | `initializationHelper.ts` Z. 9–14, `AppIntroScreen.tsx` | Aktion beim Weiterblättern: `locationService`, `pushNotifications`, `matomoTracking`, `termsAndConditions`. Auf der letzten Folie führt die App die Aktion nicht aus, außer `termsAndConditions`. | keine Aktion; unbekannter Wert: Folie wird verworfen | editierbar (Auswahl) |
| `appIntroSlides[*].contentName` | `AppIntroScreen.tsx` Z. 165–173 | Datei hinter dem Datenschutz-Link | – | editierbar (nur bei `termsAndConditions`) |
| Sondervarianten (`video`, `button`, `layout`, `darkModeFill`, `claim`, `privacyContentName`, `termsContentName` u. a.) | kein Verbraucher in `src/` | – | – | erhalten |

Ohne Folien, bei Ladefehler oder wenn alle Folien ungültig sind, überspringt die App das Intro (`AppIntroScreen.tsx` Z. 318–321).

## Feldregister Allgemein

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Alle Felder gehören dem Allgemein-Plugin (Entscheidung 1). Mindest-App-Version per `git grep <schlüssel> <tag> -- src`, erster Tag mit Treffer.

| Feld | Dokument | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- | --- |
| `locationService` | `globalSettings` | `settings.locationService` | Objekt-Schalter (Vertrag Entscheidung 12) | 2.1.3 |
| `alternativeLocation` | `globalSettings` | `settings.locationService.showAlternativeLocationButton` | Schalter (bestehend) | 4.1.0 |
| `locationDefaultPosition` | `globalSettings` | `settings.locationService.defaultAlternativePosition` | Koordinatenpaar (`lat`, `lng`) | 2.3.0 |
| `onboarding` | `globalSettings` | `settings.onboarding` | Schalter | 2.3.0 |
| `introSlides` | `appIntroSlides` | `$` (Liste) | Liste | 2.3.0 |
| `introSlides[].onLeaveSlide` | `appIntroSlides` | `[*].onLeaveSlide` | Auswahl | 2.3.0; Wert `termsAndConditions` ab 4.1.0 |
| `introSlides[].contentName` | `appIntroSlides` | `[*].contentName` | Auswahl (HTML-Seite) | 4.1.2 |

`sortByDistance`, `tours`, Sondervarianten und unbekannte Schlüssel stehen nicht im Register und bleiben erhalten.

## Befunde

1. **Das bestehende Feld „Alternative Standortwahl“ schaltet Standortfunktionen ungewollt ein.** Der Abgleich schreibt mit `jsonc-parser` `modify` (`app-configuration-reconciliation.ts` Z. 93), und `modify` legt fehlende Elternobjekte an. Auf einer Datei ohne `settings.locationService` entsteht so `locationService: { showAlternativeLocationButton: … }`, und die App schaltet die Standortfunktionen für alle Nutzer ein.
2. **„Nicht festgelegt“ im alten Formular schaltet nicht zurück.** Das alte Formular sendet `null` (`-form.tsx` Z. 34); der Abgleich löscht nur den Blattwert, `locationService: {}` bleibt stehen und ist in der App „an“.
3. **`false` und fehlend sind nicht gleich.** Der Mängelmelder blendet „Mein Standort“ nur bei genau `false` aus.
4. **Nebenbefund App (nicht in diesem Change):** `LocationSettings.js` Z. 41 liest `coords.lat`, die App speichert den Wert aber als `coords.latitude`. Der Pin auf der Einstellungskarte wird deshalb nie mit dem Ersatzstandort vorbelegt. Nur aus dem Code gelesen; an das App-Team melden.

## Entscheidungen

1. **Eigenes Plugin** (#2181 Z. 13: „Eigenes Plugin gemäß Bedienzuschnitt.“; #2180 Z. 131: „Plugin-Aktivierung, namespaced Actions … serverseitig prüfen.“; Carsten, 09.12.2026). Planungskennung `app-general`, technische ID vor Umsetzung festlegen. Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht. Eigene Seite „Allgemein“ unter „App“ (#2180 Z. 31).
2. **Seitenkopf mit Versionswähler** aus `add-app-version-selection` für die Varianten von `globalSettings` (Philipp, 03.12.2026). Welche Variante von `appIntroSlides` dazugehört, bestimmt der Server nach Vertrag Entscheidung 11.
3. **Hauptschalter „Standortfunktionen der App“** als Objekt-Schalter nach Vertrag Entscheidung 12. Ausschalten schreibt `false` (Befund 3). Ist der Schalter aus, sind die Unterfelder ausgeblendet. Gehen beim Ausschalten bekannte Unterwerte verloren, fragt der Dialog „Standortfunktionen ausschalten?“ (Figma Frame 05) und nennt sie (Vertrag Entscheidung 12). Der Hilfetext unterscheidet die gespeicherten Zustände: Bei explizitem `false` blendet auch der Mängelmelder „Mein Standort“ aus. Bei fehlendem Schlüssel oder `null` sind die allgemeinen Standortfunktionen aus, und „Mein Standort“ bleibt im Mängelmelder sichtbar (`SueReportLocation.tsx` Z. 125; #2180: Clientwirkung ausweisen). Beim Laden bleibt der gespeicherte Wert unverändert. Stehen im Objekt Angaben, die nicht im Feldregister stehen (z. B. `sortByDistance`), ist der Schalter gesperrt (Vertrag Entscheidung 12; #2181: „Keine unbekannten Nachbarn … verlieren“; Carsten, 09.12.2026).
4. **Fehlerbehebung: `locationService` nie nebenbei anlegen** (Befund 1). Pfade unter `settings.locationService` schreibt der Abgleich nur, wenn `locationService` danach ein Objekt ist. Sonst endet der Save mit `invalid`, Feldfehler `requiresEnabled` (Vertrag Entscheidung 12), ohne Write. Das gilt für alle Aufrufer.
5. **Ersatzstandort** als zwei Zahlenfelder (Figma): Breitengrad −90 bis 90, Längengrad −180 bis 180 (Feldfehler in Figma Frame 05), jeweils ungleich 0 (`positionHelper.ts` Z. 66). Nur beide oder keins. Entfernen löscht den ganzen Schlüssel `defaultAlternativePosition`: ein leeres Objekt hielte die App für gesetzt (`src/index.js` Z. 206 `if (defaultAlternativePosition)`).
6. **Intro-Schalter** „Intro beim ersten Start zeigen“ (`settings.onboarding`), ohne Angabe aus.
7. **Folien** als Liste nach Vertrag Entscheidung 8 (Folien haben keine Kennung; `origin` ist nur der Index), Bedienung nach Figma Frame 02 („Nach oben“, „Nach unten“, „Folie entfernen“):
   - Titel, Text und Bild sind Pflicht (`appIntroValidator.ts`). Geprüft werden nur geänderte Folien (Vergleich mit dem Eintrag ihres `origin`); eine unveränderte ungültige Bestandsfolie sperrt das Speichern nicht. Bild-Adressen nur `https`, ohne Benutzername und Passwort (Carsten, 09.12.2026, Funktionsliste Allgemein; die App selbst prüft das nicht).
   - „Beim Weiterblättern“: „Nichts weiter“, „Standort abfragen“, „Mitteilungen erlauben lassen“, „Nutzungsstatistik abfragen“, „Datenschutz zustimmen lassen“.
   - Die Datenschutz-Datei (`contentName`) erscheint nur bei „Datenschutz zustimmen lassen“ (Auswahl, Entscheidung 12).
   - Steht auf der letzten Folie eine andere Aktion als Datenschutz, zeigt die Folie den Hinweis „Auf der letzten Folie führt die App keine Aktion aus.“ (`AppIntroScreen.tsx`).
   - Ungültige Folien im Bestand (Pflichtfeld fehlt oder unbekannte Aktion) zeigt das Studio mit Badge „Wird in der App nicht angezeigt“ und Grund. Der Bestandswert bleibt erhalten, bis jemand ihn ändert.
   - Sondervarianten und unbekannte Schlüssel bleiben beim Speichern und Umsortieren erhalten (Ticket: „keine unbekannten Nachbarn verlieren“).
8. **Ein Speichern für beide Dateien** (Figma). Mehrere Dateien in einem Speichern nach Vertrag Entscheidung 11. Die Schreibreihenfolge legt die Umsetzung fest.
9. **Wirkung je App-Version** nach Vertrag Entscheidung 7 mit den Mindest-Versionen aus dem Feldregister: „Wirkt erst ab App {{Version}}.“ Für `termsAndConditions` (ab 4.1.0) und `contentName` (ab 4.1.2) zählt der Bereich der Intro-Variante.
10. **Fehlende Datei** nach Vertrag Entscheidung 9: Das Studio legt `appIntroSlides` nicht an (Carsten, 08.12.2026).
11. **„Alternative Standortwahl“ zieht um.** Das Feld verschwindet aus dem Formular „App-Konfiguration“ und gehört dem Allgemein-Plugin (#2180 Z. 118: „Keine doppelte Persistenz desselben Felds in zwei Plugins“). Die Variantenverwaltung auf „App-Konfiguration“ bleibt (`add-app-version-selection`).
12. **Datenschutz-Datei als Auswahl** aus den HTML-Seiten, die das Studio schon aus dem Mainserver liest (`packages/sva-mainserver/src/server/service-internals/service-static-pages.ts` Z. 59, `publicHtmlFiles { name }`). Diese Seiten sind sonst über die Rechte des Inhaltstyps `static-pages` geschützt (`studio-content-types.ts`). Für Allgemein liefert der Server nur die Namensliste, und nur mit dem Leserecht des Allgemein-Plugins (Review, 09.12.2026). Die App lädt die Datei über diesen Namen (`AppIntroScreen.tsx` Z. 171). Ein Bestandswert ohne passende Seite wird angezeigt und bleibt erhalten.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Allgemein“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=523-1563

| Frame | Inhalt |
| --- | --- |
| 01 · Standort | Reiter „Standort“ mit Hauptschalter, Unterfeldern und Ersatzstandort |
| 02 · Intro | Reiter „Intro“ mit Schalter und Folienliste |
| 03 · Ältere Version | ältere Variante gewählt, Felder schreibgeschützt |
| 04 · Smartphone | Auswahlfeld statt Reitern |
| 05 · Feldfehler und Dialog | Feldfehler beim Breitengrad, Dialog „Standortfunktionen ausschalten?“ |
| 06 · Standortfunktionen aus | Hauptschalter aus |
| 07 · Ausschalten gesperrt | Hauptschalter gesperrt, weil das Objekt unbekannte Angaben enthält |

## Umsetzungsentscheidungen

1. **Rollenklärung vor dem Umzug von „Alternative Standortwahl“ (21.12.2026, vorgeschlagen durch @dev11heidi, bestätigt durch Carsten):** Der Umzug erfolgt im Code; die Bestätigung und Zuweisung der Rechte je Mandant ist ein Schritt vor dem Rollout (Vertrag, Umsetzungsentscheidung 17). Die Admins jedes Mandanten prüfen die Rollen in der Rollenverwaltung; das Deployment wartet, bis jeder Mandant bestätigt hat.
2. **Plugin-ID und Actions (21.12.2026, technisch, entschieden durch @dev11heidi):** technische ID `app-general` (Planungskennung), Actions `app-general.appConfiguration.read` und `app-general.appConfiguration.update`, wie beim Wetter-Plugin (`add-app-weather-configuration`, Umsetzungsentscheidung 1). Die Namen werden in `iam.permissions` gespeichert; eine spätere Umbenennung erfordert eine Datenmigration.
3. **Nebenbefund `coords.lat` gemeldet (21.12.2026):** Befund 4 steht zusammen mit den Nebenbefunden aus `add-app-navigation-configuration` im App-Repository als [smart-village-app-app#1677](https://github.com/smart-village-solutions/smart-village-app-app/issues/1677); auf `master` `f3f16726` weiterhin vorhanden.
4. **Objekt-Schalter als Feldart (21.12.2026, technisch):** `locationService` ist die Feldart `objectSwitch` (`app-configuration-kinds.ts`, `server/app-configuration-object-switch.ts`). Unterfelder nennen den Schalter in `switchPath` und bilden mit ihm die Feldgruppe `app-general.locationService`. Die Projektion des Schalters enthält `unknownContent` (Schlüssel außerhalb des Registers) und einen Fingerabdruck des gespeicherten Objekts; eine fremde Änderung im Objekt ist ein Konflikt der Gruppe. Unterfelder sind `missing`, solange der Schalter `true`, `false`, `null` oder nichts enthält. Die Fehlerbehebung aus Entscheidung 4 sitzt im gemeinsamen Abgleich und gilt damit für alle Aufrufer.
5. **Ersatzstandort als Feldart `coordinates` (21.12.2026, technisch):** `{ lat, lng }` wird als Ganzes geschrieben oder entfernt. Enthält das gespeicherte Objekt weitere Schlüssel oder keine Zahlen, ist das Feld `unsupported` (schreibgeschützt), damit beim Schreiben nichts verloren geht. Die Seite nimmt Dezimalkomma an.
6. **Folien auf gemeinsamer Listenlogik (21.12.2026, technisch):** Die Listenlogik der Nachrichtenbereiche ist als `defineEntryList` (`app-configuration-entry-list.ts`) und `entryListStrategy` (`server/app-configuration-entry-list-strategy.ts`) verallgemeinert; Nachrichtenbereiche und Folien (Feldart `introSlides`) nutzen sie. Die Folienliste darf leer sein (die App überspringt dann das Intro); als Schutz gegen ausufernde Listen gilt höchstens 50 Folien, solange die Liste wächst. Folien, deren bekannte Schlüssel keine Texte sind, machen die Liste schreibgeschützt (wie bei den Nachrichtenbereichen).
7. **Keine Folie hinzufügen (21.12.2026, Figma Frame 02):** Figma zeigt nur „Nach oben“, „Nach unten“ und „Folie entfernen“; die Seite bietet kein Hinzufügen. Der Server nimmt neue Einträge nach der Listenregel des Vertrags an und prüft sie wie geänderte Folien.
8. **Datenschutz-Datei folgt der Aktion (21.12.2026, technisch):** Wählt die Seite eine andere Aktion als „Datenschutz zustimmen lassen“, entfernt sie `contentName`. Der Server lehnt ein geändertes `contentName` ohne diese Aktion mit `invalid` ab. Eine gespeicherte Datei ohne passende HTML-Seite bleibt als Auswahl stehen.
9. **Hinweis „Wird in der App nicht angezeigt“ nach dem App-Validator (21.12.2026, App-Code `appIntroValidator.ts`):** Grund ist, dass Titel, Text oder Bild kein Text sind oder die Aktion unbekannt ist. Leere Texte zeigt die App; das Studio verlangt sie in geänderten Folien trotzdem (Entscheidung 7, Pflicht).
10. **Folgedokument nur mit dem Leitdokument speichern (21.12.2026, technisch, Vertrag Umsetzungsentscheidung 19):** `appIntroSlides` lässt sich nur über den Seitenspeichervorgang speichern; der einzelne Save lehnt es mit `foreignDocument` ab. Sonst könnte ein Aufruf die Bindung an die Leitvariante umgehen.
11. **Namen der HTML-Seiten (21.12.2026, technisch):** `readAppConfigurationHtmlPages` liefert die Namen einmalig und sortiert, nur mit dem Leserecht auf `introSlides`, ohne IDs und Inhalte.
12. **Seitenleiste und Versionswahl (21.12.2026, technisch):** „Allgemein“ steht unter „App“ nach „App-Konfiguration“ und vor „Module“ (#2180 Menüfolge; „App-Konfiguration“ steht nicht in Figma und behält ihren Platz), Symbol `IconAdjustmentsHorizontal`. Die gewählte Variante von `globalSettings` gilt gemeinsam für Allgemein und die Modulseiten.
13. **Bildauswahl gemeinsam mit Gutschein (21.12.2026, technisch):** Die Bildzeile mit Medienauswahl liegt in `-module-image.tsx` und wird von Gutschein und Allgemein genutzt; ihre Texte stehen unter `interfaces.appConfiguration.common.image.*`.
14. **Abgleich mit Figma (22.12.2026, Figma-Exporte aller sieben Frames und des Dialogs):** Übernommen sind die Hilfetexte des Hauptschalters (an: Frame 01, aus mit `false`: Frame 06), „Wer die Ortung nicht freigibt, kann einen Ort auf der Karte wählen.“, die Felder „Ersatzstandort, Breitengrad“ und „Ersatzstandort, Längengrad“ untereinander mit eigenem Hilfetext (ohne eigenen „Festlegung entfernen“; Leeren beider Felder entfernt den Ersatzstandort), der Feldfehler „Der Breitengrad liegt zwischen -90 und 90.“, der Text der Speicherleiste „Ungespeicherte Änderungen · Bitte den Ersatzstandort korrigieren, dann speichern.“ (neue optionale Angabe `invalidStatus` an `ModuleFormFrame`), der Dialogtext mit „Beim Speichern entfallen auch: …“, der Sperrhinweis an Stelle des Hilfetexts (Frame 07) und „Allgemein-Bereiche“ als Auswahl auf dem Smartphone (Frame 04). Eigene Formulierungen ohne Frame: Hilfetext bei fehlendem Schlüssel oder `null` („… bleibt „Mein Standort“ sichtbar“, Entscheidung 3), die übrigen Feldfehler, die Hinweise je Folie und „Festlegung entfernen“ beim Bild (Entscheidung 15). Brotkrumen und der Eintrag „App-Konfiguration“ in der Seitenleiste bleiben wie auf den übrigen App-Seiten.
15. **Bild einer Folie entfernen (22.12.2026, Code-Review; Spec-Szenario „Folie ohne Bild“):** Figma zeigt nur „Bild ändern“. Damit das Szenario „der Redakteur leert das Bild“ erreichbar ist, hat das Bild einer Folie zusätzlich „Festlegung entfernen“; danach zeigt das Feld den Pflichtfehler, und Speichern ist gesperrt.
16. **Grenzen geänderter Folien auf dem Server (22.12.2026, technisch, Code-Review; CLAUDE.md Regel 7):** Titel höchstens 200, Text höchstens 2000 Zeichen (Schutzgrenzen ohne Vorgabe aus der Spec; als offene Frage im PR genannt). Eine geänderte Datenschutz-Datei muss der Namensregel der Mainserver-HTML-Seiten folgen (höchstens 255 Zeichen, `^[a-z0-9]+(?:[-_][a-z0-9]+)*$`). Ob es die Seite gibt, prüft nur die Seite über die Namensliste; der Abgleich hat keinen eigenen Mainserver-Zugriff. Bestandswerte prüft der Server nicht.
17. **Nicht bearbeitbare Unterfelder sperren das Ausschalten (22.12.2026, technisch, Code-Review):** Ist ein Unterfeld der Standortfunktionen `unsupported` (z. B. ein Ersatzstandort mit weiteren Schlüsseln), gilt es wie eine unbekannte Angabe: Der Schalter ist gesperrt, der Server antwortet `switchOffUnknownContent`. Sonst ginge der Wert beim Ausschalten verloren, ohne dass der Dialog ihn nennt (Entscheidung 5, Vertrag Entscheidung 12).
18. **Wiederaufnahme ohne Neuladen der Seite (22.12.2026, technisch, Code-Review):** Nach einem unklaren Ausgang zeigt die Seite das Ergebnis je Dokument und behält die Eingaben. Der Server liest bei jedem Speichern alle Dokumente frisch; hat sich eine Revision geändert, führt das erneute Speichern zur Prüfung mit dem aktuellen Stand, und nur verbleibende Änderungen werden abgeglichen (Vertrag Entscheidung 11, „Wiederaufnahme“).
19. **Hinweis und Bedienung der Folien (22.12.2026, Code-Review, WCAG 2.4.6):** „Wird in der App nicht angezeigt“ steht schon im Kopf der geschlossenen Folie. „Nach oben“, „Nach unten“ und „Folie entfernen“ nennen für Screenreader die Folie („Nach oben: 2 · Standort verwenden“).
20. **Hilfetext zeigt den Zustand nach dem Speichern (22.12.2026, Browserprüfung):** Wird der Hauptschalter ausgeschaltet, nennt der Hilfetext schon vor dem Speichern, dass im Mängelmelder „Mein Standort“ fehlt; Speichern schreibt `false` (Entscheidung 3). Der Text „… bleibt „Mein Standort“ sichtbar“ gilt nur für einen fehlenden Schlüssel oder `null`, der aus bleibt.
21. **Konfliktzeile der Standortgruppe (22.12.2026, Browserprüfung):** Löst eine fremde Änderung an einem anderen Feld der Gruppe den Konflikt aus, nennt die Zeile dieses Feld mit seinem Wert im Mainserver. Hat sich nur eine Angabe geändert, die das Studio nicht anzeigt (z. B. `sortByDistance`), steht dort „Im Mainserver wurden weitere Standort-Angaben geändert, die das Studio nicht anzeigt.“
22. **Texte der Medienauswahl im Plugin (22.12.2026, Browserprüfung):** Die Medienauswahl liest ihre Texte über die Plugin-Übersetzung. Wie jedes Plugin mit Medienauswahl bringt `app-general` sie selbst mit (Wortlaut wie bei Gutschein); ohne sie zeigte die Auswahl Schlüssel statt Texte.
23. **Fokus beim Umsortieren und Entfernen (22.12.2026, Browserprüfung, WCAG 2.4.3):** Nach „Nach oben“ oder „Nach unten“ bleibt der Fokus auf dem Knopf der verschobenen Folie (am Rand auf dem anderen), nach „Folie entfernen“ geht er auf die Folie, die nachrückt, sonst auf die davor.
24. **Meldung bei Teilerfolg (22.12.2026, Browserprüfung):** Wurde ein Teil gespeichert, heißt die Meldung „Nicht vollständig gespeichert“ statt „Nicht gespeichert“. Bei unklarem Ausgang steht dort „Erneutes Speichern gleicht mit dem aktuellen Stand ab.“ statt der Aufforderung, die Seite neu zu laden; das entspricht Entscheidung 18 und erhält die Eingaben.
25. **Konflikte in beiden Dateien (23.12.2026, technisch, Code-Review #2602, Codex; Vertrag Umsetzungsentscheidung 22):** Wurden `globalSettings` und `appIntroSlides` im Mainserver geändert, zeigt die Konfliktkarte beide Zeilen zugleich; jede Zeile zeigt den aktuellen Stand ihrer eigenen Datei. „Abgleich bestätigen“ bleibt gesperrt, bis jede Zeile entschieden ist, und das Speichern schickt jeder Datei ihre eigene Revision und Entscheidung. Kommt beim nächsten Speichern ein neuer Konflikt nur einer Datei hinzu, bleibt die Entscheidung zur anderen stehen und sichtbar. Sind alle Änderungen einer Datei zurückgenommen, entfällt nur deren Prüfung; die Datei zeigt dann den Stand im Mainserver (wie Wetter, Entscheidung 35).
26. **Fokus nach dem Entfernen eines Folienbilds (23.12.2026, Code-Review #2602, Codex; WCAG 2.4.3):** Nach „Festlegung entfernen“ am Bild einer Folie geht der Fokus auf „Bild auswählen“ derselben Zeile, wie bei den Gutschein-Kacheln. So kann man ohne Maus sofort das neue Bild wählen, das vor dem Speichern nötig ist (Entscheidung 15).
