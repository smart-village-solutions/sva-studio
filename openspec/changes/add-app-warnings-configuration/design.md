# Technischer Entwurf: Warnmeldungen (MoWaS)

Jede Regel hat eine Quelle: Ticket, App-Code, Vertrag oder eine Entscheidung von Carsten.

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`).

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `mowas.regionalKeys` (Liste) | `SettingsScreen.js` Z. 450, 502; `MowasRegionSettings.tsx` Z. 86–101 | Einstellungen → „MoWaS-Regionen“: ein Schalter je Eintrag, in Listenreihenfolge | kein Eintrag „MoWaS-Regionen“, auch bei leerer Liste (`SettingsScreen.js` Z. 450 `mowas?.regionalKeys?.length`) | editierbar: hinzufügen, entfernen, sortieren |
| `mowas.regionalKeys[*].name` | `MowasRegionSettings.tsx` Z. 93 | Beschriftung des Schalters | Schalter ohne Beschriftung | editierbar |
| `mowas.regionalKeys[*].rs` | `MowasRegionSettings.tsx` Z. 49–65, 95–97 | Schlüssel, unter dem die App das Abwählen speichert | – | editierbar |
| andere Schlüssel in `mowas` und in den Einträgen | kein Verbraucher | – | – | erhalten |

`null` behandelt die App bei allen drei Pfaden wie fehlend (`?.length`, `title: item.name`); die Seite zeigt `null` ebenso wie fehlend.

**Nutzerauswahl.** Jeder Schalter ist ohne Auswahl an (`MowasRegionSettings.tsx` Z. 95). Abgewählte `rs` speichert die App auf dem Gerät (`mowasRegionalKeysReducer.ts` Z. 41), lädt sie beim Start (`PermanentFilterProvider.tsx` Z. 48–57) und schickt sie als `excludeMowasRegionalKeys` an die Nachrichtenlisten (`permanentFilter.ts` Z. 18, `HomeScreen.js` Z. 318, `Overviews.js` Z. 144–146). An das Push-Gerät meldet sie die Liste nur beim Umschalten (`MowasRegionSettings.tsx` Z. 65, `TokenHandling.ts` Z. 260–282). Kein Code gleicht die gespeicherte Auswahl mit `mowas.regionalKeys` ab.

## Feldregister Warnmeldungen

Eintrag nach `add-app-configuration-module-contract`, Entscheidung 1. Mindest-App-Version per `git grep regionalKeys <tag> -- src`, erster Tag mit Treffer.

| Feld | Dokument | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- | --- |
| `warningsRegions` | `globalSettings` | `mowas.regionalKeys` | Liste mit `name` (Text), `rs` (Text) | 3.3.3 |

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-warnings` (#2199 Z. 13). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht; Detailseite unter „Module“ nach Vertrag Entscheidung 4.
2. **Liste nach Vertrag Entscheidung 8** (Carsten, 14.12.2026). Kennung eines Eintrags ist `rs` im geladenen Stand, weil die App die Auswahl je `rs` speichert (`MowasRegionSettings.tsx` Z. 49–61). Hat der Eintrag im Mainserver inzwischen ein anderes `rs`, hat sich die Liste geändert: Konflikt der ganzen Liste nach Vertrag Entscheidung 8, keine Ablehnung. Ein neuer Eintrag hat `origin: null`. Bei der Änderung eines Schlüssels bleibt `origin` unverändert und der Abgleich prüft ihn gegen den geladenen Schlüssel. Unbekannte Schlüssel je Eintrag bleiben erhalten (#2199 Z. 32).
3. **Bedienung:** „Region hinzufügen“, „Region entfernen“, „Nach oben“ / „Nach unten“ (Carsten, 14.12.2026). Die Reihenfolge der Liste ist die Reihenfolge der Schalter in der App (`MowasRegionSettings.tsx` Z. 87).
4. **`rs` als Text.** Das Studio schreibt `rs` als JSON-String (#2199 Z. 27), so bleibt eine führende 0 erhalten. Neue Einträge und Änderungen an Name oder Schlüssel brauchen einen nicht leeren Namen und den dezimalen Schlüssel im bestätigten MoWaS-Format. Die Zeichenfolge bleibt einschließlich führender Nullen erhalten. Der numerische Wert muss für Push-Filter verlustfrei als sichere Ganzzahl darstellbar und in der Ergebnisliste eindeutig sein.
5. **Geleertes Feld** ergibt beim Speichern einer neuen oder geänderten Region einen Feldfehler. Client und Server prüfen die Regeln, der Server nach dem Abgleich. Unveränderte Altzeilen bleiben bei Umsortierung oder Änderungen anderer Regionen erhalten.
6. **Entfernen der letzten Region** schreibt eine leere Liste; sie wirkt wie ohne Angabe (`SettingsScreen.js` Z. 450). `mowas` wird nur angelegt, wenn mindestens eine Region gespeichert wird.
7. **Hilfetext an der Liste** nennt die Wirkung: „Jede Region erscheint in den App-Einstellungen als eigener Schalter. Ohne Angabe gilt: kein Eintrag ‚MoWaS-Regionen‘ in der App.“ und „Wer eine Region abgewählt hat, sieht ihre Warnungen in den Nachrichtenlisten auch dann nicht, wenn Sie die Region entfernen oder ihren Regionalschlüssel ändern; der Schalter zum Einschalten fehlt dann.“ (Abschnitt „Nutzerauswahl“). Kein Dialog (Carsten, 14.12.2026).

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Warnmeldungen“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=525-4871
