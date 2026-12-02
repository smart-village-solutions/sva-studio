## Entscheidungen

`manifestVersion: "2"` bezeichnet weiterhin den geprüften App-Vertrag. Die bestehende Manifest-UUID bezeichnet den unveränderlichen Quellenstand. Die Eindeutigkeit wird von Vertrag/Version auf Vertrag/Version/Digest erweitert. Neue Revisionstabellen oder mutable Quellenkopien sind nicht nötig.

Der Import sperrt den vorhandenen globalen Entwurf. Nur ein mit dessen erwarteter Revision übereinstimmender Quellenwechsel darf speichern. Ein identischer bereits aktueller Import ist ohne erneuten Schreibzugriff wiederholbar. Verschiedene konkurrierende Imports mit derselben erwarteten Draftrevision ergeben einen Gewinner und einen Konflikt.

Deutsche Werte mit Herkunft `default` folgen neuen Entwicklerdefaults. Manuelle deutsche Werte und fremdsprachige Werte bleiben erhalten. Ihre vorhandenen Quell-Digests entscheiden über Aktualität. Ein Basiswechsel vereinigt bisherige und angeforderte Sprachen, das explizite Entfernen von Sprachen bleibt Aufgabe des bestehenden Sprachauswahlpfads.

Format-2-Export und -Delivery prüfen den Vertrag statt einer einzigen Inhaltsprüfsumme. Die bekannten Funktionsschlüssel, Argumente und Typen sowie die vier bestehenden literalen Platzhaltertexte bleiben fest geprüft. Neue normale Strings und Stringarrays ohne neue technische Funktionsverträge sind zulässig. Unsichere/mehrdeutige Pfade, neue Funktionsformen, Typ-/Platzhalteränderungen vorhandener Schlüssel und entfernte App-Schlüssel sind keine kompatiblen Quellenwechsel.

Die geprüfte Format-2-App-Kompatibilität bleibt `minVersion: "5.0.0"` ohne `maxVersion`. Änderungen dieser technischen Grenze gehören zu einem gesondert geprüften Format-/App-Vertrag und nicht zu einem normalen Textupload.

Die 1860 Schlüssel und Werttypen der geprüften Format-2-Ausgangsbasis sind auch beim Erstimport oder Wechsel von Format 1 erforderlich. Die reine Schlüsselliste im bestehenden Core-Exportpfad sichert diesen Mindestvertrag unabhängig vom aktuellen Entwurf ab; zusätzliche normale Beschriftungen benötigen keinen Eintrag in dieser Liste.

## Invarianten und Nachweise

| Invariante                                                       | Nachweis                                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Alte Manifestzeilen und versiegelte Textstände ändern sich nicht | PostgreSQL-Integration und bestehende Release-Checksum-/RLS-Tests                     |
| Ein Upload verändert noch keine App                              | Bestehende getrennte Versiegelung/Freigabe, keine Änderung am Publikationspfad        |
| Normale Labelergänzungen benötigen keinen neuen Studio-Code      | Format-2-Export/Delivery-Test mit zusätzlichen Labels und demselben `manifestVersion` |
| Redaktion, Maschinenwerte und Sprachen bleiben erhalten          | Import-/Basiswechseltests, geänderte Defaultquelle wird als veraltet erkannt          |
| Eine verspätete Providerantwort überschreibt keinen neuen Stand  | Bestehende Manifest-/Basis-/Draft-/Lease-Bindungen vor Batchübernahme                 |
| Nur ein konkurrierender Quellenwechsel gewinnt                   | Echte parallele PostgreSQL-Transaktionen                                              |

## Rollout und Rückweg

Migration 0126 wird vor dem neuen App-Code über den regulären Build-/Promote-Pfad ausgeführt. Vor Staging sind Backup und die vorhandenen Deployment-Gates Pflicht. Es werden keine Quelldaten oder alten Textstände gelöscht. Ein Schema-Down ist nach mehreren Quellenständen derselben Formatversion absichtlich blockiert, statt Daten zu verwerfen. Ein Rückweg darf nur bestehende unveränderte Textstände nutzen; die alte Software unterstützt neu importierte Quellen noch nicht für die Auslieferung.

## Prozessreview

Ein unabhängiges Review hat Importidentität, feste Export-Prüfsummen, nicht aktualisierte deutsche Defaults und verlorene Sprachauswahl als zusammengehörige Lücken identifiziert. Diese vier Punkte gehören in diesen Lieferabschnitt. Die vorhandenen Job- und Release-Sicherungen werden weiterverwendet.
