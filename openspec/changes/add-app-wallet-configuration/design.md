# Technischer Entwurf: Wallet (Startseite)

Jede Regel ist belegt im App-Code (`smart-village-app-app` `4adebd72`, Mindestversion per `git grep` über alle Tags), in #2194 oder #2180, im Vertrag `add-app-configuration-module-contract` oder als Entscheidung von Carsten; sonst steht sie unter „Offene Fragen“.

## Felder

Alle Felder liest `src/screens/Wallet/WalletHomeScreen.tsx` Z. 74–86 aus `globalSettings.settings.wallet`; alle stehen in #2194 Z. 27–34 mit [PRÜFEN], der Verbraucher ist im App-Code bestätigt. Mindest-App-Version jeweils 4.3.0 (erster Tag mit `settings.wallet` in `src/`).

| Feld | Pfad | Wirkung in der App | Ohne Angabe | Beleg |
| --- | --- | --- | --- | --- |
| Überschrift | `title` | Überschrift im Kopf, nur ohne gespeicherte Karten | „Deine digitalen Karten“ | Z. 85, 153; `src/config/texts.js` Z. 2266 |
| Beschreibung | `description` | Text unter der Überschrift, nur ohne gespeicherte Karten | „Füge deine erste Karte hinzu und habe alle wichtigen Dokumente immer dabei“ | Z. 79, 149; `texts.js` Z. 2263 |
| Knopftext | `buttonText` | Knopf zur Kartenauswahl | „Karte Hinzufügen“ | Z. 78, 46; `texts.js` Z. 2262 |
| Hinweistext | `infoText` | HTML im Hinweiskasten unter dem Knopf, wird vorgelesen | Datenschutzhinweis der App | Z. 84, 59, 146, 197; `texts.js` Z. 2264–2265 |
| Symbol im Hinweis | `infoIcon` | Symbol im Hinweiskasten | `info-circle` | Z. 83, 56 |
| Symbol | `homeIcon` | Symbol im Kopf, nur ohne gespeicherte Karten | `wallet` | Z. 80, 152 |
| Symbolfarbe | `iconColor` | Farbe dieses Symbols | Primärfarbe der App | Z. 82, 151 |
| Symbolhintergrund | `homeIconBackgroundColor` | Hintergrund dieses Symbols | helle Primärfarbe der App | Z. 81, 150 |

`settings.wallet.bonus.imageUrl` (#2194 Z. 26) hat keinen Verbraucher in `src/`; es steht nicht im Register und bleibt erhalten.

## Feldregister Wallet

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Dokument `globalSettings`, Plugin Wallet, Mindest-App-Version 4.3.0.

| Feld | Pfad | Feldart |
| --- | --- | --- |
| `walletTitle` | `settings.wallet.title` | Text |
| `walletDescription` | `settings.wallet.description` | Text |
| `walletButtonText` | `settings.wallet.buttonText` | Text |
| `walletInfoText` | `settings.wallet.infoText` | Text (HTML) |
| `walletInfoIcon` | `settings.wallet.infoIcon` | Text |
| `walletHomeIcon` | `settings.wallet.homeIcon` | Text |
| `walletIconColor` | `settings.wallet.iconColor` | Text |
| `walletHomeIconBackgroundColor` | `settings.wallet.homeIconBackgroundColor` | Text |

## Entscheidungen

1. **Eigenes Plugin** (#2194 Z. 13; #2180 Z. 131: „Plugin-Aktivierung, namespaced Actions … serverseitig prüfen“). Planungskennung `app-wallet`, technische ID siehe „Offene Fragen“. Rechte, Navigation und Modul-Übersicht nach dem Vertrag (Entscheidungen 2 und 4) und `add-app-weather-configuration` (Entscheidung 3).
2. **Ein Bereich ohne Reiter** (Carsten, 14.12.2026).
3. **Ohne Angabe** zeigt jedes Feld den App-Standard aus der Tabelle, der Hilfetext nennt ihn („Ohne Angabe gilt: …“). Mit gesetztem Wert gibt es „Festlegung entfernen“, das den Schlüssel löscht (`add-app-weather-configuration` Entscheidung 14). Ein geleertes Textfeld entfernt den Schlüssel; dann gilt der App-Standard (Carsten, 14.12.2026). Beim Laden schreibt das Studio nichts.
4. **Hinweistext** ist ein Textfeld, in dem HTML steht; die App zeigt es als HTML und liest es vor (`WalletHomeScreen.tsx` Z. 59, 146).
5. **Versionswähler** aus `add-app-version-selection` für `globalSettings` (Philipp, 03.12.2026, `add-app-weather-configuration` Entscheidung 4). Wirkung je App-Version nach Vertrag Entscheidung 7 mit 4.3.0 aus dem Feldregister.
6. **Fehlende Datei** nach Vertrag Entscheidung 9: Das Studio legt `globalSettings` nicht an.
7. **`null`** zeigt jedes Feld so, wie die App es darstellt: Den Standard setzt die App nur bei fehlendem Schlüssel (`WalletHomeScreen.tsx` Z. 77–86), bei `null` bleibt das Feld leer. Nur beim Symbolhintergrund ersetzt die App `null` durch die helle Primärfarbe (`WalletHeader.tsx` Z. 28); das Feld zeigt dann diesen Standard.
8. **Keine Prüfregeln** für Farben, Symbolnamen und das HTML im Hinweistext (Carsten, 14.12.2026).
9. **Andere Schlüssel bleiben erhalten**, auch `settings.wallet.bonus` (#2194 Z. 72: „Keine unbekannten Nachbarn … verlieren“).

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Wallet“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=551-1563

| Frame | Inhalt |
| --- | --- |
| 01 · Startseite | Felder der Startseite |
| 06 · Ältere Version | ältere Variante gewählt, Felder schreibgeschützt |

## Offene Fragen

1. **Philipp:** Gibt es App-Branches mit anderem Wallet-Code als `4adebd72` (#2194 Z. 17: „Unterstützte App-Version/Branch vor Schreibfreigabe bestätigen.“)?
2. **Daniel:** Technische ID des Plugins (Planungskennung `app-wallet`).
