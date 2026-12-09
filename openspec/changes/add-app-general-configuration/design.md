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

1. **Eigenes Plugin** (#2181: „Eigenes Plugin gemäß Bedienzuschnitt.“; #2180 Z. 132: „Plugin-Aktivierung, namespaced Actions … serverseitig prüfen.“; Carsten, 09.12.2026). Planungskennung `app-general`, technische ID vor Umsetzung festlegen. Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht. Eigene Seite „Allgemein“ unter „App“ (#2180 Z. 32).
2. **Seitenkopf mit Versionswähler** aus `add-app-version-selection` für die Varianten von `globalSettings` (Philipp, 03.12.2026). Welche Variante von `appIntroSlides` dazugehört, bestimmt der Server nach Vertrag Entscheidung 11.
3. **Hauptschalter „Standortfunktionen der App“** als Objekt-Schalter nach Vertrag Entscheidung 12. Ausschalten schreibt `false` (Befund 3). Ist der Schalter aus, sind die Unterfelder ausgeblendet. Gehen beim Ausschalten bekannte Unterwerte verloren, fragt der Dialog „Standortfunktionen ausschalten?“ (Figma Frame 05) und nennt sie (Vertrag Entscheidung 12). Der Hilfetext am Schalter nennt die Wirkung von „aus“: kein Menüpunkt „Ortungsdienste“, keine Standortabfrage, und im Mängelmelder kein „Mein Standort“ (`SueReportLocation.tsx` Z. 125; #2180: Clientwirkung ausweisen). Stehen im Objekt Angaben, die nicht im Feldregister stehen (z. B. `sortByDistance`), ist der Schalter gesperrt (Vertrag Entscheidung 12; #2181: „Keine unbekannten Nachbarn … verlieren“; Carsten, 09.12.2026).
4. **Fehlerbehebung: `locationService` nie nebenbei anlegen** (Befund 1). Pfade unter `settings.locationService` schreibt der Abgleich nur, wenn `locationService` danach ein Objekt ist. Sonst endet der Save mit `invalid`, Feldfehler `requiresEnabled` (Vertrag Entscheidung 12), ohne Write. Das gilt für alle Aufrufer.
5. **Ersatzstandort** als zwei Zahlenfelder (Figma): Breitengrad −90 bis 90, Längengrad −180 bis 180 (Feldfehler in Figma Frame 05), jeweils ungleich 0 (`positionHelper.ts` Z. 66). Nur beide oder keins. Entfernen löscht den ganzen Schlüssel `defaultAlternativePosition`: ein leeres Objekt hielte die App für gesetzt (`src/index.js` Z. 206 `if (defaultAlternativePosition)`).
6. **Intro-Schalter** „Intro beim ersten Start zeigen“ (`settings.onboarding`), ohne Angabe aus.
7. **Folien** als Liste nach Vertrag Entscheidung 8 (Folien haben keine Kennung; `origin` ist nur der Index), Bedienung nach Figma Frame 02 („Nach oben“, „Nach unten“, „Folie entfernen“, „Folie hinzufügen“):
   - Titel, Text und Bild sind Pflicht (`appIntroValidator.ts`). Geprüft werden nur neue und geänderte Folien (Vergleich mit dem Eintrag ihres `origin`); eine unveränderte ungültige Bestandsfolie sperrt das Speichern nicht. Bild-Adressen nur `https`, ohne Benutzername und Passwort (Carsten, 09.12.2026, Funktionsliste Allgemein; die App selbst prüft das nicht).
   - „Beim Weiterblättern“: „Nichts weiter“, „Standort abfragen“, „Mitteilungen erlauben lassen“, „Nutzungsstatistik abfragen“, „Datenschutz zustimmen lassen“.
   - Die Datenschutz-Datei (`contentName`) erscheint nur bei „Datenschutz zustimmen lassen“ (Auswahl, Entscheidung 12).
   - Steht auf der letzten Folie eine andere Aktion als Datenschutz, zeigt die Folie den Hinweis „Auf der letzten Folie führt die App keine Aktion aus.“ (`AppIntroScreen.tsx`).
   - Ungültige Folien im Bestand (Pflichtfeld fehlt oder unbekannte Aktion) zeigt das Studio mit Badge „Wird in der App nicht angezeigt“ und Grund. Der Bestandswert bleibt erhalten, bis jemand ihn ändert.
   - Sondervarianten und unbekannte Schlüssel bleiben beim Speichern und Umsortieren erhalten (Ticket: „keine unbekannten Nachbarn verlieren“).
8. **Ein Speichern für beide Dateien** (Figma). Mehrere Dateien in einem Speichern nach Vertrag Entscheidung 11. Die Schreibreihenfolge legt die Umsetzung fest.
9. **Wirkung je App-Version** nach Vertrag Entscheidung 7 mit den Mindest-Versionen aus dem Feldregister: „Wirkt erst ab App {{Version}}.“ Für `termsAndConditions` (ab 4.1.0) und `contentName` (ab 4.1.2) zählt der Bereich der Intro-Variante.
10. **Fehlende Datei** nach Vertrag Entscheidung 9: Das Studio legt `appIntroSlides` nicht an (Carsten, 08.12.2026).
11. **„Alternative Standortwahl“ zieht um.** Das Feld verschwindet aus dem Formular „App-Konfiguration“ und gehört dem Allgemein-Plugin (#2180 Z. 119: „Keine doppelte Persistenz desselben Felds in zwei Plugins“). Die Variantenverwaltung auf „App-Konfiguration“ bleibt (`add-app-version-selection`).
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

**Abweichung:** Figma zeigt noch „Nach Entfernung sortieren“. Das Feld entfällt (Carsten, 09.12.2026); Figma anpassen.

## Offene Fragen

1. **Daniel:** Bekommen Rollen mit `application-workspace.settings.*` beim Umzug von „Alternative Standortwahl“ die Rechte des Allgemein-Plugins? Weder App noch Issues regeln das.
2. **Daniel:** Technische ID des Plugins (Planungskennung `app-general`).
