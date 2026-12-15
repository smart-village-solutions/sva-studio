# Technischer Entwurf: Analytics

Umfang laut Carsten (14.12.2026): eine Karte mit vier Feldern. Jede Regel ist belegt im App-Code (`smart-village-app-app` `4adebd72`, Mindestversion per `git grep` über die Tags), in Philipps Issues #2186 und #2180 oder als Entscheidung von Carsten.

## Felder

| Feld | Pfad | Wirkung in der App | Ohne Angabe | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- |
| Nutzungsstatistik anbieten | `settings.matomo` | Jeder wahre Wert: Einwilligungsdialog nach dem Onboarding und Eintrag in den App-Einstellungen | aus: kein automatischer Dialog nach dem Onboarding und kein Eintrag. Eine separat konfigurierte Intro-Folie kann weiterhin fragen | 1.4.0 | `SettingsScreen.js` Z. 310, `OnboardingManager.tsx` Z. 26, 38; `v1.3.5` kein Treffer, `v1.4.0` `SettingsScreen.js` Z. 111 |
| Matomo-Adresse | `settings.matomo.urlBase` | Server, an den der Tracker meldet | kein Tracker | 3.0.0 | `CustomMatomoProvider.js` Z. 13, 17, 34–36; #2186 Z. 29 [BESTAND]; `v2.6.1` kein Treffer |
| Website-ID | `settings.matomo.siteId` | Website-ID in Matomo, positive ganze Zahl | kein Tracker | 3.0.0 | `CustomMatomoProvider.js` Z. 14, 16; #2186 Z. 28 [BESTAND] (integer) |
| Bezeichnung in den App-Einstellungen | `settings.settingsScreenListItemTitles.matomo` | Titel des Eintrags in den App-Einstellungen | „Matomo Analytics“ | 4.1.2 | `SettingsScreen.js` Z. 316, `texts.js` Z. 1659; #2186 Z. 30 [CODE]; `v4.1.1` kein Treffer |

Vor App 3.0.0 kommen Adresse und Website-ID aus dem Build der App (`v2.6.1` `CustomMatomoProvider.js`, `secrets[namespace]`); der Schalter wirkt dort schon.

`settings.matomo.__siteId` / `.__urlBase` haben keinen Leser in `src/` (#2186 Z. 26–27 [PRÜFEN]). Sie stehen nicht im Feldregister und bleiben erhalten.

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-analytics` (#2186 Z. 13; #2180 Z. 131 „namespaced Actions“). Rechte je Feld nach `add-app-configuration-module-contract`. Seite „Analytics“ unter „Anwendungen → App“ als letzter Eintrag (#2186 Z. 19).
2. **Aktivierung schreibt nichts** (#2186 Z. 17). `settings.matomo` entsteht nur über den Schalter.
3. **Schalter** als Objekt-Schalter nach Vertrag Entscheidung 12 mit Adresse und Website-ID als Unterfeldern (Carsten, 09.12.2026). Damit gelten von dort Lesen, Ein- und Ausschalten, `requiresEnabled`, `switchOffWithValues`, `switchOffUnknownContent` und die Feldgruppe. Ohne Angabe nennt der Hilfetext: „Ohne Angabe gilt: aus. Die App fragt nach dem Onboarding nicht automatisch nach einer Einwilligung und zeigt keinen Eintrag. Eine dafür eingerichtete Intro-Folie kann weiterhin fragen.“
4. **Adresse und Website-ID sind Pflicht, wenn ein Request den Schalter einschaltet oder eines der beiden Felder ändert** und die Variante App 3.0.0 oder später einschließt (Carsten, 09.12.2026; ohne beide baut die App keinen Tracker, `CustomMatomoProvider.js` Z. 17). Sonst `invalid` mit Feldfehler `required`, kein Write. Ein unveränderter Bestand ohne beide sperrt andere Felder nicht (Vertrag Entscheidung 6). Kein „Festlegung entfernen“.
5. **Eingaben:**
   - Adresse: `httpsUrl` wie `add-app-weather-configuration` Entscheidung 21 (Carsten, 09.12.2026).
   - Website-ID: positive ganze Zahl. `0` startet keinen Tracker (`CustomMatomoProvider.js` Z. 13–17).
   - Bezeichnung: Text, optional; „Festlegung entfernen“ löscht den Schlüssel. Ohne Angabe: „Ohne Angabe gilt: Matomo Analytics.“
6. **Bezeichnung ist kein Unterfeld** des Schalters (liegt nicht unter `settings.matomo`, `SettingsScreen.js` Z. 316). `requiresEnabled` gilt für sie nicht; Ausschalten lässt sie stehen. Sie wirkt nur bei eingeschaltetem Schalter (`SettingsScreen.js` Z. 310).
7. **Andere Schlüssel bleiben erhalten**, auch `__siteId`, `__urlBase` und Nachbarn in `settingsScreenListItemTitles` (#2186 Z. 35). Stehen `__siteId` / `__urlBase` im Objekt, ist Ausschalten nach Vertrag Entscheidung 12 gesperrt (`switchOffUnknownContent`).
8. **Wirkung je App-Version** nach dem Vertrag mit den Mindestversionen aus der Tabelle. Endet die Variante bei oder vor 3.0.0, sind Adresse und Website-ID schreibgeschützt und Einschalten schreibt `{}`.
9. **Versionswähler** aus `add-app-version-selection` für `globalSettings`. **Fehlende Datei** nach Vertrag Entscheidung 9.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Analytics“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=520-697

| Frame | Inhalt |
| --- | --- |
| 01 · Nutzungsstatistik | Karte mit Schalter, Adresse, Website-ID, Bezeichnung |
| 02 · Ohne Angabe | `settings.matomo` fehlt: nur der Schalter |
| 03 · Ältere Version | ältere Variante gewählt |
| 04 · Smartphone | Felder untereinander |
| 05 · Feldfehler und Dialog | Fehler an der Adresse, Dialog beim Ausschalten |

## Befund

Ab App 3.0.0 fragt die App die Einwilligung ab und zeigt den Eintrag, sobald `settings.matomo` wahr ist, baut aber ohne `urlBase` und `siteId` keinen Tracker (`SettingsScreen.js` Z. 310, `CustomMatomoProvider.js` Z. 17). Das betrifft Bestand mit nur `__siteId` / `__urlBase`. Nicht in der laufenden App geprüft.
