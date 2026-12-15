# Technischer Entwurf: Profile

Umfang laut Carsten (14.12.2026). Jede Regel hat eine Quelle: App-Code, Ticket, Vertrag oder eine Entscheidung von Carsten.

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Zwischen `v5.0.0` und `4adebd72` ändern sich die Leser dieser Felder nicht.

### Datei `profile`

`ScreenName.Profile` lädt ohne eigene Navigationsparameter die Datei `profile` (`defaultStackConfig.tsx` Z. 463–475) und zeigt sie in `ProfileHomeScreen.tsx` für nicht angemeldete Personen.

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `picture.uri` | `ProfileHomeScreen.tsx` Z. 123–129 | Kopfbild; das ganze Objekt `picture` ist die Bildquelle | kein Bild | editierbar |
| `headline` | Z. 133–137 | Dachzeile | entfällt (`!!headline`) | editierbar |
| `title` | Z. 143–147; `MultiButtonWithSubQuery.tsx` Z. 114 | Überschrift; Ersatztext der Buttons „<Titel> öffnen“ | entfällt | editierbar |
| `description` | Z. 153 | Fließtext | entfällt | editierbar |
| `subQuery.buttons[*].buttonTitle` | `MultiButtonWithSubQuery.tsx` Z. 114 | Buttontext | „<Titel> öffnen“ | editierbar |
| `subQuery.buttons[*].invert` | `MultiButtonWithSubQuery.tsx` Z. 113 | `!!invert`: Button mit Rahmen statt gefüllt | gefüllt | editierbar |
| übrige Schlüssel der Buttons (`routeName`, `webUrl`, `pdfUrl`, `isExternal`, `paramsForButton`, `icon`, `iconPosition`) | `MultiButtonWithSubQuery.tsx` Z. 40–67, 106–112 | Ziel und Symbol | – | erhalten |
| `webUrl` | Z. 109, 167 | wird an Anmeldung und Registrierung weitergereicht, aber in keinem Tag angezeigt (Befund 2) | – | erhalten |
| `picture.aspectRatio`, `rootRouteName`, `subQuery` außerhalb von `buttons` | Z. 126; `MultiButtonWithSubQuery.tsx` Z. 98–103 | – | – | erhalten |

### `globalSettings`

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `settings.pushNotifications` | `OnboardingManager.tsx` Z. 24, 41–43; `SettingsScreen.js` Z. 285 | Push-Anmeldung und Zeile in den App-Einstellungen; wirkt nach Neustart der App (`hooks/PushNotification.ts` Z. 22–24) | keine Push-Anmeldung; Zeile ab App 5.0.0 nicht sichtbar, bis 4.3.0 sichtbar (`v4.3.0` `SettingsScreen.js` Z. 213: `!== false`) | editierbar |
| `settings.settingsScreenListItemTitles.pushNotifications` | `SettingsScreen.js` Z. 297 | Bezeichnung dieser Zeile | „Push-Benachrichtigungen“ (`texts.js` Z. 1690) | editierbar |
| `settings.conversations` | `DetailScreen.js` Z. 105, 208 | Schwarzes Brett: an = Postfach, aus = Kontaktformular | aus | editierbar |
| `settings.profile.*` | `useLoginProfile.ts` Z. 49 | OIDC-Anmeldung, enthält `clientSecret` | – | erhalten, nicht projiziert |

`null` gilt bei allen Feldern wie fehlend (`!!wert`, `if (…)`, `!conversations`).

## Feldregister Profile

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Die Push-Felder (`pushNotifications`, `pushNotificationsLabel`) gehören dem vorhandenen Plugin `notifications` (`packages/plugin-notifications`; #2185 Z. 17, Carsten, 14.12.2026), alle anderen dem Profil-Plugin. Mindest-App-Version per `git grep <schlüssel> <tag> -- src`, erster Tag mit Treffer.

| Feld | Dokument | Pfad | Feldart | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- |
| `profileImage` | `profile` | `picture.uri` | Bild-URL | 4.1.0 | `v4.0.3`: kein `name: 'profile'`; `v4.1.0`: `defaultStackConfig.tsx` Z. 417 |
| `profileHeadline` | `profile` | `headline` | Text | 4.1.0 | wie oben |
| `profileTitle` | `profile` | `title` | Text | 4.1.0 | wie oben |
| `profileDescription` | `profile` | `description` | Text, mehrzeilig | 4.1.0 | wie oben |
| `profileButtons` | `profile` | `subQuery.buttons` | Liste mit fester Struktur | 4.1.0 | `v4.1.0`: `MultiButtonWithSubQuery.tsx` Z. 101 |
| `profileButtons[].title` | `profile` | `[].buttonTitle` | Text | 4.1.0 | wie oben |
| `profileButtons[].highlighted` | `profile` | `[].invert` | Schalter, umgekehrt | 4.1.0 | `v4.1.0`: Z. 109 |
| `pushNotifications` | `globalSettings` | `settings.pushNotifications` | Schalter | 1.6.0 | `v1.5.7`: kein Leser; `v1.6.0`: `HomeScreen.js` Z. 84 |
| `pushNotificationsLabel` | `globalSettings` | `settings.settingsScreenListItemTitles.pushNotifications` | Text | 4.1.2 | `v4.1.1`: kein Treffer; `v4.1.2`: `SettingsScreen.js` Z. 197 |
| `conversations` | `globalSettings` | `settings.conversations` | Schalter | 4.1.0 | `v4.0.3`: kein Leser in `DetailScreen.js`; `v4.1.0`: Z. 89 |

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-profiles` (#2185 Z. 13; #2180 Z. 131: „namespaced Actions“). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht; Rechte je Feld nach Vertrag Entscheidung 2. Die Push-Felder liegen beim Plugin `notifications`, das dafür ein eigenes Lese- und Schreibrecht bekommt (#2185 Z. 17, Carsten, 14.12.2026). Eigene Seite „Profile“ unter „App“ (#2185 Z. 11, Menüfolge Z. 19).
2. **Zwei Dateien** nach Vertrag Entscheidung 11: Leitdokument `globalSettings`, Folgedokument `profile` (Name exakt `profile`, Wurzel Objekt). Reihenfolge beim Schreiben: `profile`, dann `globalSettings` (Carsten, 09.12.2026). Fehlende Datei nach Vertrag Entscheidung 9; das Studio legt `profile` nicht an (Carsten, 08.12.2026).
3. **Texte und Kopfbild.** Leeren eines Textfelds entfernt seinen Textschlüssel (App: `!!wert`). Für die Bild-URL dient „Bild entfernen“ als einziger Löschpfad. Die URL-Änderung schreibt ausschließlich `picture.uri`. „Bild entfernen“ nutzt dieselbe registrierte Feldaktion mit `{ remove: true }`, da die App jedes vorhandene `picture` als Bild rendert (`ProfileHomeScreen.tsx` Z. 123). Die Aktion löscht das Objekt nach Bestätigung nur, wenn es höchstens `uri` und `aspectRatio` enthält. Sie nennt den Verlust der Bildmetadaten im Dialog. Unbekannte Schlüssel sperren die Aktion und führen serverseitig zu `invalid`. Jede zwischenzeitliche Änderung von `picture` führt beim Entfernen zu einem Konflikt. Bild-Adressen nur `https`, ohne Benutzername und Passwort (Carsten, 09.12.2026).
4. **„Hervorgehoben“ ist umgekehrt `invert`.** Fehlt `invert` oder ist es `null`/`false`, steht der Schalter auf „an“ (App: gefüllt). Ausschalten schreibt `invert: true`, Einschalten `invert: false` (Carsten, 09.12.2026). Nur `{ set }`.
5. **Buttons als Liste mit fester Struktur** nach Vertrag Entscheidung 8. Kennung je Button: `routeName`, `webUrl`, `pdfUrl`, `isExternal`, `paramsForButton` (Carsten, 09.12.2026). Abgleich je Button und Schlüssel (`buttonTitle`, `invert`).
6. **Funktionen.** Schalter ohne Angabe „aus“; der Hilfetext nennt, was die App dann macht (Tabelle oben). Beginnt der Bereich vor App 5.0.0, nennt der Hilfetext zu Push, dass die App bis 4.3.0 die Zeile trotzdem zeigt (`SettingsScreen.js` in `v4.3.0` Z. 213 `!== false`, in `v5.0.0` nur bei gesetztem Wert). Der Push-Hilfetext nennt den Neustart (#2180 Z. 135).
7. **Anmeldedienst.** `settings.profile` wird nicht projiziert; kein Wert daraus erscheint in Antwort, Konflikt, Fehler oder Log (#2180 Z. 133).

## Befunde

1. **Client-Secret in einer öffentlichen Datei.** `settings.profile.clientSecret` steht in `globalSettings`, das jede App lädt (`useLoginProfile.ts` Z. 49). Außerhalb dieses Change.
2. **`webUrl` ohne Anzeige.** `git grep dataPrivacyLink` in `v4.1.0`–`v5.0.0`: nur Zuweisung und Weitergabe.
3. **Ticketpfade ohne Leser.** `settings.profile.brokerTokenEndpoint`, `.tombolaEndpoint`, `.userInfoEndpoint`, `.userInfoSubEndpoint`, `profileLoginIntro`, `profileService[*].tile-backup`, `…params.subQuery.params.newEntryForm`: kein Leser in allen Tags.
4. **Dateiname aus der Navigation.** Übergibt die Navigation einer App einen anderen Namen (`defaultStackConfig.tsx` Z. 464, `initialParams`), nutzt sie eine andere Datei; das Studio bearbeitet nur `profile`.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Profile“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=524-4529

| Frame | Inhalt |
| --- | --- |
| 01 · Profilseite | Reiter „Profilseite“ |
| 02 · Funktionen | Reiter „Funktionen“ |
| 03 · Ältere Version | ältere Variante gewählt, Felder schreibgeschützt |
| 04 · Smartphone | Auswahlfeld statt Reitern |
| 05 · Feldfehler | Feldfehler, Reiter markiert |
