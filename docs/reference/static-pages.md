# Statische Seiten im Studio

Unter **Inhalte → Statische Seiten** stehen die öffentlichen HTML-Seiten der ausgewählten Kommune. Die Varianten sind auch in **Alle Inhalte** sichtbar. Der Seitenschlüssel in jeder Zeile öffnet die konkrete Variante. Suche, Variantenfilter und Seitengröße bleiben beim Zurückkehren über den Breadcrumb erhalten. Mit einer Mindest-App-Version steht diese beim Seitenschlüssel. Die Variantenübersicht aus der Detailansicht kennzeichnet zusätzlich die aktuellste Variante.

**Inhalt erstellen → Statische Seiten** öffnet einen Onepager mit Seitenschlüssel, Rich-Text-Inhalt, Vorschau und optionaler Mindest-App-Version. Die Abschlussleiste mit **Seite veröffentlichen** bleibt beim Scrollen erreichbar. Eine leere Mindest-App-Version erzeugt die Standardvariante. Durch die Veröffentlichung wird die Seite im Mainserver öffentlich abrufbar. Die App-Navigation oder Fachfunktion verlinkt weiterhin über den Seitenschlüssel.

## Detailansicht

- **Inhalt** gruppiert die Variantenauswahl und **Neue Variante aus dieser erstellen** in einer Fläche. Rich-Text-Editor und Vorschau gehören zur Fläche **Text und Vorschau**. **Änderungen veröffentlichen** betrifft die geöffnete Variante. Mit **Abbrechen** kannst du unveröffentlichte Änderungen verwerfen und auf derselben Variante zum veröffentlichten Stand zurückkehren. Der Variantenwechsel berücksichtigt unveröffentlichte Änderungen. Vorhandene Schlüssel und Mindest-App-Versionen sind schreibgeschützt.
- **Verwaltung** zeigt die Inhaberschaft und die verfügbaren Varianten als eigene Flächen. Berechtigte Personen können sämtliche Varianten gemeinsam übertragen oder einzelne Varianten nach Anzeige der Fallback-Wirkung löschen.
- **Historie** zeigt die vom Studio beobachteten Veröffentlichungen, Löschungen und Inhaberwechsel. Die Mindest-App-Version ist unabhängig von der Historie.

Die App wählt die höchste gespeicherte Mindestversion, die ihre eigene Version unterstützt. Sofern vorhanden, greift die Standardvariante, falls keine versionierte Variante passt.

## Rollen und Abgleich

Lesen, Erstellen, Bearbeiten und Löschen haben eigene Plugin-Actions. Für Bearbeiten und Löschen gelten **Alle** in der autorisierten Kommune, **Meine Organisation** für eigene und der aktiven Organisation zugeordnete Seiten sowie **Nur meine** für die persönliche Zuordnung. Ohne belegte Zuordnung ist für Änderungen **Alle** erforderlich. Die Übertragung an einen aktiven persönlichen Account oder eine Organisation derselben Studio-Instanz erfordert `content.transferOwnership`. [Inhaber von Inhalten übertragen](./content-ownership-transfer.md)

Der Mainserver bleibt führend für HTML, IDs und Varianten. Studio autorisiert Änderungen anhand einer instanzgebundenen Seitenreferenz mit bestätigten Varianten-IDs. Vorlage und Löschziel werden frisch gelesen. Der Mainserver wird nach einem Schreibvorgang unabhängig rückgelesen. Bei unklarem Ausgang prüft die Redaktion den aktuellen Bestand. Ein Fresh Read erkennt bereits sichtbare Änderungen. Eine Fremdänderung zwischen Vergleich und Mutation kann weiterhin eintreten.

Bestätigte Ablehnungen lassen den Entwurf zur Korrektur offen. Studio zeigt an, wenn Mainserver die Änderung bestätigt hat, aber Studio die Zuordnung oder den Eintrag in der Historie nicht speichern konnte. In der Historie kann dadurch eine Lücke bleiben. Berechtigte Personen können eine neu angelegte, noch unzugeordnete Seite im Tab **Verwaltung** zuordnen.

Bestands-HTML, das der visuelle Editor verändern würde, öffnet Studio schreibgeschützt in der HTML-Ansicht. Eine Kopie lädt den aktuellen Mainserver-Stand als Vorlage. Mindest-App-Versionen müssen größer als null sein.
