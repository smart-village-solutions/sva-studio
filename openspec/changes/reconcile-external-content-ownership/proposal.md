# Externe Inhaberwechsel vom Mainserver übernehmen

## Why

Ändert sich der DataProvider außerhalb von Studio, können gespeicherter Inhaber, Listen und Zugriffsprüfung auseinanderlaufen. Ein Provider kann mehreren Benutzern gehören. Ein Name, eine Benutzerrolle und eine Kontaktadresse belegen keine persönliche Identität.

## What Changes

- Beim Refresh und nach einem autorisierten Detailabruf gilt die aktuelle, eindeutig bestätigte Provider-ID. Studio speichert sie mit dem Anzeigenamen auch ohne lokalen Principal und zeigt den Inhaber dann als extern.
- Studio entfernt alte persönliche und organisatorische Zuordnungen, invalidiert betroffene Listen und protokolliert „Externe Änderung des Inhabers“. Ein späterer Identitätsnachweis für denselben Provider ist eine Zuordnung und kein neuer Wechsel.
- Bestehende verifizierte Bindungen haben Vorrang. Unbekannte oder mehrdeutige Inhaber bleiben extern. Nach administrativer Bestätigung einer Person kann die Benutzerverwaltung einen inaktiven Zugang ohne Einladung, Rollen, Gruppen oder erneute Provideranlage vorbereiten. Eine Bindung erfordert weiter den bestehenden Identitätsnachweis.
- Einlöseorte und Gutscheine erst nach der gesonderten Gruppenprüfung gemeinsam nachziehen.

## Impact

Betroffen sind Projektionsabgleich, Content-Referenzen, Historie, Inhaberanzeige und Benutzeranlage. Keine Mainserver-Änderung, keine privilegierte Abfrage fremder Accounts, keine Massenkorrektur, keine Änderung lokaler Seiten.

## Grenzen und Nachweis

Instanz, Verbindung, Typ, externe Inhalts-ID und Quellversion prüfen. Widersprüchliche Providerbeobachtungen und laufende Studio-Transfers sperren den Nachzug. Fehlende lokale Zuordnung allein ist kein Widerspruch zur Providerbeobachtung. Inhaltsänderung, Historie, Audit und Invalidierung sind transaktional. Der lesende Account ist kein Verursacher. Wiederholungen, externe Rückwechsel, spätere Zuordnung bei unveränderter Quellversion und Auditfehler in PostgreSQL prüfen. GETs schreiben weder nach Keycloak noch zum Mainserver.

## Separate Prüfung der Gutscheine

Im lokal geprüften Mainserver-Stand `saas-releases@17deaa4f` übernimmt `point_of_interest_voucher_service.rb` beim Schreiben den Provider des Orts. `content_ownership_transfer.rb` sperrt die zugehörigen Datensätze und lehnt angehängte Einzeltransfers und gemischte Inhaber ab. Vor dem automatischen Nachzug sind der eingesetzte Release, alternative Schreibwege und die tatsächlichen Gruppen separat zu verifizieren.
