# Entwurf und Sicherheitsnachweise

## 1. Vom Inhaltstyp zur Rollenansicht

Heute filtert [managed-permissions.ts](../../../packages/iam-admin/src/managed-permissions.ts) Schlüssel über die Standardredaktion und ergänzt einzelne Seitenrechte. Das verknüpft mögliche Geltungsbereiche mit einer konkreten Rollenbelegung. Eine weitere Liste für Touren oder Transfers würde diese Abhängigkeit fortsetzen.

Der bestehende [SDK-Vertrag](../../../packages/plugin-sdk/src/content-types.ts) kennt Read und Create im Studio-Eintrag, optionale Mutationen und fachliche Aktionen. Die Build-Registry führt diese Beiträge zusammen. Die Umsetzung soll die vorhandenen Angaben wiederverwenden, Lücken wie die eindeutige Zuordnung von Update schließen und fehlende Fähigkeiten erlauben. Die UI-Verfügbarkeit eines Sammelhandlers ist kein Beleg für die Existenz oder Abwesenheit eines Einzelrechts. Beispiel ist die Einzellöschung bei Baustellen.

Die Registry liefert pro Typ und Operation den tatsächlichen Berechtigungsschlüssel. Die bestehende Host-Komposition übergibt die Zuordnung an IAM, ohne UI-Plugins in den Server zu importieren. Modulverträge bleiben für die verfügbaren Schlüssel und die Aktivierung zuständig. Fehlende oder widersprüchliche Zuordnungen deklarierter Aktionen müssen bei der Registrierung auffallen. Ein fehlender Eintrag darf weder ein Recht erzeugen noch als implizites `all` gelten. Unbeteiligte Rechte wie `content.publish` behalten ihre bisherige Klassifikation. Das zentrale Transferrecht bleibt außerhalb der CRUD-Ableitung.

## 2. Speicherung und Bestand

[Normalisierung](../../../packages/iam-admin/src/role-mutation-permissions.ts) und [Rollenänderung](../../../packages/iam-admin/src/role-mutation-update.ts) müssen eine fehlende Angabe bis zum Abgleich mit dem Bestand von einem ausdrücklichen `all` unterscheiden. Die Rollenansicht muss beim Bearbeiten die gespeicherte Auswahl laden. Eine fehlende oder ungültige Zuordnung darf die Ansicht nicht als neue Vorauswahl zurücksenden.

| Eingabe für ein Inhaltsrecht | Ergebnis |
| --- | --- |
| Neu, ohne Scope | `all` |
| Weiter enthalten, ohne Scope, auch reine ID-Liste | Gespeicherten Wert derselben Instanz, Rolle und Permission übernehmen |
| Expliziter gültiger Wert | Auswahl übernehmen, auch bewusster Wechsel auf `all` |
| Nicht unterstützter Wert oder widersprüchliche Zuordnung | Gesamte Änderung ablehnen |
| Keine Änderung der Berechtigungsliste | Zuweisungen unverändert lassen |

Den Abgleich innerhalb der bestehenden Schreibtransaktion vor dem Ersetzen der Zuweisungen gegen den aktuellen, gegen konkurrierende Änderungen geschützten Rollenstand durchführen. Scheitert der Abgleich, bleibt die alte Rolle erhalten. Eine erneute Anfrage ohne Scope darf eine zwischenzeitliche Einschränkung nicht überschreiben. Die bestehende Rechteaktualisierung nach Commit muss die neue Entscheidung auch für aktive Sitzungen liefern.

**Kompatibilität.** Vor der Umstellung gespeicherte und wirksame Rechte an repräsentativen Bestandsrollen vergleichen. Keine pauschale Migration. Aus gespeichertem `all` lässt sich eine früher verworfene Einschränkung nicht rekonstruieren. Solche Werte bleiben erhalten. Falls bisher Schreibzugriffe ohne Read möglich waren, kollidiert deren Erhalt mit der bestätigten Lesepflicht. Diese Fälle vor Freigabe offenlegen, die Lesepflicht durchsetzen und keinesfalls automatisch Read ergänzen.

## 3. Durchsetzung und bestehende Verträge

Die zentrale Auswertung nutzt die wirksamen Rechte des aktuellen Kontos, der Instanz und der aktiven Organisation. Sie prüft jede Aktion mit ihren vollständigen Bedingungen. Für eine Änderung müssen Read und Update am selben Objekt gelten, für eine Löschung Read und Delete. Listen und Details verwenden denselben Lesemaßstab. Bei Sammelaktionen ist die Freigabe eines Elements kein Nachweis für das nächste. Der Server prüft vor dem Schreiben den aktuellen Inhalt unabhängig von veralteten Listen oder Angaben des Clients.

Der lokale Inhaber oder der aktuelle Mainserver-DataProvider ist maßgeblich. Eine unklare lokale Bindung unterscheidet sich von einem fehlgeschlagenen Abruf des Quellinhalts. Nur im ersten Fall kann `all` die fehlende Zuordnung überbrücken. Bestehende Regeln für Instanz, Modul, ABAC, Mutationsprincipal und Credentials bleiben in Kraft. Ein Organisationswechsel erfordert eine neue Auswertung, auch bei bereits geladenen Projektionen.

Der aktive Change [add-content-ownership-transfer](../add-content-ownership-transfer/specs/content-management/spec.md) ersetzt die ältere Update-Regel der Basisspezifikation. Beim Spezifikationsabgleich zuerst diesen Transfervertrag anwenden. #2620 verschärft anschließend die Freigabe für Zielsuche und Übertragung. Der Server prüft Read, die registrierte Update-Aktion des Quelltyps und `content.transferOwnership` jeweils am selben aktuellen Datensatz. Fehlt die Update-Aktion oder deckt ihr Scope die Quelle nicht ab, bleibt der Transfer gesperrt. Die Zielsuche erteilt keine spätere Schreibfreigabe. Bei Sammelübertragungen gilt die Prüfung je Element. Am Ziel entsteht keine zusätzliche Update-Pflicht. Die [Transferregeln](../../../docs/reference/content-ownership-transfer.md) für unterstützte Typen, Ziele, frischen Quellabruf und Folgezugriffe bleiben bestehen.

## 4. Invarianten und Nachweise vor Freigabe

| Grenze und Risiko | Schutz und Verhalten bei Fehlern | Geplanter Nachweis |
| --- | --- | --- |
| SDK → IAM. Neue Typen fehlen oder erhalten zusätzliche Rechte | Deklarationen gegen tatsächliche Modulschlüssel prüfen. Bei Konflikt Registrierung korrigieren | Unabhängiger Vergleich der registrierten Aktionen mit IAM-Metadaten im bestehenden Vitest-Lauf, einschließlich negativer Testfälle |
| Rollenansicht → API → Datenbank. Einschränkung geht verloren | Explizite Angabe und Bestand unterscheiden, atomar abbrechen und neu laden | UI-Rundlauf und Persistenztest mit ID-Liste, konkurrierender Änderung, ungültigem Wert und Fehler beim Ersetzen |
| Liste → Detail → Mutation. Veraltete oder fremde Inhalte werden geändert | Kontext und Rechte je Objekt prüfen, bei fehlendem Nachweis keine Mutation | Direkte Serveraufrufe und gemischte Sammelaktionen für lokale Inhalte und Mainserver, Wechsel A → B, keine Organisation, andere Instanz |
| Zielsuche → Transfer → erneuter Zugriff. Quelle oder Inhaber ändert sich | Quelle frisch prüfen, bei Ablehnung keinen Transfer auslösen, nach Erfolg erneut autorisieren | Tests mit Read und Update `all` und Transfer `organization`, einzeln fehlenden Rechten, engerem Update-Scope, unklarer Bindung, Quellfehler und Inhaberwechsel |

Die Änderung führt keine neuen Hintergrundaufträge oder Wiederholungswege ein. Für bereits ausgeführte Mainserver-Mutationen mit unklarem Ergebnis bleibt die bestehende Ergebnisprüfung maßgeblich. Ein Rückwechsel auf den alten Rollen-Schreibpfad kann Einschränkungen erneut erweitern. Bis zur Korrektur sind betroffene Rollenänderungen in diesem Fall auszusetzen.
