# Speicherfeedback in Studio-Formularen

## Grundsatz

Normale Create- und Update-Aktionen melden ihren Zustand im sichtbaren Formular. Solange das Formular bearbeitbar bleibt, zeigt der Speichern-Button nacheinander `Speichern`, `Wird gespeichert…` und für zwei Sekunden `✓ Gespeichert`. Für abgeschlossene Verwaltungsanlagen zeigt dieselbe Seite ein Ergebnis mit einem Link zum neuen Datensatz. Dafür werden keine Toasts, Modals oder Overlays verwendet.

Validierungsfehler bleiben am jeweiligen Feld und werden über die bestehenden `StudioField`- und Form-Bridge-Primitives semantisch mit dem Control verknüpft. Technische, API- und Serverfehler erscheinen dagegen als persistenter Alert im betroffenen Formular oder Bereich.

## Gemeinsame Primitives

`@sva/studio-ui-react` stellt folgende Bausteine bereit:

- `StudioSaveButton` rendert den kontrollierten Zustand `idle`, `saving` oder `saved` mit stabiler Mindestbreite und höflicher Live-Region.
- `useStudioSaveFeedback` verwaltet den Zwei-Sekunden-Erfolgszeitraum, Timer-Cleanup, Dirty-Reset und den Schutz vor verspäteten Request-Abschlüssen.
- `StudioPersistentFormError` zeigt technische Fehler persistent mit `role="alert"` und optionaler konkreter Retry-Aktion.

Labels werden vom Host oder Plugin übersetzt übergeben. Das UI-Package besitzt keine Abhängigkeit auf ein bestimmtes i18n-System. Mutation, fachliches Fehlermapping und Dirty-/Reset-Semantik verbleiben im jeweiligen Formular.

## Save-Lifecycle

Ein Formular startet jeden zulässigen Submit mit `beginSaving()` und reicht die zurückgegebene Operations-ID an `markSaved()` oder `markFailed()` weiter. Nur der aktuelle Request darf den sichtbaren Zustand abschließen. Während `saving` verhindert der Button einen weiteren Submit.

Nach einem erfolgreichen Update bleiben der Datensatz, der aktive Reiter und die aktuelle Maske geöffnet. Das Formular übernimmt den gespeicherten Stand und ruft `markSaved()` auf. Eine spätere Eingabe ruft `markDirty()` auf und beendet den Erfolgszustand sofort. Ein technischer Fehler ruft `markFailed()` auf. Die persistente Fehlermeldung verschwindet weder per Timer noch allein durch Dirty-State-Änderungen. Ein expliziter neuer Submit kann sie durch den sichtbaren `saving`-Zustand ersetzen. Bei erneutem Fehlschlag erscheint die aktuelle Fehlermeldung wieder, bei Erfolg der `saved`-Zustand.

## Create-zu-Detail-Übergang

Der One-Pager eines Standard-Inhaltstyps navigiert nach erfolgreicher Neuanlage auf die kanonische Detailroute des erzeugten Datensatzes. Der einmalige `saved`-Zustand wird an die Datensatz-ID gebunden im transienten Router-History-State übergeben und auf der Zielroute per Replace konsumiert. Search-Parameter, Datensatzfelder, Session Storage und langlebige globale Stores sind dafür nicht zulässig.

Eigenständige Verwaltungsformulare zeigen nach der Anlage das Ergebnis auf derselben Seite. Ein Link mit „Details öffnen“ führt bei Bedarf zum erzeugten Datensatz. Der abgeschlossene Anlegevorgang kann aus der Erfolgsmeldung nicht erneut abgeschickt werden. Untergeordnete Dialoge können sich nach erfolgreicher Anlage schließen und ihren Elternbereich aktualisieren.

## Sichere Retries und partielle Ergebnisse

Eine Retry-Aktion darf nur angeboten werden, wenn die Wiederholung fachlich sicher ist. Während des Retry bleibt der bisherige Fehler sichtbar oder wird eindeutig durch den laufenden `saving`-Zustand ersetzt; ein erneuter Fehlschlag muss wieder persistent erscheinen.

Wenn der Primärwrite erfolgreich war, aber ein erforderlicher Folgeschritt scheitert, darf der Button nicht `Gespeichert` anzeigen. Im News-Editor wiederholt der Retry für fehlgeschlagene Medienreferenzen ausschließlich deren idempotente Synchronisierung und nicht den bereits erfolgreichen Inhaltswrite.

## Abgrenzung zu Toasts

Toasts sind nur für Aktionen ohne geeigneten stabilen Kontext vorgesehen, etwa `Link kopiert`, `Export gestartet` oder `Eintrag dupliziert`. Delete/Undo, destruktive Bestätigungen sowie Job- und Progress-Feedback besitzen eigene OpenSpec-Changes und werden nicht über den Save-Vertrag verallgemeinert.

## Referenzflüsse und weitere Migration

`/interfaces` ist der Host-Referenzfluss, der News-Editor der Plugin-Referenzfluss. Die vollständige klassifizierte Migration ist in [studio-save-action-inventory.md](./studio-save-action-inventory.md) dokumentiert. Plugins führen keine eigenen Save-Timer, Basis-Save-Buttons oder globalen Feedback-Renderer ein.
