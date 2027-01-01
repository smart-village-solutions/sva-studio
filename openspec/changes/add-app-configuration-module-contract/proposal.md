# Change: Gemeinsamer Vertrag für Modulseiten der App-Konfiguration

## Why

Die Modulseiten unter App › Module (Wetter, Orte, Nachrichten, Events, Gutschein und alle folgenden) beschreiben eigene Plugin-Rechte, Versionsbezug, Feldzustände und Listen jeweils für sich. Ein Review am 08.12.2026 hat gezeigt, dass diese Regeln auf dem heutigen Vertrag nicht baubar sind:

- `appConfigurationFieldsSchema` ist `.strict()` und verlangt alle Felder; Lesen, Speichern und Konflikt liefern immer alle Felder (`packages/sva-mainserver/src/app-configuration.ts` Z. 25–52).
- Der Server prüft fest Plugin `application-workspace` und `application-workspace.settings.*` (`apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` Z. 45–63); die Seitenleiste zeigt „Module“ nur mit diesem Recht (`sidebar-primary-items.tsx` Z. 131–138).
- Variantenliste und Lesen nach ID sind nicht an einen Dateinamen gebunden.
- Der Ergebnistyp kennt keinen Status für abgelehnte oder ungültige Änderungen.
- Viele Felder wirken nur ab einer bestimmten App-Version, der Versionswähler macht aber ältere Varianten bearbeitbar.
- Listenfelder werden nach einem Konflikt über die Position im alten Stand zugeordnet, den der Abgleich nicht kennt.

Jede Modul-Spec hat diese Lücken einzeln übernommen. Dieser Change legt die Regeln einmal fest; die Modul-Specs verweisen darauf.

## What Changes

- Feldregister je Modul: Dokumenttyp, Pfad, Feldart, zuständiges Plugin mit Actions, Mindest-App-Version.
- Rechte je Feld: Projektion, Ausgangsstand, Änderungen und Konfliktentscheidungen enthalten nur Felder, für die der Nutzer berechtigt ist; fremde Felder führen zur Ablehnung des ganzen Requests.
- Zugriff je Dokument: Variantenliste und Lesen nach ID nur für Dateien mit exakt dem Namen des Dokumenttyps; der Server bindet die ID nach dem Lesen an den Namen. Bei frei benannten Navigationsseiten gilt diese Prüfung für die konkret zugeordnete Quelle. Eine Verknüpfung kann keine Rechte erweitern.
- Navigation: „Module“ und die Übersicht sind mit dem Leserecht irgendeines Moduls erreichbar; Kacheln nur für erlaubte Module.
- Neue Ergebnisstatus `rejected` (mit Grund) und `invalid` (Feldfehler), jeweils ohne Write.
- Einheitliche Feldzustände `missing` / `null` / `unsupported` / `value`; Grenzen nur beim Speichern geänderter Felder.
- Felder unterhalb ihrer Mindest-App-Version: schreibgeschützt mit Hinweis.
- Listenfelder: tiefer, reihenfolgesensitiver Vergleich; bei geänderter Struktur im Konflikt nur „Stand im Mainserver übernehmen“.
- Bei fehlender Datei zeigt die Modulseite einen Hinweis. Das Bearbeiten von Feldern legt keine Dateien an. Die ausdrückliche Anlage einer Navigationsseite in 1d setzt das separate Variantenrecht voraus.
- Für Allgemein und Design (Carsten, 09.12.2026): `alternativeLocation` und `tileTitleLines` ziehen in deren Plugins; Mindest-App-Version je Wert einer Auswahl; mehrere Dokumente mit einem Speichern; Feldart „Objekt-Schalter“, die sich nicht ausschalten lässt, wenn unbekannte Angaben verloren gingen.
- Für „Seiten & Navigation“ liefert der Host die benötigten Bereiche und abgeleiteten Werte ohne fremde Rohinhalte. Das Feldregister kann eindeutig zugeordnete Dokumente oder Teilbäume abdecken. Der Host speichert unabhängige Quellen einzeln gemäß [gemeinsamem Vertrag](../add-shared-app-configuration/specs/plugin-platform/spec.md).
- Klarstellung: Die Bindung der Variantenliste an den Dokumenttyp gilt nur für Modulseiten; „App-Konfiguration“ zeigt mit `application-workspace.settings.read` weiter alle JSON-Dateien; Kopieren und Löschen bleiben bei `integration.manage`.
- ADR für das Rechtemuster `<plugin>.appConfiguration.read` / `.update` und die bestätigte Rollenübernahme vor dem Feldumzug. Ein fehlgeschlagener oder unbestätigter Write stoppt die Schreibfolge über mehrere Dokumente.

## Nicht-Ziele

- Keine Änderung an App oder Mainserver.
- Keine neuen Modulseiten; die Felder je Modul stehen in den Modul-Specs.
- Kein Anlegen oder Löschen ganzer Varianten über Modulrechte (bleibt bei `integration.manage`).

## Impact

- Affected specs: neue Capability `app-configuration-module-contract`; die Modul-Changes `add-app-weather-configuration`, `add-app-places-configuration`, `add-app-news-configuration`, `add-app-events-configuration`, `add-app-vouchers-configuration` sowie `add-app-general-configuration`, `add-app-design-configuration` und `add-app-navigation-configuration` verweisen darauf.
- Affected code: `packages/sva-mainserver/src/app-configuration.ts`, `packages/sva-mainserver/src/server/app-configuration-reconciliation.ts`, `packages/sva-mainserver/src/server/service-internals/service-app-configuration.ts`, `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts`, `apps/sva-studio-react/src/lib/app-configuration-access.ts`, `apps/sva-studio-react/src/components/sidebar-primary-items.tsx`, `packages/routing/src/app-admin-route-definitions.ts`
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Feldregister, Dokumenttypen), `docs/architecture/08-cross-cutting-concepts.md` (Rechte je Feld, Feldzustände, Listenfelder)
- ADR: `docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md`
