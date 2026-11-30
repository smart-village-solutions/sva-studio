# Change: Einzelne Abfuhrtermine ersatzlos streichen

## Why

Die Redaktion muss für eine turnusbasierte Tour eine einzelne geplante Abfuhr streichen können. Bei Bio.11.A.5 wurde der Jahresanfang bereits über den Tourstart am 15. Januar 2027 abgebildet. Für den Ausfall mitten im Jahr verlangt die bestehende tourbezogene Erfassung ein Ersatzdatum.

## What Changes

- Der vorhandene Jahreskalender, die Tourenliste und der Tab **Terminänderungen** führen zur selben Erfassungsansicht. Dort wählt die Redaktion **Verschieben** oder **Ersatzlos streichen**.
- Eine Ausfallregel gilt für genau eine Tour und deren vollständiges ursprüngliches Abfuhrdatum. Sie wirkt auch auf bereits verschobene Abholungen und ist über **Ausfall aufheben** rückgängig zu machen.
- Studio, öffentliche Kalenderausgaben, Mainserver-Projektion und noch nicht zur Zustellung übernommene E-Mail-Erinnerungen berücksichtigen die Ausnahme. Bestehende Verschiebungen und ihre Folgeeffekte können bei einer Aufhebung wieder beziehungsweise weiterhin wirksam sein.
- Datenaustausch und Tourenzusammenführung erhalten die fachliche Bedeutung. Die Jahresübernahme kopiert einen einmaligen Ausfall nicht in das Zieljahr.

Der Lieferumfang umfasst einzelne Abholungen gespeicherter turnusbasierter Touren einschließlich Turnusvorlagen. Individuelle und bedarfsabhängige Touren behalten ihre direkte Terminpflege. Ausfälle für mehrere Touren, wiederkehrende Ausfälle, automatische Ausfallnachrichten sowie Änderungen an Bio.11.A.5 oder anderen produktiven Tourdaten liegen außerhalb dieses Changes.

## Impact

- Bestehende Fähigkeiten `waste-management` und `public-waste-calendar`
- Studio-Plugin, gemeinsamer Waste-Vertrag, Waste-Runtime, öffentlicher Waste-Web-Stack und zentrale Datenbankdokumentation zum externen Waste-Schema
- arc42 [05 Bausteinsicht](../../../docs/architecture/05-building-block-view.md) für Terminprojektionen und [08 Querschnittliche Konzepte](../../../docs/architecture/08-cross-cutting-concepts.md) für E-Mail-Versandgrenze und Release-Reihenfolge

Die Arbeitsfolge und die geplanten Nachweise stehen in [tasks.md](tasks.md). [design.md](design.md) begründet Persistenz, Projektion, Versandgrenze und Aktivierungsreihenfolge.
