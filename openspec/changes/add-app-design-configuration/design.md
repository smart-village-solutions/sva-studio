# Technischer Entwurf: Design

Gekürzt nach der Funktionsliste Design (Carsten, 09.12.2026). Jede Regel ist belegt im App-Code (`smart-village-app-app` `4adebd72`, Mindestversion per `git grep` über alle Tags) oder in Philipps Issues #2182 und #2180; sonst ist sie als Entscheidung von Carsten oder als offene Frage markiert.

## Felder

| Feld | Pfad | Wirkung in der App | Ohne Angabe | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- |
| Zeilen für Kacheltitel | `appDesignSystem.serviceTiles.numberOfLines` | Kürzt Kacheltitel auf so viele Zeilen | 3 | 4.1.1 | `config/appDesignSystem/default.ts` Z. 5, `ServiceTile.tsx` Z. 134, 261; #2180 Z. 18 |
| Größe der Bildkacheln | `settings.tileSizeFactor` | Multipliziert die Größe von Kacheln mit Bild, höchstens bis zur vollen Kachelbreite | 1 | 3.3.0 | `ServiceTile.tsx` Z. 339–361; #2182 [BESTAND] |
| Flache Überschriften | `settings.flat` | An: flach. Aus: Schatten (iOS) bzw. Linie (Android) | an | 3.2.6 | `SectionHeader.tsx` Z. 31, 72; [BESTAND] |
| Überschriften in Großbuchstaben | `settings.uppercase` | Abschnittsüberschriften in Großbuchstaben | aus | 4.1.0 | `SectionHeader.tsx` Z. 31; [BESTAND] |
| Bildformat | `imageAspectRatio` | Standard-Bildformat in Listen und Galerien, „Breite:Höhe“; gesetzt beim App-Start | 2:1 | 1.5.1 | `index.js` Z. 215, `imageHelper.js` Z. 66–86, `consts.js` Z. 214; [BESTAND] |
| Punkte unter Bildergalerien | `settings.sliderSettings.showPagination` | Punkte unter Galerien, nicht bei Störern | aus | 5.0.0 | `ImagesCarousel.js` Z. 60, 78 |
| Pfeile in Bildergalerien | `settings.sliderSettings.showNavigationButtons` | Pfeile links und rechts, nicht bei Störern | aus | 5.0.0 | `ImagesCarousel.js` Z. 60, 76 |
| Bilderwechsel | `settings.sliderSettings.autoplayInterval` | Wechselzeit der Galerien in Millisekunden; ein Wert an der Galerie geht vor; `0` wirkt wie ohne Angabe | 4000 | 4.0.2 | `ImagesCarousel.js` Z. 208, `MediaCarousel.tsx` Z. 143; [BESTAND] |
| Pause-Schalter anzeigen | `settings.sliderPauseButton.show` | Pause-Schalter auf Galerien | aus | 3.2.1 | `ImagesCarousel.js` Z. 53–59; [BESTAND] |
| Größe des Pause-Schalters | `settings.sliderPauseButton.size` | Symbolgröße | 25 | 3.2.1 | wie oben |
| Position waagerecht | `settings.sliderPauseButton.horizontalPosition` | `left` oder `right` (wird als Stil-Schlüssel genutzt) | `right` | 3.2.1 | `ImagesCarousel.js` Z. 293 |
| Position senkrecht | `settings.sliderPauseButton.verticalPosition` | `top` oder `bottom` (wird als Stil-Schlüssel genutzt) | `bottom` | 3.2.1 | `ImagesCarousel.js` Z. 294 |
| Icon-Set der App | `settings.iconFamilies` | Icon-Set für die Icons der App; als Liste sucht die App ein Icon der Reihe nach in jedem Set | Tabler, dahinter Ionicons | 5.0.0 | `IconProvider.tsx` Z. 22–51, `Icon.tsx` Z. 216–229, 249; #2182 [BESTAND]; Philipp, 10.12.2026 |

Punkte und Pfeile stehen in #2182 mit [PRÜFEN] („ohne bestätigten Verbraucher“); der Verbraucher ist im App-Code bestätigt.

## Entscheidungen

1. **Eigenes Plugin** (#2182 Z. 14; #2180 Z. 132 „namespaced Actions“). Planungskennung `app-design`, technische ID vor Umsetzung festlegen. Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht. Seite „Design“ unter „Anwendungen → App“ (#2180 Z. 32), Reiter Kacheln, Überschriften, Bilder (Carsten, 09.12.2026) und Icons (Carsten, 10.12.2026).
2. **„Zeilen für Kacheltitel“ zieht um** aus dem Formular „App-Konfiguration“ in dieses Plugin (#2180 Z. 119). Die Variantenverwaltung auf „App-Konfiguration“ bleibt.
3. **Versionswähler** aus `add-app-version-selection` für `globalSettings` (Philipp, Call 03.12.2026, `add-app-weather-configuration` Entscheidung 4).
4. **Ohne Angabe** zeigt jedes Feld den App-Standard aus der Tabelle. Zahl- und Auswahlfelder mit gesetztem Wert haben den Button „Festlegung entfernen“, der den Schlüssel löscht; Schalter nicht (`add-app-weather-configuration` Entscheidung 14, ohne Badge). Beim Laden schreibt das Studio nichts. Ein Badge „Nicht festgelegt“ gibt es nicht; fehlend und gesetzt unterscheidet nur die Programmierung (#2182 Z. 162; Carsten, 09.12.2026).
5. **Eingaben:**
   - Zeilen für Kacheltitel: ganze Zahl 1 bis 5 (Carsten, 09.12.2026, wie Figma).
   - Größe der Bildkacheln: Dezimalzahl größer 0, bis Philipp entscheidet (offene Frage 1). Hinweis „Wirkt nur auf Kacheln mit Bild.“ (`ServiceTile.tsx`; #2180 Z. 8).
   - Bildformat: zwei ganze Zahlen Breite und Höhe ab 1, gespeichert als „Breite:Höhe“ (`imageHelper.js`: sonst nimmt die App 2:1). Hinweis „Wirkt nach dem Neustart der App.“ (`index.js` Z. 215; #2180 Z. 136).
   - Bilderwechsel: ganze Sekunden ab 0, gespeichert in Millisekunden (× 1000), keine Obergrenze. Ein Bestandswert ohne ganze Sekunden (z. B. 2500) wird als „2,5“ angezeigt und bleibt erhalten, bis jemand ihn ändert (Vertrag Entscheidung 6).
   - Pause-Schalter: Schalter, Größe als ganze Zahl ab 1, Position waagerecht „links“ / „rechts“, senkrecht „oben“ / „unten“.
   - Icon-Set der App: Auswahl „Tabler“ (`tabler`) oder „Font Awesome 6“ (`fontawesome6`), gespeichert als Zeichenkette (Philipp, 10.12.2026: „aus mehreren Icon Sets eines generell für die App zu wählen. Zum Start wären das mindestens die Tabler Icons und Font Awesome.“; Font Awesome 6 als neueste Version, die die App kennt, Carsten, 10.12.2026). Ohne Angabe zeigt das Feld „Tabler, ersatzweise Ionicons“. Ein anderer Wert oder eine Liste im Bestand wird als Text angezeigt und bleibt, bis jemand ein Icon-Set wählt. Ein Set ohne Ersatz-Set (Carsten, 10.12.2026: erst klein anfangen, später erweitern): Mit „Tabler“ fällt Ionicons weg, mit „Font Awesome 6“ fehlen Icons ohne Entsprechung dort.
6. **Andere Schlüssel bleiben erhalten**, auch Farben, Schriften und Dark-Mode-Werte unter `appDesignSystem` und `settings` (#2180 Z. 118, #2182 Z. 162).
7. **Wirkung je App-Version** nach dem Vertrag mit den Mindestversionen aus der Tabelle: „Wirkt erst ab App {{Version}}.“ (#2180 Z. 136).
8. **Bestand unter `settings.serviceTiles`** bleibt, wo er ist. Die App liest nur `appDesignSystem.serviceTiles` (#2180 Z. 142: keine automatische Altlastenbereinigung).
9. **Fehlende Datei** nach Vertrag Entscheidung 9: Das Studio legt `globalSettings` nicht an.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Design“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=522-1563

| Frame | Inhalt |
| --- | --- |
| 01 · Kacheln | Zeilen für Kacheltitel, Größe der Bildkacheln |
| 02 · Überschriften | Schalter für flache Überschriften und Großbuchstaben |
| 03 · Bilder | Bildformat als Breite und Höhe, Galerie-Schalter, Bilderwechsel, Pause-Schalter |
| 04 · Ältere Version | ältere Variante gewählt |
| 05 · Smartphone | Auswahlfeld statt Reitern |
| 06 · Feldfehler | Feldfehler bei einer Zahl |
| 07 · Icons | Auswahl des Icon-Sets |

## Befund

Im Bestand steht `serviceTiles` teils unter `settings.serviceTiles`. Die App liest nur `appDesignSystem.serviceTiles`; dort gesetzte Zeilen wirken nicht (`docs/reports/2026-11-15-static-json-strukturkatalog.md` Z. 363).

## Offene Fragen

1. **Philipp:** Größe der Bildkacheln als freie Zahl oder als feste Stufen? Belegt ist nur die Formel der App.
2. **Daniel:** Bekommen Rollen mit `application-workspace.settings.*` beim Umzug von „Zeilen für Kacheltitel“ die Rechte des Design-Plugins?
3. **Daniel:** Technische ID des Plugins (Planungskennung `app-design`).
