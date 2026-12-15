# Technischer Entwurf: Hinweisgebersystem

Umfang: nur, was die App aus `whistleblow.globaleaks` direkt liest (Carsten, 14.12.2026). Belege aus dem App-Code (`smart-village-app-app` `4adebd72`, Mindestversion per `git grep` über alle Tags; `v4.0.3` kennt `whistleblow` noch nicht).

## Felder

`whistleblow` liegt auf oberster Ebene von `globalSettings` (`src/SettingsProvider.js` Z. 12; `WhistleblowReportForm.tsx` Z. 28–30).

| Feld | Pfad | Wirkung in der App | Ohne Angabe / `null` | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- |
| Adresse der GlobaLeaks-Instanz | `whistleblow.globaleaks.endpoint` | Basisadresse für Abgabe und Abruf; die App hängt `/auth/token`, `/auth/receiptauth`, `/whistleblower/submission` und `/whistleblower/wbtip` an | Die App kann keine Hinweise senden oder abrufen (Aufruf scheitert, nur `console.error`) | 4.1.0 | `components/whistleblow/WhistleblowReportForm.tsx` Z. 30, 46, 83–84; `components/whistleblow/WhistleblowReportCode.tsx` Z. 26, 38, 47–48; `helpers/whistleblow/globaleaks/index.ts` Z. 13, 29; `queries/whistleblow/auth.ts` Z. 8, 26 |
| Hinweis beim Abruf | `whistleblow.globaleaks.editInfo` | Text unter einem abgerufenen Bericht, als HTML gezeigt und vorgelesen | kein Text | 4.1.0 | `screens/whistleblow/WhistleblowCodeScreen.tsx` Z. 47, 118–124 |

`whistleblow.globaleaks.form` (`contextId`, `receivers`, `identityProvided`, `score`, `answers`) liest die App für Abgabe und Abruf (`WhistleblowReportForm.tsx` Z. 30–31, 53–78; `WhistleblowCodeScreen.tsx` Z. 47–48, 99–114). Es bleibt erhalten (Carsten, 14.12.2026).

## Weiterleitung (Prüfergebnis des ersten Arbeitsschritts, #2198 Z. 7)

Die App schickt einen Hinweis direkt vom Gerät an GlobaLeaks: Token, Proof of Work, Einreichung (`helpers/whistleblow/globaleaks/index.ts` Z. 11–25). Der Abruf läuft ebenso direkt (Z. 27–40). Mainserver und Studio sind nicht beteiligt; die Konfiguration enthält keine Zugangsdaten.

## Entscheidungen

1. **Eigenes Plugin** (#2198 Z. 13; #2180 Z. 131 „namespaced Actions“). Planungskennung `app-whistleblow`, technische ID vor Umsetzung festlegen. Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht.
2. **Seite unter „Module“** mit Kachel „Hinweisgebersystem“ (Icon `shield-lock`) wie `add-app-weather-configuration` Entscheidung 3.
3. **Versionswähler** aus `add-app-version-selection` (`add-app-weather-configuration` Entscheidung 4).
4. **Felder** nach dem Vertrag: Adresse als abgeleiteter, schreibgeschützter Lesewert und Hinweis beim Abruf in der Feldart HTML-Text (`htmlTextField`, Feldregister von `add-app-events-configuration`). Die reguläre Studio-Rolle darf das Ziel der Hinweisübermittlung nicht ändern. Die bestehende administrative Mainserver-Pflege prüft bei Einrichtung oder Zielwechsel die vollständige HTTPS-Basisadresse für den Mandanten einschließlich Basispfad sowie die Kompatibilität der Formular- und Empfängerzuordnung. `null` zeigt die Seite wie einen fehlenden Wert. Nur beim Hinweistext sind Leeren und „Festlegung entfernen“ möglich.
5. **Hinweis beim Abruf** nach der HTML-Regel von Events `formIntroText` (`add-app-events-configuration` Entscheidung 5):
   - Eingabe als einfacher Text; der Server ersetzt `&`, `<`, `>`, `"`, `'` durch Entities und macht aus jeder nicht leeren Zeile ein `<p>`.
   - **Nur Absätze** heißt: Text ohne `<` und ohne `&`, oder nur eine Folge von `<p>…</p>` ohne Attribute, getrennt durch Leerraum, deren Inhalt kein `<` enthält und `&` nur als `&amp;`, `&lt;`, `&gt;`, `&quot;` oder `&#39;`. Alles andere ist HTML-Bestand (`html: true`).
   - HTML-Bestand zeigt die Seite schreibgeschützt mit „Ersetzen“; er bleibt erhalten, bis jemand ersetzt.
   - Überschreiben (`set`) oder Entfernen (`remove`) von HTML-Bestand ohne `replaceHtml: true` beantwortet der Server ohne Write mit `invalid`, Feldfehler `htmlReplaceRequired`. „Ersetzen“ und die Bestätigung vor dem Entfernen setzen dieses Kennzeichen.
6. **Andere Schlüssel bleiben erhalten**, auch `form` und seine Unterwerte (#2198 Z. 40).
7. **Wirkung je App-Version** nach Vertrag Entscheidung 7 mit Mindestversion 4.1.0 für den Hinweistext. Die schreibgeschützte Adresse erhält dieselbe Versionsinformation in der Oberfläche: Endet die Variante bei oder unter 4.1.0, sind die Felder schreibgeschützt mit „Wirkt erst ab App 4.1.0.“; bei teilweise wirksamer Variante bleibt der Hinweistext bearbeitbar und die Adresse schreibgeschützt. Beide zeigen denselben Versionshinweis.
8. **Fehlende Datei** nach Vertrag Entscheidung 9.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Hinweisgebersystem“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=553-8249
