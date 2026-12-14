# Change: Startseite der Wallet im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse Texte und Symbole der Wallet-Startseite der Smart Village App festlegen können ([#2194](https://github.com/smart-village-solutions/sva-studio/issues/2194), Reihenfolge 23/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)).

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Wallet** (`/app-configuration/modules/wallet`) nach der Figma-Seite **„App · Wallet“**, ein Bereich ohne Reiter, Datei `globalSettings`: `settings.wallet.title`, `.description`, `.buttonText`, `.infoText` (HTML), `.homeIcon`, `.iconColor`, `.homeIconBackgroundColor`, `.infoIcon`.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht (#2194 Z. 13: „Eigenes Plugin gemäß Bedienzuschnitt.“). Planungskennung `app-wallet`; technische ID ist offene Frage an Daniel.
- Kachel „Wallet“ in der Modul-Übersicht führt auf die Seite.
- Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Feldzustände, Mindest-App-Version, fehlende Datei) und `add-app-version-selection` voraus. Seitenaufbau und Modul-Übersicht wie `add-app-weather-configuration`.

## Nicht-Ziele

- Kartentypen folgen in einem eigenen Change (Carsten, 14.12.2026).
- `settings.wallet.bonus.imageUrl`: kein Verbraucher in der App; bleibt erhalten.
- Keine persönlichen Karten der Nutzer (#2194 Z. 17).
- Kein Anlegen einer fehlenden `globalSettings`. Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-wallet-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-wallet`), `packages/sva-mainserver` (Feldregister), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Kachel, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Wallet)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Wallet“
- Referenzen: App `smart-village-app-app` @`4adebd72`
