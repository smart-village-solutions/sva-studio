## ADDED Requirements

### Requirement: Seite „Analytics“ in einem eigenen Plugin

Das Studio MUST die Seite `/app-configuration/analytics` mit dem Seitenleisten-Eintrag „Analytics“ unter „App“ und einer Karte „Nutzungsstatistik“ bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören; Rechte je Feld, Versionswähler und fehlende Datei gelten nach `add-app-configuration-module-contract`, auch bei direkten API-Aufrufen.

#### Scenario: Aus der Seitenleiste zu Analytics

- **GIVEN** ein Nutzer mit dem Leserecht des Analytics-Plugins
- **WHEN** er unter „App“ den Eintrag „Analytics“ wählt
- **THEN** öffnet sich die Seite „Analytics“ mit der Karte „Nutzungsstatistik“

#### Scenario: Allgemeine Rechte genügen nicht

- **GIVEN** eine Rolle hat nur `application-workspace.settings.read` und `.update`
- **WHEN** ein Request den Schalter „Nutzungsstatistik anbieten“ ändert
- **THEN** antwortet der Server mit `rejected`, Grund `forbiddenField`, und schreibt nichts

### Requirement: Plugin-Aktivierung schaltet nichts ein

Das Aktivieren des Analytics-Plugins MUST NOT in `globalSettings` schreiben.

#### Scenario: Plugin aktivieren

- **GIVEN** `settings.matomo` fehlt
- **WHEN** das Plugin für den Mandanten aktiviert wird
- **THEN** bleibt `globalSettings` unverändert

### Requirement: Schalter Nutzungsstatistik

Der Schalter „Nutzungsstatistik anbieten“ MUST `settings.matomo` als Objekt-Schalter nach `add-app-configuration-module-contract` bearbeiten, mit `urlBase` und `siteId` als Unterfeldern. Ohne Angabe MUST der Hilfetext nennen, dass die App nach dem Onboarding dann nicht automatisch nach einer Einwilligung fragt und keinen Eintrag zeigt. Der Hilfetext MUST eine unabhängig konfigurierte Intro-Folie mit `matomoTracking` als weiteren Auslöser nennen.

#### Scenario: Ohne Angabe

- **GIVEN** `settings.matomo` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Schalter aus und der Hilfetext beginnt mit „Ohne Angabe gilt: aus.“

#### Scenario: Ausschalten mit unbekannten Angaben

- **GIVEN** `settings.matomo` enthält `urlBase`, `siteId` und `__siteId`
- **WHEN** ein Request den Schalter ausschaltet
- **THEN** antwortet der Server mit `invalid`, Code `switchOffUnknownContent`, und schreibt nichts

#### Scenario: Deaktivierte Nutzungsstatistik mit eigener Intro-Aktion

- **GIVEN** `settings.matomo` fehlt und eine Intro-Folie hat die Aktion `matomoTracking`
- **WHEN** der Redakteur den Hilfetext zur Nutzungsstatistik liest
- **THEN** unterscheidet der Hilfetext den automatischen Dialog und den Einstellungsmenüeintrag von der separat konfigurierten Intro-Aktion

### Requirement: Adresse und Website-ID

Schaltet ein Request den Schalter ein oder ändert `urlBase` oder `siteId`, und schließt die Variante App 3.0.0 oder später ein, MUST der Server beide verlangen, sonst `invalid` mit `required` ohne Write. Die Adresse MUST `httpsUrl` aus `add-app-weather-configuration` erfüllen, die Website-ID MUST eine positive ganze Zahl sein. Client und Server MUST bei einem einschlägigen Speichervorgang `0` und andere nicht positive Werte als Feldfehler ablehnen. Beide MUST NOT entfernt werden können.

#### Scenario: Einschalten ohne Website-ID

- **WHEN** ein Request einschaltet und nur `urlBase` setzt
- **THEN** antwortet der Server mit `invalid`, Feldfehler `required` an der Website-ID, und schreibt nichts

#### Scenario: Einschalten vollständig

- **GIVEN** `settings.matomo` ist `false`
- **WHEN** der Redakteur einschaltet, `https://matomo.example.org/` und Website-ID 7 einträgt und speichert
- **THEN** ist `settings.matomo` ein Objekt mit `urlBase` und `siteId: 7`

#### Scenario: Einschalten mit Website-ID 0

- **WHEN** ein Request Analytics mit gültiger Adresse und `siteId: 0` einschaltet
- **THEN** antwortet der Server mit `invalid` für die Website-ID und schreibt nichts

#### Scenario: Adresse ohne https

- **WHEN** ein Request `urlBase` auf `http://matomo.example.org/` setzt
- **THEN** antwortet der Server mit `invalid` an der Adresse und schreibt nichts

### Requirement: Bezeichnung in den App-Einstellungen

Die Bezeichnung (`settings.settingsScreenListItemTitles.matomo`) MUST ein optionaler Text sein, den „Festlegung entfernen“ löscht. Sie MUST NOT als Unterfeld des Schalters gelten und MUST beim Ausschalten erhalten bleiben. Ohne Angabe MUST der Hilfetext „Matomo Analytics“ nennen.

#### Scenario: Bezeichnung bei ausgeschalteter Statistik

- **GIVEN** `settings.matomo` ist `false`
- **WHEN** ein Request die Bezeichnung setzt
- **THEN** wird sie gespeichert, ohne Feldfehler `requiresEnabled`

#### Scenario: Bezeichnung entfernen

- **GIVEN** `settingsScreenListItemTitles` enthält `matomo` und `onboarding`
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt `matomo` und `onboarding` bleibt unverändert

### Requirement: Andere Angaben bleiben erhalten

Die Seite MUST nur die vier Analytics-Pfade ändern. `__siteId`, `__urlBase` und andere Schlüssel unter `settings.matomo` MUST bei jeder Änderung erhalten bleiben.

#### Scenario: Adresse ändern

- **GIVEN** `settings.matomo` enthält `urlBase`, `siteId`, `__urlBase` und `__siteId`
- **WHEN** der Redakteur die Adresse ändert und speichert
- **THEN** bleiben `__urlBase` und `__siteId` unverändert

### Requirement: Analytics-Felder erst ab ihrer App-Version

Die Seite MUST die Mindest-App-Versionen nach `add-app-configuration-module-contract` anwenden: Schalter ab 1.4.0, Adresse und Website-ID ab 3.0.0, Bezeichnung ab 4.1.2. Endet die Variante bei oder vor 3.0.0, MUST Einschalten `{}` schreiben.

#### Scenario: Variante vor App 3.0.0

- **GIVEN** die Variante gilt „App 2.1.0 bis vor 3.0.0“ und ist zum Bearbeiten freigeschaltet
- **WHEN** der Redakteur einschaltet und speichert
- **THEN** ist `settings.matomo` `{}`
- **AND** sind Adresse und Website-ID schreibgeschützt mit „Wirkt erst ab App 3.0.0.“

#### Scenario: Bezeichnung unter der Mindest-Version

- **GIVEN** die Variante gilt „App 3.0.0 bis vor 4.0.0“
- **WHEN** ein Request die Bezeichnung ändert
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, ohne Write
