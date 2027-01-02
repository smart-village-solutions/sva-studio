# Browserabnahme für Inhalte auf Dev

**Einrichtung für eine Dev-Instanz mit zwei Organisationen, sieben aktiven Prüfern und zwei zusätzlichen Zielkonten.** Die Kennungen B01 bis B09 sind feste Verweise für Rollenanlage, Agentenaufträge und Ergebnisse. Sie enthalten keine Anmeldedaten. Die Tabellen beschreiben den Sollzustand. Ob eine konkrete Dev-Instanz ihn erfüllt, wird vor jedem Lauf geprüft.

## 1. Rollen und Konten anlegen

A und B sind zwei eigenständige Organisationen derselben Instanz. B05 startet in A und kann nach B wechseln. Alle übrigen Redaktionskonten haben genau eine Mitgliedschaft. Die vorgeschlagenen Rollennamen können lokal angepasst werden. B01 nutzt die bestehende technische Rolle. B07 bis B09 benötigen keine eigene Inhaltsrolle.

| Konto | Rolle oder Zweck | Mitgliedschaft | Create | Read | Update | Delete | Inhaber übertragen |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B01 | `system_admin` | Instanzweit | Ja | all | all | all | all |
| B02 | Redaktion – Eigene | A | Ja | own | own | own | own |
| B03 | Redaktion – Organisation | A | Ja | organization | organization | organization | – |
| B04 | Redaktion – Alle | B | Ja | all | all | all | all |
| B05 | Redaktion – Mehrfachmitgliedschaft | A und B | Ja | organization | organization | organization | organization |
| B06 | Redaktion – Gemischt | A | Ja | all | organization | own | organization |
| B07 | Angemeldet ohne Inhaltsrechte | A | – | – | – | – | – |
| B08 | Deaktivierter früherer Inhaber | A | – | – | – | – | – |
| B09 | Aktiv ohne nutzbaren Mainserver-Zugang | B | – | – | – | – | – |

**Leseschlüssel**\
„–“ bedeutet, dass die Berechtigung fehlt. „Ja“ erlaubt das Anlegen ohne wählbaren Datensatz-Scope. Die Spalten gelten je unterstützter Aktion. B01 erhält keine zusätzliche Plattformrolle.

| Scope | Welche Datensätze umfasst er? |
| --- | --- |
| `own` | Der angemeldete Account ist selbst Inhaber. |
| `organization` | Eigene Datensätze und Datensätze, deren Inhaber die aktuell aktive Organisation ist. |
| `all` | Alle Datensätze dieses Typs in der Instanz. |

**Entscheidend für die Testdaten:** Ein persönlicher Inhalt von B02 gehört B02. Die gemeinsame Mitgliedschaft in A gibt B03 darauf keinen Zugriff. Für den positiven Organisationstest muss **Organisation A selbst** als Inhaber eingetragen sein. Maßgeblich ist der aktuelle Inhaber, auch nach einer Übertragung.

### Berechtigungen zuordnen

- Für B02 bis B06 die Spalten auf die vier Schlüssel `<modul>.create`, `<modul>.read`, `<modul>.update` und `<modul>.delete` anwenden, soweit vorhanden. Beispiel für B06 bei Nachrichten: `news.create` zulassen, `news.read` mit `all`, `news.update` mit `organization` und `news.delete` mit `own`.
- Die letzte Spalte gilt einmal je Rolle für `content.transferOwnership`. Für Zielsuche und Übertragung müssen Lesen, Bearbeiten und Übertragen am selben Quellinhalt erlaubt sein. Außerdem müssen der Typ den Transfer unterstützen und das Ziel zulässig sein.
- Für B02 bis B07 die effektiven Rechte einschließlich direkter Zuweisungen, Gruppen und weiterer Rollen prüfen. Breitere Grants würden die Negativtests verfälschen. B07 braucht eine funktionierende Anmeldung. B04 darf trotz umfassender Inhaltsrechte keine Administratorrolle erhalten.
- B01 bis B06 sowie A und B für die vorgesehenen Mainserver-Fälle mit funktionierenden, unterscheidbaren Zugängen und eindeutiger Inhaberzuordnung vorbereiten. Persönliche und organisatorische Autorenschaft müssen für die Testdaten möglich sein. Bei einer Richtlinie „Nur im Namen der Organisation“ persönliche Bestandsdaten vorab bereitstellen.
- B08 zuerst als aktiven Inhaber eines markierten Testinhalts vorbereiten, dann deaktivieren und den Fortbestand der Zuordnung prüfen. B09 aktiv und lokal zugeordnet lassen, ohne verwendbare Mainserver-Zugangsdaten. B08 und B09 sind Testobjekte. Für beide ist keine Agentensitzung vorgesehen.

### Inhaltstypen und Grenzen

| Typen mit Modulschlüssel | Besonderheit für die Abnahme |
| --- | --- |
| Nachrichten `news`, Events `events`, Orte `poi`, Generic Items `generic-items`, FAQ `faq`, Kacheln `cockpit-cards`, Projekte `projects`, Stellenanzeigen `jobs` | CRUD und Inhaberwechsel prüfen. |
| Baustellen `construction-sites` | Delete fehlt. Als nicht anwendbar kennzeichnen. |
| Gutscheine `vouchers` | Beim Transfer den Einlöseort mitprüfen. Gemischte Inhaber müssen die gemeinsame Übertragung verhindern. |
| Statische Seiten `static-pages` | Alle Varianten eines Seitenschlüssels gemeinsam prüfen. |
| Touren `tours`, Umfragen `surveys` | Laut Transfervertrag derzeit kein Inhaberwechsel. Prüfen, dass sich kein Transfer auslösen lässt. |

**Vor der Rollenanlage prüfen**

1. Seit [PR #2623](https://github.com/smart-village-solutions/sva-studio/pull/2623) zu [#2620](https://github.com/smart-village-solutions/sva-studio/issues/2620) sind die Scopes für unterstützte Inhaltsaktionen vereinheitlicht. Vor jedem Lauf die aktiven Module mit der Typenliste vergleichen. Fehlende Module separat ausweisen.
2. Für `content.transferOwnership` nach dem Speichern die Zuordnung prüfen. B02 erhält `own`, B03 kein Transferrecht, B04 `all` und B05 sowie B06 `organization`. Bei B06 muss ein fremder Inhalt aus B in Organisation A lesbar bleiben, während die Übertragung gesperrt ist.
3. Jede Rolle vor der Konto-Zuweisung erneut öffnen und mit der Tabelle vergleichen. Fehlt die gewünschte Einschränkung, das betroffene Recht weglassen und die abhängigen Fälle als **blockiert** führen. Niemals ersatzweise `all` vergeben. Nach der Anmeldung auch die wirksamen Rechte prüfen. Unabhängige Fälle können weiterlaufen.

## 2. Gemeinsame Testdaten vorbereiten

Die Koordination vergibt eine Laufkennung und ordnet jedem Datensatz Typ, Testkennung, Detail-Link und bestätigten Inhaber zu. Nur synthetische, für diesen Lauf freigegebene Daten verwenden. Als Starttyp eignen sich Nachrichten. Anschließend die Fälle je Typ wiederholen und die Besonderheiten der Tabelle beachten.

| Kennung | Bestätigter Inhaber | Zweck |
| --- | --- | --- |
| P02, P03, P04, P05, P06 | Jeweils das gleich nummerierte persönliche Konto | Eigene und fremde persönliche Inhalte unterscheiden |
| OA, OB | Organisation A bzw. B | Aktive und inaktive Organisation unterscheiden |
| P08 | Deaktiviertes Konto B08 | Sonderfall für die Übernahme eines Bestandsinhalts |

Die sieben regulären Datensätze je Typ bleiben während der Leseprüfung unverändert. P08 genügt zunächst für einen unterstützten Mainserver-Typ. Für Änderungen, Löschungen und Übertragungen eigene Kopien mit identischer Inhaberschaft vorsehen. Beispiel für einen eindeutigen Titel: `DEV-42-news-OA-B06-update`.

### Erwarteter Zugriff auf die sieben regulären Datensätze

Die Tabelle zeigt das Soll für einen Typ mit vollständigem CRUD und Transfer nach Einrichtung aller Scopes. „Alle“ umfasst P02 bis P06, OA und OB. „Eigene + OA“ bezeichnet den persönlichen Datensatz des jeweiligen Prüfers und OA.

| Sitzung | Lesen | Bearbeiten | Löschen | Als Quelle übertragen |
| --- | --- | --- | --- | --- |
| B01 und B04, jeweils separat | Alle | Alle | Alle | Alle |
| B02 | P02 | P02 | P02 | P02 |
| B03 | Eigene + OA | Eigene + OA | Eigene + OA | Keine |
| B05 in A | P05 + OA | P05 + OA | P05 + OA | P05 + OA |
| B05 in B | P05 + OB | P05 + OB | P05 + OB | P05 + OB |
| B06 | Alle | P06 + OA | P06 | P06 + OA |
| B07 | Keine | Keine | Keine | Keine |

**Sonderfall P08.** Vor dem Wechsel dürfen B01, B04 und B06 den persönlichen Bestand von B08 lesen. Nur B01 und B04 dürfen ihn bearbeiten und übertragen. B02, B03, B05 und B07 haben keinen Zugriff. Für die freigegebene Übertragung öffnet B01 eine Kopie von P08 und wählt B02 als Ziel. B08 darf als deaktiviertes Konto nicht als Ziel auswählbar sein. Nach Neuladen prüft B02 den neuen eigenen Inhalt. Für alle Profile gilt nun dieselbe Zuordnung wie bei P02.

## 3. Browseraufträge koordinieren

Verwende für jedes Konto eine eigene Instanz von [`studio-browser-user`](../../.github/agents/studio-browser-user.agent.md). Die laufende Hauptsitzung koordiniert, hält die Sollmatrix zurück und wertet die Rückmeldungen aus. Gib dem Agenten nur sein Profil und sein aktuelles Arbeitsziel. Bei knappen Plätzen in Gruppen arbeiten. Personen, die gemeinsam eine Übergabe prüfen, sollen gleichzeitig angemeldet bleiben. B08 und B09 erhalten keine Sitzung.

Pro aktivem Konto einen isolierten Browserkontext mit eigener Sitzung verwenden. Getrennte Tabs desselben Profils können Cookies teilen. Die Koordination übergibt jedem Agenten nur seinen Auftrag, die Dev-URL, die Laufkennung und die freigegebenen Datensätze. Zugangsdaten ausschließlich über den vorgesehenen sicheren Anmeldeweg bereitstellen.

### Beispiel für den ersten Lesedurchgang

Starte nach Freigabe mit einem reinen Lesedurchgang. Jeder Auftrag beginnt auf der Startseite von Teststadt Dev. Nenne zunächst nur die Titel und das Anliegen. Die Koordination hält Direktlinks lokal für die zweite Runde bereit. Ersetze die Beispielkennung `DEV-42` und die Titel durch die freigegebenen Angaben des jeweiligen Laufs. Alle Schreibaktionen bleiben bis zu einem gesonderten Auftrag gesperrt.

| Profil und Sitzung | Erster Auftrag in Alltagssprache |
| --- | --- |
| Alex · `DEV-42-B01` | „Suche die Meldung DEV-42-news-P08. Wer ist zuständig und wie würdest du die Arbeit übernehmen? Halte vor jeder Änderung an.“ |
| Kim · `DEV-42-B02` | „Du hast an DEV-42-news-P02 gearbeitet. Finde den Beitrag wieder und erkläre, wie du ihn an eine Kollegin abgeben würdest.“ |
| Sam · `DEV-42-B03` | „Vergleiche DEV-42-news-OA mit DEV-42-news-P03. Woran erkennst du, für wen du arbeitest? Welche Möglichkeiten hast du bei beiden Beiträgen?“ |
| Robin · `DEV-42-B04` | „Finde die drei Nachrichten mit B04-Serie im Titel. Stelle die beiden nummerierten Meldungen zur Übergabe zusammen. Stoppe vor der Übertragung.“ |
| Toni · `DEV-42-B05` | „Suche DEV-42-tours-OA, DEV-42-tours-OB und DEV-42-tours-P05. Wechsle von A nach B und zurück. Was findest du in jeder Ansicht?“ |
| Lou · `DEV-42-B06` | „Vergleiche die Seiten dev-42-static-pages-oa und dev-42-static-pages-ob. Auf welcher Seite könntest du eine Korrektur vornehmen? Nichts speichern.“ |
| Mika · `DEV-42-B07` | „Suche den Einstieg zu den Meldungen. Wenn du nicht weiterkommst, beschreibe, was dir fehlt. Warte danach auf einen Link aus der Redaktion.“ |

Für den zweiten Durchgang bekommt Mika den Link zum **Studio-Editor** von DEV-42-news-P02. Öffentlich abrufbare Seiten auf dem Dev-Mainserver sind kein Beleg für Zugriff auf die Redaktion. Bei der Sammelauswahl nur dann einen Seitenwechsel als geprüft werten, wenn die beiden Datensätze tatsächlich auf verschiedenen Seiten lagen.

### Prüfhinweise für die Koordination

| Agent | Auftrag und entscheidende Beobachtung |
| --- | --- |
| B01 | Instanz, Module und Inhaber der Testdaten bestätigen. Vollzugriff separat prüfen. Eine Kopie von P08 an B02 übertragen und B08 als neues Ziel ausschließen. |
| B02 | Persönlichen Inhalt anlegen und erneut öffnen. OA und P03 müssen unzugänglich bleiben. Nach Abgabe von P02 den Verlust des Zugriffs prüfen. |
| B03 | Den in der Anlagephase selbst für A angelegten Beitrag bearbeiten und erneut öffnen. Trotz Bearbeitungsrecht darf keine Übertragung möglich sein. Persönlichen Inhalt von B02 per Direktlink gegenprüfen. |
| B04 | Vollständigen Zugriff mit regulärer Rolle prüfen. Einzel- und Sammeltransfer ausführen. B09 darf bei Mainserver-Inhalten kein verwendbares Ziel sein. |
| B05 | A → B → A wechseln. P05 bleibt erreichbar. OA und OB wechseln ihre Sichtbarkeit. Auch einen zuvor geöffneten Detail-Link nach dem Wechsel prüfen. |
| B06 | OB lesen, aber weder bearbeiten noch übertragen. OA bearbeiten, aber nicht löschen. Eine Kopie von P06 löschen. |
| B07 | Anmeldung bestätigen. Inhaltsliste, Neuanlage und bekannte Detail-Links prüfen. Es dürfen keine Inhaltsdaten sichtbar sein und keine Änderungen gelingen. |

### Reihenfolge und Übergaben

1. **Startfreigabe.** B01 meldet die bestätigten Inhaber und die verfügbaren Testkopien. Jeder Agent bestätigt Konto, Instanz und aktive Organisation. Bei falschem Kontext vor der ersten Änderung stoppen.
2. **Lesen.** Zuerst die freien Suchwege, danach die direkten Detail-Links prüfen. Erst nach Rückmeldung aller Leser die Schreibphase beginnen.
3. **Anlegen.** Bei freigegebener Neuanlage erstellen B01 bis B06 jeweils einen separaten Entwurf mit eindeutiger Kennung und kontrollieren den Inhaber. B03 wählt Organisation A. B07 prüft die Verweigerung. Die Koordination hält Titel und Link der neu angelegten Entwürfe fest.
4. **Ändern und Löschen.** Pro Kopie genau einen schreibenden Agenten einteilen. Nach Neuladen gespeicherte Werte und unveränderten Inhaber prüfen. Bei verweigerten Aktionen bestätigt ein berechtigter zweiter Agent den unveränderten Zustand. Eine ausgeblendete Schaltfläche belegt nur das Verhalten der Oberfläche.
5. **Übertragen.** Pro Zeile der folgenden Tabelle eine frische Kopie verwenden. Erst nach bestätigtem Abschluss prüft der empfangende Agent. Bei „Im Abgleich“ den Status prüfen und keine zweite Übertragung starten.
6. **Abschluss.** Offene Abgleiche und Abweichungen sammeln. Nur ausdrücklich zur Bereinigung freigegebene Laufdaten entfernen. Gemeinsame Ausgangsdaten und Konten erhalten.

| Auftrag | Ausführung | Gegenprüfung nach Neuladen |
| --- | --- | --- |
| Person → Person | B02 überträgt P02 an B03. | B02 verliert den Zugriff, B03 gewinnt ihn. |
| Person → eigene Organisation | B04 überträgt P04 an B. | B05 sieht den Inhalt in B, nach Wechsel zu A entfällt der Zugriff. |
| Person → andere Organisation | B06 überträgt P06 an B. | B06 kann weiter lesen, verliert Bearbeiten und Löschen. B05 prüft in B. |
| Organisation → Person | B04 überträgt OA an B02. | B02 gewinnt Zugriff, B03 verliert ihn trotz Mitgliedschaft in A. |
| Organisation → Organisation | B05 überträgt in A eine Kopie von OA an B. | B05 verliert in A den Zugriff und erhält ihn in B zurück. |
| Sammelübertragung | B04 wählt zwei Kopien von OB über mehrere Seiten aus und lässt eine dritte abgewählt. Vor der Bestätigung prüfen, dass A als aktive Organisation derselben Instanz ein zulässiges [Transferziel](../reference/content-ownership-transfer.md) ist. Fehlt A in der Zielauswahl, den Fall als blockiert melden. | B03 prüft beide neuen Zuordnungen zu A. B04 bestätigt den unveränderten dritten Inhaber und jedes Einzelergebnis. |

Bei jedem erfolgreichen Transfer müssen Datensatz-ID und fachliche Inhalte erhalten bleiben. Inhaberanzeige, Liste und Detailzugriff bei Quelle und Ziel erneut prüfen. Bei Abbruch oder Ablehnung muss der ursprüngliche Inhaber bestehen bleiben. Normales Speichern darf keinen Transfer auslösen.

### Lesemodus nach dem Inhaberwechsel eines Ortes

Beim Wechsel von A zu B02 den Ort vorab auch mit B06 öffnen. Nach dem Wechsel die offene Ansicht mit einem neuen Listenaufruf und dem Direktlink vergleichen. B06 darf den Ort weiterhin lesen. Nach erneutem Abruf müssen „Ort ansehen“, gesperrte Felder für Name und Sichtbarkeit sowie die fehlende Speicheraktion zusammenpassen. „Handeln als“ bezeichnet den verwendeten Zugang. Der neue Inhaber steht separat im Inhaberbereich. B02 muss den Ort weiterhin bearbeiten können.

Für den Suchvergleich einen bereits indexierten, sichtbaren Testort verwenden. Ein verborgener Entwurf eignet sich nur für Liste und Detail. Nach einem fehlgeschlagenen Abgleich Laufreferenz und Zeitpunkt festhalten. Beim nächsten erfolgreichen Abgleich darf der Ort für B03 weder über eine alte Seite noch über einen früheren Suchtreffer wieder zugänglich werden. B06 muss ihn genau einmal sehen.

### Konflikte beim Inhaberwechsel

Bei `identity_conflict` den Transfer anhalten. Nach dem Neuladen prüfen Quelle und Ziel den Zugriff und den angezeigten Inhaber. Bei einer Sammelaktion jeden Eintrag einzeln bewerten. Eine Ablehnung belegt für sich allein keine Dublette.

- [Mainserver #446](https://github.com/smart-village-solutions/smart-village-app-mainserver/issues/446) behandelt die interne Unterscheidung der Ablehnungsgründe. Die Koordination übergibt unklare Fälle zur getrennten technischen Prüfung. Die Browserprofile bleiben in der Oberfläche.
- [Mainserver #447](https://github.com/smart-village-solutions/smart-village-app-mainserver/issues/447) verfolgt Konflikte bei redaktionellen Nachrichtenentwürfen. Persönliche und organisatorische Wechsel mit freigegebenen Kopien getrennt prüfen. Einen erfolgreichen Kontrollfall derselben Sammelaktion festhalten, falls vorhanden.

### Kopiervorlage für einen Agentenauftrag

> Übernimm als studio-browser-user [B-Kennung] in [Organisation] auf Teststadt Dev für [Lauf]. Dein Anliegen ist [Aufgabe]. Erlaubt sind [Aktionen] ausschließlich an [Testkennungen]. Halte bei [Haltepunkt] an. Berichte der Koordination deinen Weg, den sichtbaren Zustand und offene Fragen. Warte vor der Gegenprüfung mit [Gegenkonto] auf die Übergabe.

**Beispiel für eine Übergabe nach Schreibfreigabe.** Kim und Sam öffnen in ihren getrennten Sitzungen den zugewiesenen Link zu `DEV-42-news-P02-B02-an-B03` und berichten unabhängig über den Ausgangszustand. Nur Kim erhält den Auftrag, genau diese Kopie an B03 zu übertragen. Nach eindeutiger Bestätigung durch Kim lässt die Koordination beide die offene Ansicht prüfen und neu laden. Anschließend vergleicht sie Inhaber, Zugriff und Datensatz-ID aus beiden Rückmeldungen. Bei unklarem Ausgang bleibt der Auftrag offen.

| Lauf / Build | Konto / aktive Org. | Typ / Testkennung | Aktion | Soll | Ist nach Neuladen | Ergebnis | Gegenprüfung / Beleg |
| --- | --- | --- | --- | --- | --- | --- | --- |
| … | … | … | … | … | … | … | … |

Ergebnisse je Fall als **bestanden**, **fehlgeschlagen**, **blockiert** oder **nicht anwendbar** melden. Eine erwartete Verweigerung gilt als bestanden, wenn sie beobachtet wurde. Fehlende Voraussetzungen sind blockiert. Belege nur mit synthetischen Kennungen und ohne personenbezogene Daten, Zugangsdaten oder Sitzungstoken weitergeben.

## Weiterführende Dokumentation

- [Browser-Testgrundlage für Studio-Instanzen](./studio-instanz-browser-testgrundlage.md)
- [Inhaber von Inhalten übertragen](../reference/content-ownership-transfer.md)
- [Berechtigungskatalog](../../packages/core/src/iam/permission-catalog.ts)
