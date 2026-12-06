# ADR-072: Host-injizierte Lese-Actions für Mainserver-Inhaltstypen

- Status: Accepted
- Datum: 2026-12-03
- Bezug: [#2279](https://github.com/smart-village-solutions/sva-studio/issues/2279), Folgearbeit [#2466](https://github.com/smart-village-solutions/sva-studio/issues/2466)
- Verwandt: [ADR-034](./ADR-034-plugin-sdk-vertrag-v1.md), [ADR-041](./ADR-041-plugin-plattform-v2-fuer-externe-distribution.md), [ADR-049](./ADR-049-kanonischer-permission-katalog-und-additiver-reconcile.md), [ADR-063](./ADR-063-fleet-reconcile-ownership-und-begrenzte-retry-semantik.md)

## Kontext

`@sva/auth-runtime` leitete die Lese-Action eines Inhaltstyps bisher aus einem eigenen `switch` ab (`news.article` → `news.read` usw.). Unbekannte Typen fielen auf `content.read` zurück. Welche Typen Lesegrants ohne aktive Organisation nutzen dürfen, stand in einer zweiten Liste im selben Paket. Beide Listen duplizierten Wissen aus der Plugin-Registry und den Host-Bindings der App und liefen bereits auseinander: Stellenangebote und Baustellen fehlten im `switch` und wurden mit `content.read` statt mit ihrer Plugin-Action geprüft.

`@sva/auth-runtime` darf die App wegen der Modulgrenzen nicht importieren. Die Fakten müssen deshalb von außen kommen.

## Entscheidung

1. Die App beschreibt jeden Mainserver-Inhaltstyp genau einmal in `apps/sva-studio-react/src/lib/mainserver-content-bindings.ts`, einschließlich Lese-Action und organisationsoptionaler Lesegrants.
2. `@sva/auth-runtime` hält keine Liste von Plugin-Inhaltstypen mehr. Der Host übergibt Lese-Actions und organisationsoptionale Typen über `configureContentTypeAuthorization(bindings)`. Das folgt dem bestehenden Muster von `configureInstanceRegistryPluginRuntimeSnapshot`.
3. Der Host konfiguriert das in jedem Durchlauf von `ensurePluginActivationPoliciesConfigured()`. Dieser Durchlauf läuft vor jeder Content-Route, jeder Server-Funktion und dem Job-Worker.
4. Vorher prüft der Host die Tabelle gegen die SDK-Registry: Eine gebundene Lese-Action muss `studioContentType.requiredReadAction` entsprechen, und jeder Typ mit `mainserverGenericType` braucht ein GenericItem-Binding. Eine Abweichung lässt den Durchlauf fehlschlagen und wird einmal pro Prozess über `createSdkLogger` protokolliert.
5. Ohne Konfiguration werfen beide Abfragen (`resolveContentTypeReadAction`, `isOrganizationOptionalContentType`) den Fehler `content_type_authorization_not_configured` (fail-closed). Ein vergessener Aufruf zeigt sich damit als Fehler, nicht als stiller Rückfall auf `content.read` oder als unerklärliches 403.
6. Konfigurierte, aber nicht gebundene Typen nutzen weiterhin `content.read`.

## Folgen

- Stellenangebote (`jobs.read`) und Baustellen (`construction-sites.read`) werden mit ihrer Plugin-Action geprüft. Rollen, die diese Inhalte bisher nur über `content.read` lesen konnten, brauchen die Plugin-Berechtigung.
- Ein Host, der `@sva/auth-runtime` für Inhaltsprüfungen nutzt, muss `configureContentTypeAuthorization` aufrufen. Tests konfigurieren das Modul explizit.
- Die Registry-Prüfung erkennt nur GenericItem-Typen ohne Binding. Seit [#2466](https://github.com/smart-village-solutions/sva-studio/issues/2466) prüft ein Unit-Test die Binding-Tabelle zusätzlich gegen die Inhaltstypen von `@sva/sva-mainserver` in beide Richtungen. Ein Mainserver-Typ mit eigenem Upstream-Modell und ohne Binding fällt damit vor dem Release auf.
- Da der Registry-Snapshot zur Build-Zeit entsteht, ist der Unit-Test gegen den echten Katalog die eigentliche Absicherung. Die Laufzeitprüfung verhindert nur, dass ein inkonsistenter Build Inhalte ausliefert.

## Verworfene Alternativen

- **Lese-Action per Konvention (`<pluginId>.read`) in `@sva/auth-runtime`.** Die Konvention passt nicht für jeden Typ, und ein Fehler bliebe stumm.
- **Lese-Actions aus der Plugin-Registry direkt in `@sva/auth-runtime` lesen.** Das Paket hängt nicht von `@sva/plugin-sdk` ab und darf die App nicht importieren.
- **Rückfall auf `content.read`, solange nichts konfiguriert ist.** Das würde Fehlkonfigurationen verdecken und für Plugin-Typen zu weite Lesegrants erlauben.
