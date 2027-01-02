# Plugin-Entwicklung im Studio

Dieser Guide beschreibt den verbindlichen Entwicklungsweg für Studio-Plugins ab Plugin-Plattform v2.

Er beschreibt die verpflichtenden Regeln für Studio-Plugins sowie den kanonischen Dev-, Publish- und Installationspfad. Ein Plugin wird nicht mehr über harte Imports in `apps/sva-studio-react` registriert, sondern über Manifest plus Katalogeintrag in einen hostvalidierten Snapshot materialisiert.

## Schnellstart für Workspace-Plugins

Für eine **geschützte Studio-Seite** verwende die Basisvorlage. Für **redaktionelle Datensätze** ergänze das CRUD-Muster. Eigene Request- oder Job-Handler folgen den [serverseitigen Plugin-Handlern](#serverseitige-plugin-handler). Separat versionierte Pakete verwenden den [Installationsworkflow](#publish--und-installationsworkflow).

### Geschützte Studio-Seite

`studio-example` ist die Beispiel-ID. Verwende eine freie ID und ersetze sie konsistent in Paketname, Nx-Projekt, Manifest, Route, Übersetzungsnamespace, Action und Host-Einträgen. Die Seite hat eine Route unter `/plugins/studio-example`. Für den direkten Aufruf braucht das Konto das aktive Modul und die Action `studio-example.read`.

```text
packages/plugin-studio-example/
  package.json
  project.json
  plugin.manifest.json
  publiccode.yml
  tsconfig.json
  tsconfig.lib.json
  vitest.config.ts
  src/descriptor.ts
  src/index.tsx
  src/translations.ts
  tests/plugin.test.ts
```

Übernimm die [Paketkonfiguration](../../packages/plugin-faq/package.json) und die [Nx-Konfiguration](../../packages/plugin-faq/project.json) aus dem FAQ-Plugin. Verwende auch `tsconfig.json`, `tsconfig.lib.json` und `vitest.config.ts` aus diesem Paket. Ändere in diesen Dateien alle Vorkommen von `plugin-faq` in `plugin-studio-example`. Die Paketliste enthält `dist`, `plugin.manifest.json` und `publiccode.yml`. Der Root-Export verwendet `./dist/index.js` und `./dist/index.d.ts`. Übernimm den Manifest-Export und die Abhängigkeiten auf `@sva/plugin-sdk` und `@sva/studio-ui-react` mit `workspace:*`. Entferne fachliche Abhängigkeiten und zusätzliche FAQ-Exporte. Die React- und Router-Peer-Dependencies entsprechen dem Host. Orientiere dich für `publiccode.yml` an [ivCampus](../../packages/plugin-ivcampus/publiccode.yml) und ersetze Modulname, Beschreibungen und Features durch die Informationen des neuen Moduls.

`plugin.manifest.json`

```json
{
  "pluginId": "studio-example",
  "manifestVersion": 1,
  "extensionTier": "feature",
  "tenantActivationPolicy": "optional",
  "version": "0.0.1",
  "sdkVersion": "0.0.1",
  "hostCompatibility": { "studioVersionRange": "^0.0.1" },
  "entryPoints": {
    "descriptor": "./dist/descriptor.js",
    "browser": "./dist/index.js"
  }
}
```

`src/translations.ts`

```ts
export const studioExampleTranslations = {
  de: { 'studio-example': { title: 'Beispielseite', read: 'Beispielseite lesen' } },
  en: { 'studio-example': { title: 'Example page', read: 'Read example page' } },
};
```

`src/descriptor.ts`

```ts
import {
  definePluginActions,
  definePluginModuleIamContract,
  definePluginPermissions,
  type PluginDescriptor,
} from '@sva/plugin-sdk';

import { studioExampleTranslations } from './translations.js';

const access = {
  kind: 'tenant',
  moduleId: 'studio-example',
  actions: { mode: 'allOf', values: ['studio-example.read'] },
} as const;

export const studioExampleDescriptor: PluginDescriptor = {
  id: 'studio-example',
  displayName: 'Beispielseite',
  permissions: definePluginPermissions('studio-example', [
    { id: 'studio-example.read', titleKey: 'studio-example.read' },
  ]),
  actions: definePluginActions('studio-example', [
    { id: 'studio-example.read', titleKey: 'studio-example.read', accessRequirement: access },
  ]),
  moduleIam: definePluginModuleIamContract('studio-example', {
    moduleId: 'studio-example',
    permissionIds: ['studio-example.read'],
    systemRoles: [{ roleName: 'system_admin', permissionIds: ['studio-example.read'] }],
  }),
  navigation: [],
  routes: [{
    id: 'studio-example.page',
    path: '/plugins/studio-example',
    documentation: { kind: 'page', id: 'studio-example.page', pageType: 'detail' },
    actionId: 'studio-example.read',
    accessRequirement: access,
  }],
  contentHistory: { mode: 'none', reasonCode: 'no_editorial_records' },
  translations: studioExampleTranslations,
};
```

`src/index.tsx`

```tsx
import { usePluginTranslation, type PluginDefinition } from '@sva/plugin-sdk';
import { StudioPageTitle } from '@sva/studio-ui-react';

import { studioExampleDescriptor } from './descriptor.js';

function ExamplePage() {
  const pt = usePluginTranslation('studio-example');
  return <StudioPageTitle>{pt('title')}</StudioPageTitle>;
}

export const studioExample: PluginDefinition = {
  ...studioExampleDescriptor,
  routes: studioExampleDescriptor.routes.map((route) => ({ ...route, component: ExamplePage })),
};
```

`tests/plugin.test.ts`

```ts
import { expect, it } from 'vitest';

import { studioExample } from '../src/index.js';

it('binds the page to its tenant module and read action', () => {
  expect(studioExample.routes).toEqual([
    expect.objectContaining({
      path: '/plugins/studio-example',
      actionId: 'studio-example.read',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'studio-example',
        actions: { mode: 'allOf', values: ['studio-example.read'] },
      },
      component: expect.any(Function),
    }),
  ]);
  expect(studioExample.moduleIam?.permissionIds).toContain('studio-example.read');
});
```

**Im lokalen Host laden.**

1. Verknüpfe das Workspace-Paket über `pnpm --filter sva-studio-react add '@sva/plugin-studio-example@workspace:*'`. Prüfe die App-Dependency und den Lockfile-Eintrag. Ergänze einen Workspace-Eintrag in `apps/sva-studio-react/plugin-catalog.json`. Verwende `pluginId: studio-example`, `sourceType: workspace`, `enabled: true` und `sourceRef: packages/plugin-studio-example`, wie beim dortigen ivCampus-Eintrag.
2. Stelle die Sprachressourcen am Descriptor bereit und verwende für `pt()` den Plugin-Namespace. Der Check liest die Workspace-Quellpfade und Ressourcen aus dem Katalog und den in Node ladbaren Deskriptoren. Bei der Registrierung eines weiteren Plugins ist dafür kein Eintrag im Prüfsystem erforderlich. Das Studio-Image leitet seine Workspace-Auswahl und das Sollinventar ebenfalls aus dem Katalog des Quellcommits ab.
3. Führe die gezielten Plugin- und Host-Prüfungen aus. Ergänze für die Host-Abnahme in `apps/sva-studio-react/src/lib/plugin-catalog.server.test.ts` eine Assertion auf die registrierte Route und Action wie beim vorhandenen ivCampus-Beispiel.
4. Starte den lokalen Host gemäß [CONTRIBUTING](../../CONTRIBUTING.md). Weise einer lokalen Testinstanz das Modul zu und vergebe die Lese-Action über eine Testrolle. Öffne die Route direkt einmal mit dieser Rolle und einmal mit einem Konto in derselben Instanz ohne die Lese-Action. Die Seite ist im ersten Fall erreichbar und der Host verweigert im zweiten Fall den Zugriff. Ein übersetzter Seitentitel bestätigt den geladenen Namespace.
5. Erzeuge und prüfe den Dokumentationskatalog für die neue Route. Die `documentation.id` verweist auf die registrierte Seite. Ergänze die zugehörigen Hilfemetadaten nach dem [vorhandenen Seitenmuster](../../packages/plugin-ivcampus/src/descriptor.ts).

```sh
pnpm nx run plugin-studio-example:test:types
pnpm nx run plugin-studio-example:test:unit --testFiles=tests/plugin.test.ts
pnpm nx run sva-studio-react:test:unit:server --testFiles=src/lib/plugin-catalog.server.test.ts
pnpm nx run sva-studio-react:check:i18n
pnpm nx run sva-studio-react:documentation-catalog
pnpm nx run sva-studio-react:check:documentation-catalog
pnpm nx run sva-studio-react:serve
```

Wenn das Modul sichtbar ist und die Seite dennoch gesperrt bleibt, prüfe zuerst Modulzuweisung, effektive Lese-Action und den registrierten Routenpfad. Erscheint ein Übersetzungsschlüssel, prüfe den Namespace in Descriptor und Sprachressourcen sowie den Aufruf von `usePluginTranslation`. Bei eigener Server-Integration weist `missing_plugin_server_module_factory` auf den [Pflicht-Export des Server-Entrypoints](#pflicht-export) hin.

### CRUD und Host-Historie ergänzen

Für Create und Update mit Ergebnisprüfung zeigen Stellenanzeigen und Baustellen den Ablauf für [ungewisse Schreibausgänge](#ungewisse-schreibausgänge-prüfen).

Die [FAQ-Definition](../../packages/plugin-faq/src/plugin.tsx) zeigt den vollständigen Anschluss für Inhaltsliste, Detailseite und Editor. Verwende `createStandardContentPluginDefinition` mit dem eigenen Namespace, Inhaltstyp und den benötigten Actions. Wähle die fachlichen Felder in [Modell und Validierung](../../packages/plugin-faq/src/faq.model.ts), binde sie im [Editor](../../packages/plugin-faq/src/faq-editor-view.tsx) an und passe den [API-Client](../../packages/plugin-faq/src/faq.api.ts) an den tatsächlichen Fachvertrag an. Validierung und Feldzuordnung müssen zum Provider-Vertrag passen. Der [FAQ-History-Tab](../../packages/plugin-faq/src/faq.detail-history-tab.tsx) zeigt, wie du den eigenen Inhaltstyp an `fetchIamContentHistory` und `StudioContentHistory` übergibst. Für den Lesezugriff auf die Historie gilt `content.readHistory` im Instance- und Ownership-Scope.

Ergänze als lokale Probe ein Feld, das durch ein vorhandenes Provider-Attribut oder einen dafür vorgesehenen Payload-Wert getragen wird. Gib einem optionalen Textfeld beim Anlegen und beim Laden älterer Datensätze denselben leeren Formularwert. Prüfe, dass das unveränderte Formular ohne Warnung verlassen werden kann. Prüfe dann eine ungültige Eingabe auf sichtbare Feldrückmeldung und eine gültige Eingabe auf erfolgreichen Write. Öffne den Datensatz erneut und prüfe den gespeicherten Feldwert sowie den zugehörigen Eintrag in der Host-Historie. Verwende die vorhandenen FAQ-Tests als Vorlage.

```sh
pnpm nx run plugin-faq:test:unit --testFiles=tests/plugin.test.ts --testFiles=tests/faq.model.test.ts --testFiles=tests/faq.detail-history-tab.test.tsx
```

## Zielbild

Studio-Plugins sind eigenständige Packages mit `scope:plugin`. Sie hängen fachlich vom öffentlichen Plugin-SDK-Vertrag ab, können gemeinsame React-UI aus `@sva/studio-ui-react` nutzen und werden vom Host über einen konfigurierten Plugin-Katalog geladen.

Der Host unterstützt zwei Betriebsmodi:

- `workspace`: Entwicklung direkt aus einem Workspace-Package ohne Core-Codeänderung
- `linked-package` oder `installed-distribution`: Laden eines lokal verlinkten oder installierten Pakets aus `node_modules`

Beide Wege verwenden denselben Katalogvertrag und denselben hostvalidierten Snapshot.

## Package-Regeln

- Package-Name: `@sva/plugin-<feature>`
- Nx-Tags: mindestens `scope:plugin`, `type:lib`
- Workspace-Abhängigkeiten: nur öffentliche Verträge, primär `@sva/plugin-sdk` und bei Custom-Views `@sva/studio-ui-react`
- React und Router bleiben Peer Dependencies
- Keine Direktimporte aus `apps/*`, `@sva/auth-runtime`, `@sva/iam-*`, `@sva/instance-registry`, `@sva/routing` oder anderen nicht öffentlichen Host-Interna
- Keine lokalen Basis-Control-Systeme für Button, Input, Select, Tabs, Dialog, Alert, Badge, Table oder DataTable

Zusätzlich für publishbare Plugins:

- jedes Plugin liefert ein `plugin.manifest.json` am Package-Root
- veröffentlichte Artefakte müssen mindestens `dist/` und `plugin.manifest.json` enthalten
- `package.json` exportiert zusätzlich `./plugin.manifest.json`
- Das Manifest führt eine SemVer-Version und `status: "active"` oder `status: "in-development"`. Die Paketversion muss mit der Manifestversion übereinstimmen. Katalogeinträge von Plugins in Entwicklung bleiben deaktiviert.
- Die Modulübersicht zeigt Produktstatus und Version für das ausgewählte Profil. Änderungen an einem internen Plugin erhalten im selben PR eine neue Version und einen [Plugin-Changelog](../governance/studio-changelog-workflow.md#plugin-versionen).

## Standard Path und Advanced Path

Der verbindliche Zielvertrag fuer Studio-Plugins unterscheidet zwei Pfade:

- `Standard Path` fuer typische fachliche Plugins mit deklarativen Beitraegen und optionalen React-Custom-Views
- `Advanced Path` fuer bewusst freigegebene Sonderfaelle, in denen der Host zusaetzliche Runtime- oder Integrationsvertraege oeffentlich macht

Beide Pfade gelten fuer interne und externe Plugins gleichermassen. Repository-Naehe, Teamzugehoerigkeit oder historischer Bestand erzeugen keinen stillschweigenden Sonderstatus.

### Standard Path

Der Standard Path ist der bevorzugte und review-arme Happy Path fuer neue Plugins.

Verbindliche Regeln:

- Workspace-Dependencies: `@sva/plugin-sdk`
- bei React-Custom-Views zusaetzlich `@sva/studio-ui-react`
- Peer Dependencies bleiben `react`, `react-dom`, `@tanstack/react-router`
- `src/index.ts` exportiert genau ein fuehrendes `PluginDefinition`-Objekt
- Plugins duerfen keine Workspace-Dependencies auf `@sva/core`, `@sva/auth-runtime`, `@sva/server-runtime`, `@sva/routing`, `@sva/iam-*`, `@sva/instance-registry`, `@sva/data`, `@sva/data-client`, `@sva/data-repositories`, `@sva/sva-mainserver`, `@sva/studio-module-iam`, `@sva/monitoring-client`, `@sva/media` oder App-Pfade einziehen
- Plugins duerfen keine Imports aus `apps/*` oder aus nicht als oeffentlicher Plugin-Vertrag dokumentierten Host-Packages verwenden

Der Standard Path ist auch dann massgeblich, wenn ein Plugin komplexe Fach-UI, Validierung, Search-Param-Modelle oder hostseitig persistierte CRUD-Flows beisteuert. Fachliche Tiefe rechtfertigt keine implizite Core- oder Host-Kopplung.

### Advanced Path

Der Advanced Path ist ein ausdruecklicher Escape Hatch fuer Sonderfaelle, aber kein freier Direktzugriff auf interne Host-Bausteine.

Verbindliche Regeln:

- Plugins duerfen erweiterte Faehigkeiten nur ueber explizite oeffentliche Host-Vertraege konsumieren, nie ueber zufaellige interne Packages
- `@sva/plugin-sdk` und `@sva/studio-ui-react` bleiben die einzigen erlaubten internen Plugin-Einstiegspunkte
- Browser-UI darf fachlich frei implementiert werden, solange die gemeinsame wiederverwendbare UI-Basis weiter `@sva/studio-ui-react` bleibt
- pluginseitige Server-, Job- und Integrationsbeitraege laufen nur in host-owned Execution-Contexts
- jede neue Advanced-Path-Faehigkeit braucht einen eigenen OpenSpec-Change oder eine explizite Erweiterung des fuehrenden Governance-Changes
- jede aktive Advanced-Path-Ausnahme wird als importkantenorientierter Eintrag in `config/plugin-architecture-allowlist.json` dokumentiert

Ein Advanced Path liegt nur dann vor, wenn der Host den dafuer benoetigten Vertrag bewusst als oeffentlichen Plugin-Eintrittspunkt beschreibt. Ein guenstiges Nx-Tag, ein historisches Package oder ein bereits vorhandener Importpfad zaehlt nicht als Freigabe.

## Standard-Content-Helfer aus dem Plugin-SDK

Standardisierte CRUD-Content-Plugins sollen gemeinsame technische Muster bevorzugt über `@sva/plugin-sdk` beziehen statt sie lokal oder pluginübergreifend zu duplizieren.

Bevorzugt:

- `createStandardContentPluginContribution(...)` für Navigation, Actions, Permissions, `moduleIam`, `contentTypes` und `adminResources`
- `createMainserverItemClient(...)` für Details und Mutationen bei Host-Listen, `createMainserverCrudClient(...)` für Fachpfade mit eigener Collection
- kleine UI-nahe Helfer wie Datetime- oder Media-Mapping aus `@sva/plugin-sdk`

Nicht erlaubt:

- Shared-Code in einem eigenen pluginübergreifenden Workspace-Package nur für News, Events und POI
- Direktimporte eines Plugins aus einem anderen Plugin
- generische Editor-Abstraktionen, die fachliche Feldmodelle oder Validierung aus den Plugins herausziehen

## Boundary-Governance

Die Architekturgrenze fuer Plugins wird nicht nur review-seitig, sondern auch maschinell erzwungen.

- `pnpm check:plugin-ui-boundary` prueft die gemeinsame UI-Basis gegen App-Importe und lokale Basis-Control-Duplikate
- `pnpm check:plugin-architecture-boundary` laeuft im ersten Rollout warn-only fuer `packages/plugin-*`
- der Check bewertet direkte, relative, Runtime-, Type- und Re-Export-Kanten sowie Host-Package-Nutzung in `packages/plugin-*`
- bekannte importbezogene Altlasten stehen in `config/plugin-architecture-allowlist.json`

Bestandsfaelle werden nicht stillschweigend akzeptiert. Wenn ein bestehendes Plugin noch nicht auf dem Zielvertrag liegt, muss die konkrete Importkante in `config/plugin-architecture-allowlist.json` stehen. Die Allowlist bildet heute nur importorientierte Guard-Ausnahmen ab und ersetzt historische Baseline-Klassen wie Workspace-Dependencies oder Path-Signals nicht eins zu eins. `docs/reports/plugin-architecture-boundary-baseline.md` bleibt nur als Brownfield-Historie und Verweis auf die primaeren Governance-Dokumente erhalten. Der JSON-Vertrag unterstuetzt aktuell:

- `plugin`
- `sourceFile`
- `importSpecifier`
- `resolvedTarget`
- `kind`
- `reason`
- optional `ticket`

Review- oder Prozessmetadaten wie Owner, Folgechange oder Abbauplanung gehoeren bei Bedarf in PR-, Ticket- oder Architekturkontext, nicht in den aktuellen JSON-Vertrag.

Der CLI-Report nennt für jeden Befund die konkrete Regel. `workspace-import`
zeigt zusätzlich die Importart und die aufgelöste Kante; `workspace-dependency`
bezeichnet eine Package-Abhängigkeit. `forbidden-path-signal` und
`review-required-path-signal` sind dagegen Dateinamenheuristiken und keine
nachgewiesenen Importkanten. Ein prüfpflichtiges Runtime-Signal ist weder eine
Freigabe noch für sich genommen ein verbotener Host-Import. Solche Signale
bleiben sichtbar; die Import-Allowlist wird dafür nicht mit Scheineinträgen
befüllt. Warn-only-Modus und Strict-Auswertung ändern sich dadurch nicht.

### Bewertung der bestehenden Server-Einstiegspunkte

Stand 2026-10-23: Der Check meldet für SSF und Waste Management jeweils
`review-required-path-signal` für `src/server.ts`; bei beiden ist `kind`
folgerichtig nicht gesetzt. Die Bewertung erfolgt am Manifest und am
hostseitigen Verbraucher, nicht allein am Dateinamen:

- SSF deklariert `entryPoints.jobs: ./dist/server.js`. Die Factory
  `createPluginJobExecutionHandlers` erhält den Authorization-Projection-Runtime
  vom Host (`plugin-operation-runtime.ssf.server.ts` beziehungsweise dem
  manifestgesteuerten Job-Loader). SDK-Jobcontext, Tenant-Lifecycle und
  Abbruchprüfung begrenzen den Aufruf. Der HTTP-Einstieg liegt separat unter
  `src/server/index.ts` und wird ebenfalls vom Host geladen.
- Waste Management deklariert `server` und `jobs` im Manifest. Der
  `plugin-server-runtime.server.ts` lädt die Handlerfactory und injiziert die
  vorhandenen `WastePluginServerCapabilities`; das Plugin löst weder Session
  noch Execution-Scope eigenständig auf. Die konkrete Kante nach
  `@sva/waste-management-runtime/server` ist im bestehenden Guard auf die
  zugehörigen Serveradapter begrenzt; ein Import aus Browserdateien oder in
  Host-Interna wie `@sva/auth-runtime` bleibt verboten.

Beides sind vorhandene Advanced-Path-Beiträge in host-owned Execution-Contexts,
keine Standard-Content-Plugins und keine allein durch den Namen belegten
Architekturverletzungen. Die beiden Review-Signale bleiben erhalten. Es wird
keine neue Fähigkeit freigegeben und keine Importausnahme ergänzt; Änderungen
an diesen Runtime-Verträgen bleiben architekturprüfpflichtig.

### Aktueller Waste-Management-Zuschnitt

Der aktuelle Waste-Management-Schnitt ist bewusst zweigeteilt:

- `@sva/plugin-waste-management` enthält den Plugin-Descriptor, Browser-UI und die manifestdeklarierten Server-/Jobadapter
- `@sva/waste-management-runtime` ist das host-owned Runtime-Package fuer Waste-spezifische Job-Ausfuehrung

Konkret bedeutet das:

- `@sva/plugin-waste-management` enthaelt `PluginDefinition`, Browser-UI, Search-Params, deklarative `jobTypes` und `importProfiles`
- das Plugin-Manifest trennt `entryPoints.descriptor`, `browser`, `server` und `jobs`
- `@sva/waste-management-runtime/server` enthaelt den host-owned Runtime-Adapter fuer `createPluginJobExecutionHandlers`
- der Host verdrahtet diese Runtime-Seite bewusst selbst; nur die bestehenden Serveradapter dürfen den eng begrenzten `@sva/waste-management-runtime/server`-Vertrag nutzen

Guard-Status auf aktuellem Stand:

- `pnpm check:plugin-architecture-boundary` bleibt global fuer `packages/plugin-*` vorerst warn-only
- Stand 2026-06-14: Der Wechsel auf blockierend oder no-new-violations ist bewusst nicht Teil des Waste-Management-Refactors, sondern ein separater Governance-Schritt
- `@sva/plugin-waste-management` benoetigt nach der Runtime-Extraktion keine aktive Import-Allowlist-Ausnahme mehr
- neue oder wieder auftauchende Importkanten aus dem Plugin in Host-Interna muessen erneut explizit dokumentiert oder direkt rueckgebaut werden
- verbleibende Brownfield-Historie fuer den Rollout bleibt in `docs/reports/plugin-architecture-boundary-baseline.md` nachvollziehbar, auch wenn fuer Waste Management derzeit kein aktiver Allowlist-Eintrag mehr besteht

## Pflicht-Export

Jedes Plugin stellt einen serverfähig importierbaren Descriptor bereit. Der
Manifest-Eintrag `entryPoints.descriptor` verweist auf dieses Modul. Routen im
`PluginDescriptor` tragen Metadaten, aber keine Browser-Komponente. Der
Browser-Entry-Point ergänzt die Komponenten über die validierten Route-IDs zu
einer `PluginDefinition`. Server, Aktivierungsbootstrap und Job-Runtime laden
den Descriptor und werten den Browser-Entry-Point nicht aus.

Standard-Content-Plugins ohne eigene Fachseite können ihre vorhandene
Definition als Descriptor verwenden. Plugins mit Fachseiten trennen
`src/descriptor.ts` und den Browser-Entry-Point.

```ts
import type { PluginDefinition } from '@sva/plugin-sdk';

export const pluginNews: PluginDefinition = {
  id: 'news',
  displayName: 'News',
  routes: [],
  navigation: [],
  permissions: [],
  contentTypes: [],
  adminResources: [],
  auditEvents: [],
  translations: {},
};
```

## Manifest- und Katalogvertrag

Jedes publishbare Plugin liefert ein serialisierbares Manifest:

```json
{
  "pluginId": "news",
  "manifestVersion": 1,
  "extensionTier": "feature",
  "tenantActivationPolicy": "optional",
  "version": "0.0.1",
  "sdkVersion": "0.0.1",
  "hostCompatibility": {
    "studioVersionRange": "^0.0.1",
    "requiredCapabilities": ["routing", "navigation", "iam"]
  },
  "entryPoints": {
    "descriptor": "./dist/plugin.js",
    "browser": "./dist/index.js",
    "server": "./dist/server.js"
  }
}
```

Der `server`-Entry ist nur erforderlich, wenn `PluginDescriptor.serverHandlers`
deklariert werden. Er darf nicht aus dem Browser-Entry re-exportiert werden.

Jedes Studio-Modul führt außerdem eine `publiccode.yml` an der Package-Wurzel und
liefert sie im veröffentlichten Package mit. `name` ist der offizielle deutsche
Modulname; `description.en.localisedName` kann den englischen Namen angeben.
Die Modulübersicht liest `description.de/en.shortDescription` zusammen mit dem
Namen beim Build aus dieser Datei. Die technische `pluginId` bleibt für Katalog,
IAM und Routing maßgeblich. In einem eigenen Repository gehört die Datei an die
Repository-Wurzel; dabei muss `url` auf dieses Repository angepasst werden.

Der Host bindet Plugins über `apps/sva-studio-react/plugin-catalog.json` ein. Ein Katalogeintrag enthält nur Aktivierungs- und Quellinformationen; das Manifest wird anschließend aus dem referenzierten Package gelesen.

Beispiel:

```json
[
  {
    "pluginId": "news",
    "sourceType": "workspace",
    "enabled": true,
    "sourceRef": "packages/plugin-news"
  },
  {
    "pluginId": "weather",
    "sourceType": "installed-distribution",
    "enabled": false,
    "sourceRef": "@vendor/plugin-weather",
    "distribution": "studio"
  }
]
```

`enabled: false` hält ein Plugin bewusst außerhalb von Routing, Navigation, IAM und Job-Registrierung. Inkompatible Plugins werden zusätzlich fail-closed verworfen und als Katalogproblem protokolliert.

Für `installed-distribution` und `linked-package` ist `distribution` (`studio` oder `ssf`) erforderlich. Der Build liest nur Einträge des gewählten Profils, verlangt eine direkte App-Dependency auf `sourceRef` und löst `plugin.manifest.json` aus dem installierten Package auf. Aktivierte Browser-, Descriptor-, Server- und Job-Entrypoints müssen als Dateien innerhalb dieses Packages vorliegen. Installierte Job-Entrypoints werden im Studio-Profil nur mit der registrierten Runtime-Anforderung `waste-management.operations` unterstützt; andere Anforderungen werden beim Build abgewiesen. Ein aktiviertes SSF-Paket mit Job-Entrypoint wird abgelehnt, da das SSF-Profil keinen generischen installierten Job-Handler registriert. Die daraus erzeugten Imports speisen die bestehenden Register; ein deaktiviertes Package bleibt im Katalog sichtbar, erzeugt aber keinen Plugin-Chunk. Ein nicht ausgewähltes Package erzeugt ebenfalls keinen Plugin-Chunk. Der Artefakt-Check vergleicht die gewählten aktivierten Packages mit den tatsächlichen Chunks.

## Lokaler Dev-Workflow

Neues oder geändertes Plugin im Workspace:

1. Plugin als `packages/plugin-<feature>/` anlegen.
2. `plugin.manifest.json` am Package-Root anlegen.
3. `src/index.ts` muss das führende `PluginDefinition` exportieren.
4. Plugin in `apps/sva-studio-react/plugin-catalog.json` mit `sourceType: "workspace"` aufnehmen.
5. Studio starten, ohne `apps/sva-studio-react/src/lib/plugins.ts` oder andere Core-Pakete anzupassen.

Lokal verlinktes Plugin außerhalb des Monorepos:

1. Package lokal bauen, sodass `dist/` und `plugin.manifest.json` vorhanden sind.
2. Package als direkte App-Dependency per `pnpm link` oder äquivalent nach `node_modules` verlinken.
3. Katalogeintrag mit `sourceType: "linked-package"`, `sourceRef` als Package-Name und `distribution` ergänzen.
4. Studio neu starten; der Host lädt Manifest und Descriptor-Entry, im Browser
   zusätzlich den Browser-Entry, aus dem verlinkten Package. Die Auflösung
   den im Manifest deklarierten Dateien des verlinkten Packages.
5. `sva-studio-react:build` nimmt den Dateiinhalt der für das gewählte Profil aufgelösten
   installierten und verlinkten Packages als Nx-Runtime-Input in den Cache-Hash auf.
   Die Erfassung überspringt `node_modules` und Punktverzeichnisse. Liegt ein aufgelöster
   Einstiegspunkt in einem Punktverzeichnis wie `.build`, fließen auch die benachbarten
   Module in den Hash ein. Eine Änderung an Manifest oder gebündelten
   Modulen eines verlinkten Packages erzwingt daher einen neuen Build, obwohl Lockfile und
   Katalog unverändert bleiben. Builds ohne verlinkte Packages bleiben cachebar.
   Änderungen an Abhängigkeiten des verlinkten Packages (dessen eigenes `node_modules`,
   etwa verlinkte Geschwisterpakete aus einem anderen Monorepo) gehen nicht in den Hash ein;
   nach solchen Änderungen den Build mit `--skip-nx-cache` ausführen.

## Publish- und Installationsworkflow

Für veröffentlichte Plugins gilt der kanonische Artefaktvertrag:

1. `pnpm nx run <plugin>:build` erzeugt `dist/`.
2. Das NPM-Artefakt enthält mindestens `dist/` und `plugin.manifest.json`.
3. Der Operator nimmt das Package als direkte Dependency der Studio-App auf und installiert es für den Build.
4. Der Operator ergänzt oder ändert den Katalogeintrag mit `sourceType: "installed-distribution"`, `sourceRef` als Paketname und `distribution`.
5. Beim nächsten Build liest der Host zuerst das Manifest und bindet nur gültige Entrypoints des gewählten Profils ein. Die Tenant-Aktivierung bleibt davon getrennt.

Der Publish-/Installationspfad führt keinen unvalidierten Plugin-Code vor dem Manifest-Check aus.

## Kompatibilitätsprüfung und fail-closed Verhalten

Vor der Aktivierung prüft der Host mindestens:

- exakte SDK-Version (`sdkVersion`)
- unterstützte Studio-Version (`hostCompatibility.studioVersionRange`)
- deklarierte Host-Capabilities (`requiredCapabilities`)
- vorhandenen Browser-Entry-Point
- Übereinstimmung zwischen `manifest.pluginId` und exportierter `PluginDefinition.id`

Fehlschläge führen zu stabilen Ablehnungsgründen wie:

- `plugin_incompatible_sdk_version`
- `plugin_incompatible_studio_version`
- `plugin_missing_host_capability`
- `plugin_missing_browser_entry`
- `plugin_module_missing`
- `plugin_module_mismatch`

Ein abgelehntes Plugin erscheint nicht teilweise im Snapshot.

## UI-Boundary

Plugin-Custom-Views sind zulässig, wenn sie die Host-Shell, hostseitige Guards und den Routing-Vertrag respektieren. Wiederverwendbare Studio-UI kommt ausschließlich aus `@sva/studio-ui-react`.

### Design-Pattern für lange Bearbeitungsflächen

Lange Erstellungs- und Bearbeitungsseiten bieten ihre eine fachliche Primäraktion sowohl im Seitenkopf als auch nach der Arbeitsfläche an. Das gilt nicht nur für klassische Inhalte wie News, Events, FAQ, POI, Umfragen oder generische Inhalte, sondern für jede lange Bearbeitungsfläche, beispielsweise Benutzer, Rollenberechtigungen oder Rechtstexte.

Das Pattern ist anzuwenden, wenn mindestens eines dieser Merkmale vorliegt:

- Tabs oder mehrere fachliche Sektionen verteilen die Eingaben.
- Rich-Text-, Medien-, Tabellen- oder Listenbearbeitung macht die Seite lang.
- Die Arbeitsfläche überschreitet typischerweise mehrere Viewport-Höhen.
- Speichern schließt Änderungen aus mehreren Bereichen gemeinsam ab.

Kurze Formulare und Dialoge, bei denen die Abschlusszone ohne Scrollen sichtbar bleibt, benötigen keine doppelte Primäraktion. Tab-spezifische Aktionen werden nicht in dieses Pattern aufgenommen. Die wiederholte Aktion speichert immer die gesamte Bearbeitungsfläche und bleibt deshalb unabhängig vom aktiven Tab.

Für Detailseiten ist `primaryAction` von `StudioDetailPageTemplate` der Standard. Das Template rendert dieselbe Aktion im Kopf und am Seitenende:

```tsx
import { Button, StudioDetailPageTemplate } from '@sva/studio-ui-react';
import React from 'react';

export function ExampleDetailPage() {
  const [isSaving, setIsSaving] = React.useState(false);

  const save = async () => {
    setIsSaving(true);
    try {
      await saveAllSections();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <StudioDetailPageTemplate
      title={pt('editor.title')}
      description={pt('editor.description')}
      primaryAction={
        <Button type="button" disabled={isSaving} onClick={() => void save()}>
          {pt('actions.save')}
        </Button>
      }
    >
      <ExampleEditor />
    </StudioDetailPageTemplate>
  );
}
```

Bei nativen Formularen verweist die Aktion mit `type="submit"` und `form` auf genau dasselbe Formular. Beide sichtbaren Buttons müssen denselben Handler, Lade-/Disabled-Zustand, Berechtigungszustand und dieselbe Beschriftung verwenden. Es darf keine getrennte Kopf- und Fuß-Speicherlogik geben.

Wenn eine Seite das Detailseiten-Template nicht verwenden kann, wird `StudioFormActionBar` explizit vor und nach der langen Arbeitsfläche eingebunden. `position="start"` kennzeichnet den oberen und `position="end"` den unteren Abschlussbereich.

Review-Checkliste:

- Ist die Primäraktion fachlich global und nicht tab-spezifisch?
- Lösen beide Positionen exakt dieselbe Mutation beziehungsweise dasselbe Formular aus?
- Sind Beschriftung, Berechtigung, Lade- und Disabled-Zustand identisch?
- Bleiben Abbrechen, Löschen und andere sekundäre Aktionen bewusst getrennt?
- Prüft mindestens ein UI-Test beide Positionen und eine Ausführung über die untere Aktion?

Erlaubt:

```tsx
import {
  Button,
  Input,
  StudioDetailPageTemplate,
  StudioField,
  StudioFormSummary,
} from '@sva/studio-ui-react';
```

Nicht erlaubt:

```tsx
import { Button } from '../../../apps/sva-studio-react/src/components/ui/button';
```

Fachspezifische Wrapper sind erlaubt, wenn sie Studio-Primitives komponieren und keine eigene visuelle Sprache, keine eigenen Basisvarianten und keine abweichende ARIA-Semantik einführen. Beispiele sind `NewsStatusBadge`, `NewsPublicationField` oder später ein fachlich eingegrenzter `MediaReferencePicker`.

Spezialcontrols wie Rich-Text, Upload, Medienauswahl, Farbe, Icon und Geo-Auswahl werden erst in `@sva/studio-ui-react` aufgenommen, wenn mindestens ein pluginübergreifender Bedarf besteht. Bis dahin bleiben sie schmale fachliche Wrapper.

## Medien-Extension-Points

Plugins binden hostseitig verwaltete Medienreferenzen über den Media-Picker-Vertrag an. Wenn ein externer Fachvertrag eigene Medienfelder vorgibt, bleibt dieses Fachmodell führend; die Medienbibliothek ist Quelle für Auswahl, Upload, persistierbare Delivery-URL und einen initialen Metadaten-Snapshot.

Erlaubt:

- deklarative Picker-Definitionen über `@sva/plugin-sdk`
- gemeinsame Upload-Phasen-, MIME- und Host-Asset-Darstellungshelfer aus `@sva/plugin-sdk`; fachliche Content-Type-Fallbacks und Mainserver-Mapper bleiben im jeweiligen Plugin
- UI-Bindings über `ContentMediaUsageBlock` und `StudioMediaPickerOverlay` aus `@sva/studio-ui-react`
- hostseitige Referenzverwaltung über die Media-HTTP-Fassade

Alle Content-Medienblöcke verwenden genau einen primären Einstieg mit der Beschriftung „Medium hinzufügen“. Dieser öffnet den gemeinsamen Picker im aktiven Upload-Modus. Im Picker ist „Medium hochladen“ die primäre Aktion, „Medium aus der Bibliothek hinzufügen“ die sekundäre Aktion und „Medium per Link hinzufügen“ ein tertiärer Textlink. Plugins dürfen daneben keine parallelen Direktaktionen für Upload, Bibliothek oder Linkeingabe rendern.

Stellenanzeigen, Baustellen und Gutscheine verwenden `useContentMediaPicker` und `ContentMediaPickerOverlay` aus `@sva/studio-ui-react` für Bibliothek, Metadaten und Upload. Die Plugins bilden das Auswahlergebnis auf ihren Fachvertrag ab. Die Mainserver-Routen aktivieren neue Medien nach bestätigtem Fach-Write und gleichen die betroffenen Galerie-Referenzen in derselben Transaktion ab.

Nach der Migration auf diesen gemeinsamen Flow dürfen frühere pluginlokale Upload-Hooks, Bibliotheksdialoge, Bildlisten oder Preview-Komponenten nicht als unverbundene Parallelimplementierung verbleiben. Pluginlokal bleiben nur fachlich abweichende Adapter, Validierung und Persistenzsemantik.

Nicht erlaubt:

- direkte MinIO-/S3-Clients im Plugin
- Bucket-Namen, Object-Keys, ETags oder presigned URLs als Plugin-Vertrag
- direkte Importe aus `@sva/auth-runtime` oder anderen Host-Storage-Interna
- neue URL-basierte Storage-Artefakte als führendes Persistenzmodell

Plugins mit Host-Medienreferenzen deklarieren Rollen, Medientypen und optional Preset-Anforderungen, erhalten aber keine technischen Storage-Details zurück. Für geordnete Bildlisten gilt:

- Ein typsicherer Adapter übersetzt das Fachmodell in `ContentMediaUsage` und zurück. Nicht im gemeinsamen Block bearbeitete sowie unbekannte Felder müssen den Roundtrip unverändert überstehen.
- `uiId` bleibt bei Umsortierung stabil; `assetId` ist optional. Manuelle URLs erzeugen keine erfundene Assetreferenz.
- `persistentUrl` ist der fachlich speicherbare Content-Snapshot, `previewUrl` bleibt transient. Für Medienbibliotheksassets und aufgelöste Uploads muss `persistentUrl` eine dauerhafte HTTPS-URL sein. Eine redaktionell manuell eingegebene HTTP-Bild-URL darf dagegen nach erfolgloser HTTPS-Bildprobe mit sichtbarer Mixed-Content-Warnung gespeichert werden. Presigned, `blob:`-, zugangsdatenhaltige oder ablaufende URLs dürfen in keinem Fall persistiert werden.
- Die gemeinsame Rolle lautet `gallery_item`; `sortOrder` wird nach jeder Änderung lückenlos aus der sichtbaren Reihenfolge abgeleitet.
- Neu ausgewählte Dateien werden als `localDraft` in `ContentMediaUsage` gehalten. Das Plugin darf bei Auswahl weder `uploadHostMediaFile` aufrufen noch ein technisches Asset erfinden.
- Beim Speichern übergibt das Plugin `contentMediaUsagesToLocalDrafts(...)` an `saveContentWithHostMediaReferences(...)` und baut seinen Fachpayload im `saveContent(draftResolutions)`-Callback mit `resolveContentMediaUsageDrafts(...)` neu. Nur so gelangen finale HTTPS-URLs hochgeladener Assets in den Fachvertrag; bereits vorhandene manuelle HTTP-/HTTPS-Snapshots bleiben davon getrennt.
- Ein Retry nach bestätigtem Fach-Write wiederholt nur Markierung und Commit der Content-Save-Operation. Plugins implementieren weder eigenen Cleanup noch einen Aufruf von `media.delete`.
- Die UI zeigt fehlende, zusätzliche oder nicht auflösbare Referenzen an, verändert sie beim Laden aber nicht stillschweigend.

Beispielhaft verwendet:

- News, Events, POI, Generic Items, Projects und Cockpit Cards: `gallery_item` für den gemeinsamen Kernbildblock; der jeweilige Mainserver-/Fach-Snapshot bleibt zusätzlich führend.

GenericItem-basierte Plugins dürfen kein Root-Feld `teaser` voraussetzen. Eine separate redaktionelle Einleitung wird als `contentBlocks[index].intro` modelliert; Fachtypen ohne Einleitung speichern ausschließlich ihren festgelegten `body`. Für Featured Projects teilen sich `Description` und `FullText` den ersten Block als `intro` beziehungsweise `body`, ohne Legacy-Fallback auf historische Top-Level-Werte.

Auch News-Plugins modellieren Einleitung und Haupttext ausschließlich als `contentBlocks[index].intro` und `contentBlocks[index].body`. Textkopien in `payload.teaser` oder `payload.body` sind nicht zulässig und werden beim Lesen nicht übernommen.

## Vertragselemente

### `routes`

- Enthält die plugin-eigenen Seiten
- Der Host übernimmt die tatsächliche Guard-Anwendung
- Plugins deklarieren nur die fachliche Anforderung über `guard`
- Produktive Fachplugins verwenden plugin-spezifische Guards aus `permissions`, zum Beispiel `news.read`

Legacy-Guards aus dem generischen Content-Vertrag sind nur noch für hosteigene oder historische Core-Content-Pfade zulässig. Produktive Fachplugins dürfen keine `content.*`-Guards mehr deklarieren.

### `permissions`

- Beschreibt die autorisierbaren Rechte, die ein Plugin fachlich bereitstellt
- Permission-IDs verwenden das Format `<pluginId>.<actionName>`
- Der Namespace muss exakt der `PluginDefinition.id` entsprechen
- Reservierte Namespaces wie `content`, `iam`, `admin`, `core`, `system` und `platform` sind für Plugins gesperrt
- Routen, Navigation und Actions dürfen nur eigene, registrierte Permission-IDs referenzieren
- `requiredAction` bleibt der kanonische Mapping-Pfad; Action-ID und Permission-ID dürfen identisch sein

Beispiel:

```ts
import { definePluginPermissions, type PluginDefinition } from '@sva/plugin-sdk';

const newsPermissions = definePluginPermissions('news', [
  { id: 'news.read', titleKey: 'news.permissions.read' },
  { id: 'news.create', titleKey: 'news.permissions.create' },
  { id: 'news.update', titleKey: 'news.permissions.update' },
  { id: 'news.delete', titleKey: 'news.permissions.delete' },
]);

export const pluginNews: PluginDefinition = {
  id: 'news',
  displayName: 'News',
  permissions: newsPermissions,
  routes: [{ id: 'news.list', path: '/plugins/news', guard: 'news.read', component: NewsListPage }],
  navigation: [
    {
      id: 'news.navigation',
      to: '/plugins/news',
      titleKey: 'news.navigation.title',
      requiredAction: 'news.read',
    },
  ],
  translations: {},
};
```

### `navigation`

- Navigationspunkte werden deklarativ beschrieben
- Der sichtbare Text kommt immer über `titleKey`
- Die Shell ordnet den Punkt über `section` in bestehende Bereiche ein

### `contentTypes`

- Beschreibt die fachlichen Inhaltstypen, die das Plugin im UI repräsentiert
- Die serverseitige Validierung bleibt davon getrennt und muss im jeweiligen Server-Package registriert werden
- Plugin-`contentType`s müssen fully-qualified im Format `<pluginId>.<name>` definiert werden
- Der Namespace muss der `PluginDefinition.id` entsprechen
- Core-Typen wie `generic` und `legal` bleiben Host-Identifier und werden nicht von Plugins registriert

#### Geltungsbereiche für Inhaltsrechte

Ein Plugin kann keinen, einen oder mehrere Studio-Inhaltstypen anmelden. Für jeden Typ beschreibt `studioContentType` den Lesezugang mit `requiredReadAction` und `detailPath`. Für einen schreibgeschützten Typ genügt dieser Zugang. Ergänze `requiredCreateAction` zusammen mit `createPath`, bei Bearbeitung `requiredUpdateAction` und bei Löschung `requiredDeleteAction`. Die Aktionen müssen im eigenen Namensraum als Berechtigungen registriert sein. Der Standardhelfer deklariert alle vier Aktionen. Einzellöschung setzt keinen Sammelhandler voraus.

Beim Anlegen prüft der Host das Create-Recht und die geltende Autorenrichtlinie. Create hat keine Scope-Auswahl. Bei bestehenden Inhalten prüft IAM den Datensatz anhand der gespeicherten technischen Eigentümerschaft beziehungsweise der bestätigten DataProvider-Bindung. Wer einen Inhalt angelegt hat, ist dadurch allein noch kein Eigentümer. Ein Wechsel der aktiven Organisation überträgt keinen Inhalt.

Für Read, Update und Delete ermittelt [IAM](../../openspec/specs/iam-access-control/spec.md) den wirksamen Scope je Aktion innerhalb der aktuellen Instanz. Für lokale Inhalte gilt folgende Zuordnung.

| Scope          | Ohne aktive Organisation                      | Mit aktiver Organisation                     |
| -------------- | --------------------------------------------- | -------------------------------------------- |
| `own`          | Persönliches Eigentum des Kontos              | Persönliches Eigentum des Kontos             |
| `organization` | Wie `own`                                     | Zusätzlich Eigentum der aktiven Organisation |
| `all`          | Alle Datensätze im Geltungsbereich der Aktion | Unverändert instanzweit                      |

Für den [aktiven Kontext](../../openspec/specs/iam-organizations/spec.md) zählt die serverseitig bestätigte Organisation der Session. Weitere Mitgliedschaften erweitern den Scope nicht. Eine Person mit `system_admin` kann im persönlichen Kontext arbeiten. Für sie und ein reguläres Konto mit denselben effektiven Rechten gelten dieselben Prüfungen. Auch bei `all` bleiben Modulaktivierung, Instanzgrenze, weitere erforderliche Aktionen und die Autorisierung externer Systeme wirksam.

Nutze in der UI die vom Host gelieferten Befugnisse je Datensatz. Prüfe serverseitig für Liste, Detailansicht und direkte API-Aufrufe die jeweils erforderlichen Rechte am tatsächlichen Ziel. Ein gemeinsamer Handler darf Aufrufe ohne `activeOrganizationId` nicht pauschal ablehnen. Wenn eine Aktion ausdrücklich im Namen einer Organisation erfolgt, prüfe dafür den vertraglich geforderten Kontext. Zeige fehlende Berechtigungen oder einen fehlenden Kontext getrennt von leeren Daten und technischen Fehlern an.

Eine Abweichung vom gemeinsamen Modell erfordert eine begründete und getestete Vertragsänderung. Der [Katalogtest](../../apps/sva-studio-react/src/lib/plugin-catalog.server.test.ts) prüft die registrierten Typen. Die tatsächliche Autorisierung wird unter QS-05 geprüft.

### `adminResources`

- Plugin-beigestellte Admin-Ressourcen verwenden eine `resourceId` im Format `<pluginId>.<name>`
- `resourceId` und `basePath` bleiben global kollisionsfrei
- Host-Ressourcen wie `content` bleiben unverändert und fallen nicht unter die Plugin-Namespace-Pflicht

#### Teilnahme an der Host-Inhaltsliste (`contentUi.hostContentList`)

Ein Content-Plugin legt in `contentUi.hostContentList` fest, wie sein Inhaltstyp in der Host-Inhaltsliste (`/admin/content?type=<contentType>`) erscheint. Mit `createStandardContentPluginContribution(...)` wird das Feld über die Option `hostContentList` gesetzt.

- `searchParams`: Suchparameter, die die Host-Liste behält, solange der Typ gewählt ist. Jeder Eintrag nennt `param`, optional `format` (`text`, `lowercase` oder `numeric-id`, Standard `text`) und optional erlaubte `values`.
- `usePluginListView`: Die Host-Liste zeigt statt ihrer Tabelle die Listenansicht des Plugins (`contentUi.bindings.list`). Ohne diese Bindung lehnt das SDK die Deklaration ab.
- `dataSource: 'host-projection'` übergibt der Fachansicht die berechtigten Zeilen und Angaben zur Seiteneinteilung als `contentList`. Studio zeigt den Abgleichstatus an. Die Fachansicht rendert ihre Spalten, Filter und Seitennavigation. Die Option setzt `usePluginListView: true` voraus.

Bei gebundenen Projekten verwendet die Host-Liste die lokale Editor-ID für die Zusammenführung vor Zählung und Seiteneinteilung. Liegen sowohl der lokale Kern als auch die berechtigte Mainserver-Zeile vor, liefert die Liste die Mainserver-Zeile mit ihrer eigenen Zugangsinformation. Die Leserechte werden vor dieser Zusammenführung geprüft.

Das SDK prüft die Deklaration beim Registrieren:

- Reservierte Parameter der Host-Liste (`type`, `q`, `status`, `page`, `sort` usw.) sind nicht erlaubt.
- Parameternamen dürfen nicht doppelt vorkommen.
- `values` müssen eindeutig sein und zum Format passen. Bei `lowercase` werden sie kleingeschrieben angegeben, bei `numeric-id` bestehen sie nur aus Ziffern.
- Pro Inhaltstyp ist nur eine Deklaration erlaubt.

Beispiel aus dem Gutschein-Plugin:

```ts
hostContentList: { searchParams: [{ param: 'poiId', format: 'numeric-id' }] },
```

Filtert der Host eine Projektionsspalte nach einem dieser Parameter, muss seine Binding-Tabelle (`mainserver-content-bindings.ts`) denselben Parameter mit demselben Format führen. Die Registry-Prüfung beim Start schlägt sonst mit `mainserver_content_binding_payload_filter_mismatch` fehl.

Die dedizierte Fachroute und der Typfilter verwenden dieselbe Host-Routenbindung. Bei Mainserver-Typen lehnt Studio eine eigene Listenansicht oder Listenroute ohne `dataSource: 'host-projection'` ab. Registriere mit dem Typ die Fachleseaktion, etwa `jobs.read` für `jobs.job`. Der Host entscheidet anhand der bestätigten Inhaberschaft und des wirksamen IAM-Scopes. Im automatischen Modus werden die persönlichen und organisatorischen Sichten des aktiven Kontexts zusammengeführt. Bei einer fehlgeschlagenen Teilsicht bleibt die autorisierte Anzeige verfügbar, und der Trefferstand ist vorläufig.

Die Jobs-Ansicht liest die Anstellungsart aus der Host-Projektion und übergibt den URL-Filter `employmentType` aus ihrer typisierten Listenregistrierung. Der Host wendet den Filter vor der Seiteneinteilung an. Der [Registrierungstest](../../apps/sva-studio-react/src/lib/mainserver-content-registry.server.test.ts) prüft Fachleserecht und Host-Bindung. Neue registrierte Typen nimmt die [Host-Matrix](../../apps/sva-studio-react/src/lib/iam-content-list-projection-read-title-order.server.test.ts) in die Scope-Prüfung auf. Eigene Listenrouten und erlaubte oder gesperrte Direktaufrufe gehören in die bestehenden Routen- und Detailtests. Beim Ablösen eines Collection-GETs den Handler und seine entbehrlichen Aufrufer entfernen und die Ablehnung der Methode am Dispatcher prüfen. [Routenbindungstest](../../apps/sva-studio-react/src/routing/app-route-bindings.test.tsx)

### `auditEvents`

- Plugin-spezifische Audit-Event-Typen verwenden das Format `<pluginId>.<eventName>`
- Plugins dürfen nur Audit-Events im eigenen Namespace deklarieren
- Bestehende hosteigene Audit-Event-Typen bleiben unverändert

### `translations`

- Plugin-Ressourcen werden pro Locale im Plugin mitgeliefert
- Schlüssel folgen der Konvention `<pluginId>.*`
- Plugin-Komponenten verwenden `usePluginTranslation(pluginId)`

## Host-Integration

Die App liest den Katalog, lädt Manifeste und Module abhängig vom `sourceType` und erzeugt daraus genau einen validierten Snapshot für:

- Plugin-Registry
- Plugin-Routen
- Plugin-Navigation
- Plugin-Content-Typen
- gemergte i18n-Ressourcen
- Job-, Import- und IAM-Registries

Plugins registrieren sich weiterhin nicht selbst zur Laufzeit. Die Aktivierung bleibt hostowned.

### Serverseitige Plugin-Handler

Ein Serverbeitrag besteht aus zwei getrennten Teilen:

1. `PluginDefinition.serverHandlers` deklariert ID, exakten API-Pfad, Methode,
   Action und vollständige Plattform- oder Tenant-Zugriffsanforderung.
2. Der Manifest-`server`-Entry exportiert `createPluginServerHandlers` und bindet
   jede deklarierte ID genau einmal an ausführbaren Code.

```ts
import type { PluginServerHandlerModuleFactory } from '@sva/plugin-sdk';

export const createPluginServerHandlers: PluginServerHandlerModuleFactory = () => ({
  'weather.read-configuration': async ({ actor, request }) => {
    const url = new URL(request.url);
    return Response.json({ actorId: actor.id, locale: url.searchParams.get('locale') });
  },
});
```

Der Host lehnt fehlende und unbekannte Handler beim Bootstrap ab. Er prüft vor
der Ausführung Pfad und Methode sowie Authentifizierung, Root-Host und
Plattformrolle beziehungsweise Tenant-Aktivierung und namespaced Permissions.
Der Handler erhält nur den daraus erzeugten Execution-Context und implementiert
keinen eigenen Scope- oder Session-Resolver.

## Routing

Empfohlene Pfadkonvention:

- Liste: `/plugins/<plugin-id>`
- Neu-Anlage: `/plugins/<plugin-id>/new`
- Detail/Bearbeitung: `/plugins/<plugin-id>/$id`

Der Host setzt `document.title`, Breadcrumbs und Fokus-Management konsistent für Plugin-Routen um. Plugins sollen ihre Seiten mit einer klaren Heading-Hierarchie beginnen.

## Content-Typen

Wenn ein Plugin einen spezialisierten `contentType` nutzt:

1. UI-seitig im Plugin `contentTypes` deklarieren.
2. Serverseitig im generischen Content-Write-Pfad ein Payload-Schema registrieren.
3. Bei HTML-Feldern serverseitig sanitizen.
4. Rechte weiter über die bestehenden Core-Aktionen anwenden.

Das News-Plugin ist die Referenz dafür und verwendet dafür den kanonischen Typ `news.article`.

Fachplugins dürfen ihre UI und clientseitige Validierung im Plugin halten, Persistenzgrenzen bleiben aber hostgeführt. Wenn ein Plugin Daten aus einem externen Fachdienst benötigt, stellt der Host eine schmale HTTP- oder SDK-Fassade bereit. Das Plugin importiert dabei keine App-Module, keine serverseitigen Auth-Runtime-Module und keine serverseitigen Fachadapter.

Das News-Plugin nutzt dieses Muster für Mainserver-News:

- UI, Routen, Aktionen und Übersetzungen liegen in `@sva/plugin-news`.
- Datenzugriff läuft über `/api/v1/mainserver/news`.
- `createMainserverItemClient(...)` aus `@sva/plugin-sdk` übernimmt Detailzugriffe, Mutationen und Kontextbindung. `createMainserverCrudClient(...)` ergänzt die Listenschnittstelle für Verbraucher mit eigener Mainserver-Collection.
- Die App-Fassade prüft Session, Instanzkontext und lokale Content-Primitive.
- `@sva/sva-mainserver/server` kapselt OAuth2, GraphQL und Mapping.
- Das News-Modell nutzt dedizierte Mainserver-Felder; `contentBlocks` sind der führende Langinhalt.
- Legacy-`payload` wird nur beim Lesen alter Datensätze in Editorfelder überführt und bei Create/Update nicht geschrieben.
- Lokale Altinhalte werden nicht als produktiver Fallback gelesen.

Events und POI verwenden dasselbe Muster als getrennte Fachplugins:

- `@sva/plugin-events` registriert Namespace `events`, Routen unter `/plugins/events` und den Content-Type `events.event-record`.
- `@sva/plugin-poi` registriert Namespace `poi`, Routen unter `/plugins/poi` und den Content-Type `poi.point-of-interest`.
- Events sprechen `/api/v1/mainserver/events`; POI sprechen `/api/v1/mainserver/poi`.
- Wiederholte Standard-Metadaten und HTTP-Basislogik sollen auch hier über `@sva/plugin-sdk` zentralisiert werden, nicht über Plugin-Querimporte.
- Eine Event-zu-POI-Auswahl läuft über die POI-Fassade des Hosts. Das Events-Plugin importiert das POI-Plugin nicht.
- Delete nutzt in Phase 1 `destroyRecord` mit den Mainserver-Record-Types `EventRecord` und `PointOfInterest`.

## Verbindlicher History-Vertrag

Jede Plugin-Definition klassifiziert ihre Inhaltshistorie über `contentHistory`. `createStandardContentPluginDefinition(...)` setzt für redaktionelle Standardinhalte automatisch `{ mode: 'host', coverage: 'studio_mutations' }`. Manuelle Contributions müssen eine der folgenden Klassifikationen angeben:

- `host`: Der Host persistiert und autorisiert die Studio-Mutationshistorie. Das Plugin lädt sie mit `fetchIamContentHistory(...)` und rendert `StudioContentHistory`. Mit `translate={pt}` verwendet die Komponente die üblichen `history.*`-Schlüssel des Plugin-Editors. `labels`, `formatAction`, `formatDate` und `formatError` können fachliche Abweichungen abbilden. Die Datumsanzeige verwendet standardmäßig die Editor-Zeitzone.
- `domain`: Eine fachliche Historie bleibt im Plugin bestehen und erfüllt dieselben Rechte-, Scope-, Herkunfts-, Fehler- und Accessibility-Invarianten. Der stabile Grundcode lautet `domain_history`.
- `none`: Die Contribution besitzt keine veränderbaren redaktionellen Datensätze. Zulässige Grundcodes sind `no_editorial_records`, `infrastructure_only` und `selection_values_only`.

Die Registry lehnt redaktionell bearbeitbare Contributions ohne `host`-Binding mit einem stabilen Diagnosecode ab. Eine UI ohne History-Tab ist daher keine zulässige implizite Ausnahme.

Aktueller Registry-Snapshot:

- Host-History: News, Events, POI, Generic Items, FAQ, Cockpit Cards, Projekte und Umfragen.
- Fachhistory: Waste Management.
- Keine Inhaltshistorie: Kategorien (`selection_values_only`).

Die Host-History zeigt ausschließlich erfolgreiche Mutationen, die über das Studio ausgelöst wurden. Bei Mainserver-Inhalten wird die Provider-Identität nach erfolgreicher Mutation an einen lokalen History-Core gebunden; `mutation_ref` macht Wiederholungen idempotent. Änderungen außerhalb des Studios sind nicht vollständig abgedeckt und müssen in der UI entsprechend gekennzeichnet werden. Lesen erfolgt immer über `content.readHistory` im Instance- und Ownership-Scope. `snapshot_json` wird nicht an Plugin-UIs ausgegeben; Diff und Wiederherstellung gehören nicht zu diesem Vertrag.

## i18n

- Keine harten UI-Strings
- Navigation, CTA, Fehlertexte und Statusmeldungen immer als Übersetzungsschlüssel
- Plugin-Komponenten verwenden `usePluginTranslation('<pluginId>')`

Beispiel:

```ts
const pt = usePluginTranslation('news');
pt('navigation.title');
pt('messages.saveError');
```

## Accessibility

Plugins müssen die bestehenden Projektregeln aus `DEVELOPMENT_RULES.md` einhalten:

- programmatische Labels
- Pflichtfelder mit `required`
- feldbezogene Fehlertexte per `aria-describedby`
- Statusfeedback über `role="status"` oder `aria-live`
- vollständige Tastaturbedienbarkeit

## Tests

Mindestumfang für neue Plugins:

- Unit-Tests für den Plugin-Vertrag und kritische UI-Flows
- Type-Tests für öffentliche Exporte
- Host-Integrationstests für Navigation und Guards
- bei serverseitigen Erweiterungen zusätzliche API-/Mutations-Tests

Zusätzlich gilt:

- `pnpm nx run <plugin>:test:unit`
- `pnpm check:plugin-ui-boundary`
- `pnpm test:types`
- `pnpm lint`

Vor einem Push bevorzugt:

- `pnpm test:pr`

## Qualitätsvertrag für Studio-Plugins

**Status:** vom Nutzer freigegeben; technische Einführung und Nachweise laufen im [OpenSpec-Change](../../openspec/changes/define-plugin-quality-assurance/proposal.md). Bestehende verbindliche Studio-Regeln gelten weiterhin; dieser Vertrag senkt keine bestehende Anforderung ab. Remote-Gates und Musterfreigabe gelten erst mit ihrer tatsächlichen Verifikation.

Die Herkunft des Plugins – Workspace oder separates Repository – darf das Qualitätsziel nicht verändern. Ein eigenes Repository trennt Ownership, Versionierung und Veröffentlichung; die Laufzeitintegration bleibt ein Vertrag mit dem Studio-Core. Als erste Referenz dient `smart-village-solutions/sva-studio_plugin-application-overview`. Bis alle anwendbaren Nachweise vorliegen, ist es **Musterkandidat**, keine abgenommene Musterlösung.

### QS-01: Eigenständiger und reproduzierbarer Nachweis

- Jedes Plugin besitzt deklarierte Toolchain, Lockfile und dokumentierte Befehle für Build, Types, Lint, Unit und Coverage. Externe Plugins benötigen dafür keinen künstlichen Nx-Workspace.
- Ein sauberer Runner außerhalb des Studio-Verzeichnisbaums kann die Prüfungen mit explizit bereitgestellten öffentlichen SDK-/UI-/Peer-Paketen ausführen. Werkzeuge und Laufzeitpakete dürfen nicht zufällig aus Elternverzeichnissen oder Entwickler-Caches kommen.
- Abhängigkeiten und Prüfeingaben sind unveränderlich identifiziert. Lokale `link:`-/`workspace:`-Entwicklung und bewegliche Branch-Referenzen sind kein Release- oder CI-Reproduzierbarkeitsnachweis. Im veröffentlichten externen Plugin dürfen keine lokalen Entwicklungslinks verbleiben.
- Jeder Nachweis ist einem konkreten Plugin-Commit, Policy-/Toolchain-Stand und, bei Host-Tests, dem konkreten Studio-/SDK-/UI-Stand zugeordnet. Fehlende oder veraltete Evidenz gilt nicht als bestanden.

### QS-02: Gleiche statische Qualität und Architekturgrenzen

- TypeScript-Strictness, Lint-, Komplexitäts-, Dependency-/Security- und Dokumentationsregeln entsprechen den anwendbaren Studio-Regeln. Prüfungen erfassen den kompletten produktiven Plugin-Code und öffentliche Exporte, nicht nur monorepoübliche Pfade.
- Es gelten die bestehenden Standard-/Advanced-Path-Regeln: öffentliche SDK-/UI-Verträge, eigene Action-Namespaces, getrennte Browser-/Server-Entries, keine privaten Host-Imports und keine duplizierten Basis-Controls. Ein fehlender Treffer eines `packages/plugin-*`-Globs ist keine erfolgreiche Boundary-Prüfung.
- Komplexität wird nach der identifizierten Studio-Policy bewertet. Aktuelle zentrale Defaultwerte sind 260 Dateizeilen, 80 Funktionszeilen, zyklomatische Komplexität 15 und 12 öffentliche Exporte; Zählung, Klassifizierung, Hotspots und Ticket-Ausnahmen bestimmen die bestehenden Prüfer. Keine ad hoc erfundene zweite Metrik im Plugin.
- Neue Dependency-/Security-Befunde sind nach der vorhandenen Security-Governance zu bewerten und relevante Blocker zu beheben. Neue Ausnahmen, Exclusions oder Baselines benötigen begründete Prüfung und dürfen keine ungelösten Befunde verstecken.

### QS-03: Verhalten, Coverage und New Code

- Neue oder geänderte Fachlogik, Validierung und kritische UI-/Server-Flows erhalten aussagekräftige Vitest-Tests. Negativfälle und Fehlerzustände gehören zur betreffenden Invariante; reine Implementierungsspiegel und die Testanzahl allein sind kein Qualitätsbeleg.
- Für neue Plugins gelten mindestens **85 % je Lines, Statements, Functions und Branches**. Höhere vereinbarte Projekt-/Hotspot-Floors bleiben bestehen. Bestehende niedrigere Brownfield-Floors sind keine Erlaubnis, neue externe Plugins niedriger anzusetzen.
- Zusätzlich gelten die Studio-Regeln für New Code und Regression gegenüber der überprüften Baseline: derzeit 85 % New Code nach dem bestehenden LCOV-/Diff-Verfahren sowie höchstens 0,5 Prozentpunkte zulässiger Drop laut Coverage-Policy. Eine feste Gesamtquote ersetzt diese Prüfungen nicht.
- Alle produktiven Dateien und relevanten öffentlichen Entrypoints werden erfasst. Quellen, veränderte Dateien und Coverage-Berichte dürfen nicht wegen ihres externen Repository-Pfads stillschweigend aus der Bewertung verschwinden. Fehlende Berichte scheitern geschlossen.

### QS-04: UI, Übersetzungen und zugängliche Bedienung

Bei UI-Beiträgen sind Studio-Designsystem, unterstützte Sprachen und der Projektstandard WCAG 2.1 AA maßgeblich. Zu prüfen sind Labels und Fehlermeldungen, Tastatur/Fokus, responsive Ansicht, Light/Dark, Sprachwechsel/Fallback sowie Lade-, Leer-, Fehler-, Konflikt- und Read-only-Zustände, soweit der Verbraucher diese hat.

Automatische UI-/Accessibility-Tests werden um eine gezielte manuelle Prüfung kritischer Interaktionsmuster ergänzt, insbesondere bei neuen Auswahl-, Dialog- oder Navigationsmustern. Axe und Screenshots ersetzen keine vollständige manuelle oder fachliche Abnahme. Für unveränderte UI in reinen Dokumentationsänderungen ist kein künstlicher neuer kompletter Browserlauf erforderlich. Der Nachweis macht den tatsächlich geprüften Umfang und seine Grenzen sichtbar.

### QS-05: Server-, Sicherheits- und Dateninvarianten

- Serverseitige Beiträge prüfen veröffentlichte Node-Entries ohne Browser-Runtime; relative Runtime-Imports und deklarierte Dependencies erfüllen den Studio-Serververtrag. Keine Instanziierung von React-/DOM-Code als Voraussetzung eines Serverimports.
- Jede Mutation wird serverseitig autorisiert und validiert; Namespace, Instanzbindung, Modulaktivierung, Rechte und gegebenenfalls CSRF werden auch über direkte API-Aufrufe geprüft. Browser-Guards oder gemockte Host-Kontexte sind dafür kein Ersatz.
- Prüfe bei Inhaltsrechten die [Scope-Fälle](#geltungsbereiche-für-inhaltsrechte) in UI und API. Teste `all` ohne Organisationsmitgliedschaft mit einem Fachkonto und separat mit `system_admin`. Ein fremder Organisationsdatensatz derselben Instanz muss bei den erforderlichen `all`-Rechten bearbeitbar sein. Mit `organization` ist derselbe Zugriff nur bei passender aktiver Organisation zulässig. Prüfe auch persönliches Eigentum ohne aktive Organisation, fehlendes Schreibrecht und den Zugriff auf eine fremde Instanz.
- Tenant-Daten erfordern positive und negative Isolationstests, Rechteentzug und relevante Kontextwechsel. Persistente Änderungen erfordern echte disposable Datenbanktests für Readback, konkurrierende Revisionen und Transaktionsfehler. Ein Auditfehler muss im tatsächlichen Host-Speicherpfad die betreffende Änderung zurückrollen.
- Fehler müssen unterscheidbar und betrieblich nachvollziehbar sein; keine Geheimnisse, Zugangsdaten oder unnötige PII in Artefakten, Logs oder URLs. Audit, Logging und Error-Handling verwenden die bestehenden öffentlichen Host-Verträge.
- Migration, Deaktivierung, Reaktivierung und Rücknahme erhalten einen konkreten Datenhaltungsvertrag; Moduldeaktivierung darf keine stillschweigende Datenlöschung auslösen.
- Jobs, Imports oder Exports benötigen zusätzlich ihre tatsächlich genutzten Abbruch-, Retry-/Idempotenz-, Fortschritts- und Fehlergrenzen. Plugins ohne solche Beiträge müssen keine nicht vorhandenen Jobs nachbauen.

### QS-06: Echte Plugin-/Host-Kompatibilität

- Das gepackte Kandidatenartefakt wird in einem frischen Consumer installiert und über dieselben Manifest-/Katalog-/Entrypoints wie ein normales installiertes Paket in echtem Studio geladen. Source-Aliase, private Host-Imports und lokale Symlinks sind kein Freigabenachweis.
- Die deklarierten SDK-/UI-/Host-Versionen müssen den tatsächlich benötigten Vertrag eindeutig bestimmen. Unveröffentlichte Kandidaten sind nur mit festem Commit und Artefaktidentität zulässig; gleich benannte, aber inhaltlich andere `0.0.1`-Pakete sind kein eindeutiger Vertrag.
- Die relevante Kompatibilitätsmatrix deckt die deklarierte Untergrenze und den aktuellen freigegebenen Stand ab; bei Änderung öffentlicher Host-Verträge zusätzlich den Kandidaten. Keine unbegrenzte Kombination aller Versionen/Betriebssysteme verlangen.
- Soweit anwendbar: Laden der Beiträge, Aktivierung/Deaktivierung, unbekanntes/inkompatibles Paket, anonyme und fremde Kontexte, benötigte Rechte, direkte API sowie Abwesenheit des optionalen Pakets prüfen. Ohne optionales Paket muss der Host einen belegten zulässigen Build-/Startzustand erreichen; private starre Abhängigkeiten zählen als Befund.
- Plugin-Änderungen, relevante Studio-/SDK-/UI-Vertragsänderungen und die Übernahme einer Plugin-Version in Studio lösen die jeweiligen Nachweise aus. Eine Änderung im Core darf nicht unbemerkt bleiben, nur weil im Plugin-Repository kein Commit entstanden ist.

### QS-07: Geprüftes Artefakt und kontrollierte Veröffentlichung

Die Freigabe nennt Plugin-SHA, Paketname/-version, Digest, Host-/SDK-/UI-Stand und Gate-/Review-Ergebnisse. Manifest, Exports, Lizenz, Paketinhalt und alle installierbaren Laufzeit-Abhängigkeiten sind geprüft; Dev-Abhängigkeiten dürfen echte Runtime-Dependencies nicht verdecken. React bleibt eine vom Consumer bereitgestellte Laufzeitinstanz.

Genau das geprüfte Paket wird veröffentlicht beziehungsweise in Studio übernommen. Ein erneutes Packen oder Austauschen von Bytes nach den Tests verwirft den Artefaktnachweis, sofern Identität nicht belegt ist. Registry-Veröffentlichung, Änderung der Studio-Dependency, Tenant-Aktivierung und Rollout sind getrennte Schritte. Für Studio bleibt der vorhandene kanonische Rollout-Prozess maßgeblich.

### QS-08: Verbindliche CI-, Review- und Merge-Evidenz

- Relevante Plugin-Änderungen benötigen erfolgreiche automatische Pflichtprüfungen am exakten finalen HEAD. Required Checks/Rulesets müssen diese Ergebnisse wirksam schützen. Lokale Testläufe sind Shift-left-Evidenz und ersetzen diesen Nachweis nicht.
- Ausgelassene, abgebrochene, unbekannte, falsch zugeordnete oder veraltete Pflichtprüfungen dürfen nicht als grüner Gesamtzustand interpretiert werden. Dokumentationsänderungen dürfen einen nachvollziehbar anderen Prüfumfang haben; wesentliche Code-, Workflow-, Dependency- und Policy-Änderungen dürfen nicht unter einem Docs-Filter verschwinden.
- Codecov-/Sonar-Ergebnisse werden entsprechend `DEVELOPMENT_RULES.md` geprüft und bewertet. Interne Coverage-/New-Code-/Komplexitäts-Gates bleiben verbindlich. Ein nicht angebundener Dienst ist kein positiver Qualitätsnachweis; rote Befunde oder Ausnahmen erhalten Ursache, Risiko und die bestehende erforderliche Freigabe.
- Reviews folgen der vorhandenen Trigger-Matrix, insbesondere Testqualität, i18n/Content, UX/Accessibility und bei entsprechenden Grenzen Security/Assurance. Kein eigenes kopiertes Agentensystem je Plugin anlegen.
- Untrusted PR-/Fork-Code erhält keine Release- oder Organisationsgeheimnisse. Vertrauensgrenzen und Berechtigungen von Tests, Analyse und Veröffentlichung bleiben getrennt. Keine allgemeinen automatischen Retries für deterministische Test-/Policy-Fehler; E2E-/Integrations-Evidenz nicht durch unsichere Cache-Wiederverwendung ersetzen.

### Externe Paketupdates in Studio

Externe Updates benötigen einen Studio-PR mit exakt gepinntem Paket und
erfolgreichem Plugin-QS-Lauf für dieselben Paketbytes. Im Katalog gibt
`releaseRepository` das GitHub-Repository an. Das zugehörige
`releaseEvidence` enthält `version`, `tag`, `asset`, `artifact`, `commit` und
`runId`. `asset` ist der Dateiname der veröffentlichten Tarball-Datei.
`artifact` ist der Name des Artefakts im erfolgreichen Prüflauf und enthält
dieselbe Tarball-Datei an seiner Wurzel.

CI vergleicht den Lauf mit dem angegebenen Plugin-Commit und prüft das
Tarball-Artefakt gegen den Digest des Release-Assets und die Integrität in
`pnpm-lock.yaml`. Studio baut und verifiziert das betroffene Profil aus genau
dem gepinnten Paket. Im Review müssen auch die anwendbaren Nachweise für
geänderte Bedienabläufe, Rechte, Migrationen oder Jobs vorliegen. Die
Übernahme erfolgt nach erfolgreicher Prüfung und Review.

### QS-09: Ownership, Ausnahmen und Referenzstatus

Das Plattformteam besitzt die gemeinsamen SDK-/Host-/QS-Verträge; Plugin-Maintainer besitzen Plugin-Code, eigene Gates und die gemeldete Kompatibilität. Die Referenzfreigabe wird gemeinsam anhand der tatsächlichen anwendbaren Nachweise erteilt und nennt einen konkreten Commit.

Das Referenz-Repository dokumentiert die Zuordnung QS-01 bis QS-09, anwendbare Profile und verbleibende Lücken. Es wird erst nach vollständiger Abnahme als Musterlösung bezeichnet. Nichtanwendbarkeit benötigt eine fachliche Begründung; Ausnahmen benötigen Owner, begründete Risikobewertung, Ticket und überprüfbare Endbedingung. Ein Warn-only- oder Shadow-Check ist nicht heimlich ein Merge-Gate, und ein nicht vorhandener Check ist keine Ausnahmegenehmigung.

Die gemeinsame Policy wird über einen festgelegten Versions-/Commit-Stand referenziert. Regeländerungen lösen eine gezielte Neubewertung des Musters aus. Vorhandene Prüfer und Workflow-Pfade erweitern, statt ihre Logik je Repository zu kopieren oder eine zusätzliche reine Koordinationsschicht einzuführen.

## Referenzen

- [arc42 Bausteinsicht](../architecture/05-building-block-view.md)
- [arc42 Laufzeitsicht](../architecture/06-runtime-view.md)
- [Studio-Übersichts- und Detailseiten-Standard](./studio-uebersichts-und-detailseiten-standard.md)
- [Migration auf namespaced Plugin-Action-IDs](./plugin-action-migration.md)
- [ADR-034: Plugin-SDK-Vertrag v1](../adr/ADR-034-plugin-sdk-vertrag-v1.md)
- [ADR-041: Plugin-Plattform v2 für externe Distribution](../adr/ADR-041-plugin-plattform-v2-fuer-externe-distribution.md)
- [ADR-039: Medienmanagement als Host-Capability](../adr/ADR-039-medienmanagement-host-capability-und-storage-vertrag.md)

# Mainserver-Detailverträge

Mainserver-basierte Plugins verwenden für neue Detailseiten `getDetail(id)`, wenn feldgruppenbezogene Abweichungen sichtbar werden müssen. `data` bleibt das Fachmodell; `deviations` wird über die gemeinsame `MainserverDeviationSummary` lokalisiert dargestellt. Plugins dürfen daraus weder Rohwerte rekonstruieren noch unbekannte GraphQL-Felder schreiben.

Vor einer Editormigration ist eine Feldmatrix für harte, kontrollierte, Passthrough-, nur lesbare und nicht erhaltbare Felder erforderlich. Passthrough-Erhaltung setzt voraus, dass Detailquery und Mutation-Input das Feld typisiert unterstützen. Optionale Anreicherungen werden unabhängig geladen und erhalten eine eigene lokalisierte Fehler- und Wiederholungsdarstellung.

## Datumsrelationen bei Generic Items

Bei `dates[].useOnlyTimeDescription` liefert GraphQL im Lesetyp `Date` die Zeichenketten `"true"` oder `"false"`. `DateInput` erwartet einen booleschen Wert. Das gilt auch bei Änderungen anderer Felder, wenn der Schreibpfad bestehende Datumsrelationen mitschickt.

Für Fachadapter mit vollständigem Mainserver-Snapshot verwende die bestehende Funktion [`withGraphqlDateInputs`](../../packages/sva-mainserver/src/server/vouchers-snapshot.ts) beim Aufbau der ausgehenden GraphQL-Variablen. Sie wandelt die beiden Zeichenketten explizit um. Der erwartete Snapshot für Ergebnisprüfung und Rücklesen bleibt im Leseformat. Wenn das Plugin den typisierten Generic-Item-Schreibpfad nutzt, übergibt es bereits boolesche Werte.

Prüfe bei einem neuen Fachadapter die tatsächlichen Mutationsvariablen gegen das GraphQL-Eingabeschema. Teste eine Änderung an einem anderen Feld mit einem vorhandenen Datum, dessen Flag als `"false"` gelesen wird. Der Request muss `false` enthalten, und die anschließende Ergebnisprüfung muss die gespeicherte Änderung bestätigen.

## Content-Mutationen im Browser

Der Browser-Einstieg darf die bestehenden `contentTypes` seines Descriptors um `mutations.delete` und `mutations.status` ergänzen. Jeder Beitrag nennt eine im eigenen Plugin deklarierte `requiredAction` und einen `execute`-Handler mit Content-ID und `MainserverActingPrincipalType`; Statusbeiträge nennen zusätzlich eindeutige `supportedStatuses`. `requiresMainserverMutationAction: true` erhält die zusätzliche Laufzeitfreigabe der Survey-Mutationen. Die Registry prüft Deklarationen und Handler-Verfügbarkeit, nicht Funktionskörper.

Handler verwenden bestehende Plugin-API-Clients. Bei Read-Merge-Write erhalten sie alle übrigen Felder; Event-/POI-Detailabweichungen mit möglicher Schreibwirkung müssen vor dem Update abbrechen. Node-Descriptor, Manifest und Job-Einstiege enthalten keine Browserhandler. Die gemeinsame Liste orchestriert Dialoge, Berechtigungsanzeige, Bulk-Ergebnisse und Refresh; fehlende Beiträge haben keinen ausführbaren Fallback.

### Ungewisse Schreibausgänge prüfen

Stellenanzeigen und Baustellen unterstützen die Ergebnisprüfung über ihre Fachrouten. Der Host kennzeichnet bestätigte Ablehnungen mit `X-SVA-Mutation-Outcome: not_applied`. `createMainserverCrudClient` übernimmt das Signal in den Fehler. In der Fehlerbehandlung eines Speicherversuchs entscheidest du damit, ob der technische Vorgang freigegeben werden kann.

```ts
import { readMainserverMutationFailureOutcome } from '@sva/plugin-sdk';

export function handleSaveFailure(
  error: unknown,
  recovering: boolean,
  clearPending: () => void,
): 'rejected' | 'unknown' {
  if (!recovering && readMainserverMutationFailureOutcome(error) === 'not_applied') {
    clearPending();
    return 'rejected';
  }
  return 'unknown';
}
```

`clearPending` entfernt nur den technischen Vorgang aus Editorzustand und Session-Speicher. Der Entwurf bleibt zur Korrektur erhalten. Bei `unknown` zeigt der Editor die Ergebnisprüfung und behält die ursprüngliche Vorgangs-ID und den Request-Hash. Die Prüfung verwendet genau diese Identität und bei diesen beiden Fachrouten `recover: true`. Eine abgelehnte Prüfung ändert den Status des ursprünglichen Vorgangs nicht. Bei ungewissem Ausgang gibt erst die bestätigte Speicherung oder die abgeschlossene Wiederherstellung den Editor frei. Ob die Zielroute dieses Protokoll unterstützt, ergibt sich aus ihrem Schreibvertrag. [Stellenanzeigen-Editor](../../packages/plugin-jobs/src/jobs.editor-state.ts) · [Baustellen-Editor](../../packages/plugin-construction-sites/src/construction-sites.editor-state.ts)

```sh
pnpm nx run plugin-jobs:test:unit --testFiles=tests/editor-state.test.tsx
pnpm nx run plugin-construction-sites:test:unit --testFiles=tests/editor-state.test.tsx
```

## Plugin-Einstellungen und Anwendungsarbeitsplatz

Ein Plugin kann optional `settings: { routeId: 'eigenes-plugin.settings' }` deklarieren. Der Host validiert die eigene registrierte Tenant-Route samt Action-/Module-IAM-Bezug. Die Tenant-Modulübersicht zeigt den Einstieg nur bei wirksamer Aktivierung und erlaubter Access-Entscheidung; direkte API-Aufrufe prüfen dieselben Grenzen erneut. Die Root-Modulzuweisung wird dadurch nicht erweitert.

Lesende Plugin-Handler dürfen `accessRequirement: { kind: 'authenticated' }` verwenden, wenn das Plugin einen passenden Module-IAM-Vertrag besitzt. Der Host verlangt eine verifizierte Instanz und wirksame Aktivierung des besitzenden Plugins; ausschließlich GET ist zulässig. Geschützte Einstellungen behalten explizite Tenant-Rechte. Der Host veröffentlicht den zentralen Studio-Sprachkatalog über `readPluginLocales()`; Plugin-Kachelinhalte bleiben eigene Daten und sind keine dynamisch erzeugten UI-Schlüssel.

Die gemeinsame `IconPicker`-Komponente aus `@sva/studio-ui-react` nimmt lokalisierte Feld-, Such-, Leer- und Aktionsbeschriftungen entgegen. Sie gibt eine kanonische Tabler-Outline-Kennung zurück. Fachliche URL-, Text- und Berechtigungsvalidierung verbleiben im Plugin.


### Externer Anwendungsarbeitsplatz

`@sva/plugin-application-workspace` wird im eigenständigen Repository `studio-plugin-application-workspace` gepflegt. Die lokale Entwicklung verwendet einen benachbarten Checkout und den vorhandenen Katalogtyp `linked-package`; ein veröffentlichtes Paket verwendet `installed-distribution`. Beide benötigen eine direkte App-Abhängigkeit, manifestierte `dist`-Entrypoints und `distribution: studio`. Es gibt keine Workspace-Kopie des Plugins. Die reguläre Studio-Distribution installiert `@sva/plugin-application-workspace@0.0.2` als direkte App-Dependency aus dem versionierten [GitHub-Release](https://github.com/smart-village-solutions/sva-studio_plugin-application-overview/releases/tag/v0.0.2) und führt es im Katalog als `installed-distribution` mit `distribution: studio`. Das Paket stammt unverändert aus dem erfolgreichen Plugin-QS-Lauf `47055444686` (SHA-256 `49a7ac180e5a9e398d968301e15d7650a8a8351b29b06d04b95d2d44f939e0b0`); die Lockdatei bindet zusätzlich die Paketintegrität. Der bestehende Imagevertrag verlangt für deklarierte installierte `@sva`-Pakete zusätzlich deren tatsächliche Präsenz im Paket-Inventar; nicht deklarierte Plugin-Pakete bleiben verboten. Da das Eigenpaket ausschließlich als GitHub-Artefakt veröffentlicht ist und keinen npm-Veröffentlichungszeitpunkt besitzt, nehmen `minimumReleaseAgeExclude` und `trustPolicyExclude` ausschließlich `@sva/plugin-application-workspace@0.0.2` von der npm-Alters-/Provenienzabfrage aus; beide Ausnahmen entfallen beim Wechsel auf eine zeitlich prüfbare npm-Veröffentlichung. Der bestehende Build-/Promote-Pfad liefert dasselbe Studio-Image nach Dev, Staging und Production. Die Instanzaktivierung bleibt optional; die SSF-Distribution lädt das Plugin nicht. Der bestehende Docker-Build verwendet für die isolierte Produktions-Paketierung `pnpm deploy --legacy`, da pnpm 11 die Tarball-Abhängigkeit mit Workspace-Peers im Shared-Lockfile-Deploy beschädigt. Da dieser Modus den Installationszustand des Build-Workspace auf Produktion umstellt, stellt der Builder anschließend mit `pnpm install --frozen-lockfile --prod=false` ausschließlich seine noch benötigten Build-Werkzeuge wieder her. Das getrennte Deployment-Verzeichnis bleibt ein reines Produktionspaket. Die Option und diese Wiederherstellung entfallen, sobald der reguläre pnpm-Pfad diese Abhängigkeits-IDs korrekt erhält; Build, Imagevertrag und Promote-Gates bleiben bestehen. Studio lässt sich ohne Plugin-Checkout installieren und bauen. Lokale Links dienen ausschließlich der Entwicklung.

`prune-deploy` entfernt zusätzlich zu ausgeschlossenen Workspace-Paketen alle installierten Katalogpakete, die für das gewählte Profil nicht aktiviert beziehungsweise ausgewählt sind. Dabei werden direkte Paketlinks sowie Paketverzeichnisse und transitive Links im pnpm-Store entfernt, einschließlich dadurch verwaister Symlinks. So bleibt `@sva/plugin-application-workspace` im Studio-Image erhalten und fehlt vollständig im SSF-Image; die unabhängige Image-Inventarprüfung bleibt unverändert verpflichtend.

Das Plugin konsumiert ausschließlich die öffentlichen SDK-/UI-Pakete und React als Peers. Sein exportierter Server-Adaptertyp bindet die bestehende instanzgebundene Datenbank- und Audit-Infrastruktur des Hosts an. Die Host-Migration bleibt im kanonischen DB-Pfad; Paketinstallation ersetzt weder Migration noch Tenant-Aktivierung.

Der bestehende Navigationsvertrag erlaubt für diesen Verbraucher `section: header` mit `icon: grid-dots`. Der Beitrag muss auf eine eigene registrierte Route mit identischer Action und Access-Anforderung zeigen. `routes[].layout: content-only` blendet nur die Sidebar und den mobilen Navigationseinstieg aus; Sitzungs-, Berechtigungs- und Rechtstext-Gates bleiben bestehen. Header-Beiträge werden nicht zusätzlich in der Sidebar gerendert. Die gemeinsame UI-Bibliothek bleibt einschließlich IconPicker im Studio; der Build erfasst die Klassen des installierten Plugin-`dist` explizit als Tailwind-Quelle.

## Messstellen im lokalen Pilotbetrieb

Die Migration `0131_measurement_stations.sql` ergänzt die Schnittstelle und die Gerätezuordnungen. Bei der Integration mit anderen Entwicklungszweigen die Migrationsnummern abgleichen. Im Pilot ist pro Instanz ein Messnetz einer Organisation zugeordnet. Diese Zuordnung beschreibt die Zuständigkeit für das Messnetz. Für bestehende Messstellen gelten die [Geltungsbereiche für Inhaltsrechte](#geltungsbereiche-für-inhaltsrechte). Der ThingsBoard-Mandant darf beim Geräteabgleich ausschließlich die für dieses Messnetz freigegebenen Geräte liefern.

1. Das optionale Paket `measurement-stations` der Instanz zuweisen. Für die Inhalte sind die Inhaltsrechte des Hosts und die entsprechenden Paketaktionen erforderlich. Die Geräteauswahl benötigt zusätzlich `measurement-stations.assign` sowie Lese- und Änderungsrechte für die Sammlung. Die Einrichtung nutzt `measurement-stations.configure`, der Karteneinstieg `measurement-stations.map`.
2. Im Host `SVA_THINGSBOARD_ORIGIN` auf die zugelassene HTTPS-Adresse ohne abschließenden Schrägstrich setzen. Nur in der Entwicklung sind zusätzlich `http://127.0.0.1:18080` für direkten Lesezugriff und `http://127.0.0.1:18081` für die lokale Kopie zulässig. Unter Schnittstellen ThingsBoard mit einem auf Lesezugriff begrenzten API-Schlüssel einrichten. Eine Änderung der Adresse braucht einen neuen Schlüssel.
3. In den Paketeinstellungen das Messnetz benennen und die Altersgrenze in Stunden wählen. Die Verbindungsprüfung liest den ThingsBoard-Mandanten und die erste Geräteseite. Sie bestätigt keine Schreibrechte. Ab der ersten Zuordnung bleiben Netzwerkname und Quelle gebunden.
4. Unter Inhalte → Messstellen einen Entwurf anlegen. Geräte manuell abrufen, Standort und Messnetz prüfen, speichern. Der Pilot liest maximal 1.000 Geräte und vier parallele Geräteabrufe. Unter Sensorik lassen sich die letzten Werte erneut abrufen. Eine automatische Hintergrundaktualisierung ist noch offen. Das Bodenprofil vergleicht Einzelwerte mit den Kennzahlen der Wasserkarte aus `data/soil-table.json` im Stand `3466971`. Historische Messungen bleiben unverändert.
5. Für den Karteneinstieg `SVA_WATER_MAP_INSTANCE_ID` und `SVA_WATER_MAP_ORIGIN` konfigurieren. Die Karte muss unter dem Stamm der freigegebenen HTTPS-Adresse liegen. Lokal ist im Entwicklungsmodus `http://127.0.0.1:18081` möglich. Der Host liest nur den öffentlichen Gerätecache. Der direkte Link bleibt bei einem nicht auswertbaren Cache verfügbar.

Für ein Standortbild eine öffentliche Datei in der Mediathek bereitstellen. Die Auswahl erfordert `media.read` und `media.reference.manage`. Unter Standort & Bild ein Bild auswählen und den Alternativtext prüfen. Der Entwurf enthält die Medien-ID mit Endung (jpg, png oder webp). Die Demo benötigt den öffentlichen Pfad zu den Originalen des zugehörigen Mandanten. Private, signierte und manuell eingegebene URLs sind als Bildkennung ausgeschlossen. Die Veröffentlichung bleibt ein eigener Schritt.

### Schreibende Vorführung mit der lokalen Wasserkarte

Vor der ersten Zuordnung eine eigene Entwicklungsinstanz und eine frische Messnetzkonfiguration verwenden. Der direkte ThingsBoard-Anschluss bleibt lesend. Die lokale Demo benötigt als Schnittstellenadresse **und** als `SVA_WATER_MAP_ORIGIN` den Wert `http://127.0.0.1:18081`. `SVA_WATER_MAP_INSTANCE_ID` muss exakt der Studio-Instanz entsprechen. Als Schnittstellenschlüssel dient der private Wert aus `Wasserkarte/poc/.studio/key`. Er darf nicht im Browser der Karte, in Logs oder im Repository landen. Das Paket benötigt für Änderungen zusätzlich `measurement-stations.publish`, auch für das Bodenprofil.

Für Teststadt auf dem zentralen Dev-System gilt eine feste Zuordnung. Nur wenn `SVA_DEPLOYMENT_ENVIRONMENT=development`, `SVA_PUBLIC_BASE_URL=https://studio-dev.smart-village.app` und die autorisierte Instanz `de-teststadt-dev` übereinstimmen, ist der Zugriff auf die geschützte Demo im ausgerollten Studio möglich. Das Dev-Image verwendet `NODE_ENV=production`. Die serverseitige Prüfung erfolgt beim Speichern der Schnittstelle und beim Zugriff. Unter Schnittstellen die Adresse `https://wasserkarte.smartspeechflow.de` und den privaten Schlüssel der Brücke hinterlegen. Das Paket nur in Teststadt aktivieren. Vor einer erneuten Einrichtung vorhandene Zuordnungen prüfen. Keine echten Standorte oder Zugangsdaten aus Bad Belzig verwenden.

Für die geschützte Quantum-Demo im lokalen Entwicklungsmodus stattdessen `https://wasserkarte.smartspeechflow.de` als Schnittstellenadresse, `SVA_THINGSBOARD_ORIGIN` und `SVA_WATER_MAP_ORIGIN` setzen. Die Instanz muss weiterhin mit `SVA_WATER_MAP_INSTANCE_ID` übereinstimmen. Eine eigene, noch ungebundene Instanz verwenden. Der Schnittstellenschlüssel liegt im privaten Deployment-Verzeichnis unter `.private/bridge`. Die Vorführseite verwendet einen getrennten Lesezugang. Das Studio liest die geschützten Kartenstände serverseitig. Andere HTTPS-Ziele sowie der Produktionsmodus erhalten keine Schreibfunktion.

1. Gewählte Kopie starten oder Erreichbarkeit prüfen. Stadtpark und Testfeld unter Sensorik zuordnen. In einem zweiten Fenster die Vorführseite unter `/demo.html` öffnen.
2. Im Stadtpark bei 30 cm die Vorschau von Ss auf Sl3 prüfen und die einzelne Änderung übernehmen. Bei 14 Vol.-% ändert sich die nutzbare Feldkapazität von 84,62 auf 23,53 Prozent.
3. Testfeld veröffentlichen und die vier Marker prüfen. Freigabe zurücknehmen, drei Marker prüfen und den Stadtpark wieder auf Ss stellen.
4. Bei unklarer Antwort „Status prüfen“ wählen. Diese Abfrage sendet keinen neuen Schreibbefehl. Bis zur Klärung bleiben Änderungen gesperrt. Bei weiter bestehender Abweichung Geräteattribut, Export und Vorgangs-ID mit dem Betreiber abgleichen. Journale und Datenbanksperren nicht manuell löschen.

Bei einer Störung zuletzt gespeicherten Stand und Zeitstempel prüfen. Das Modul deaktivieren, um weitere Zugriffe zu unterbinden. Ein Rückbau erfordert die vorherige Sicherung und Auflösung bestehender Zuordnungen und des Messnetzes. Das Abschalten des Plugins ändert die öffentliche Karte nicht.
