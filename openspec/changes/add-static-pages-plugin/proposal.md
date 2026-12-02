# Statische Seiten im Studio verwalten

## Ziel

Das optionale Plugin `static-pages` übernimmt die Redaktion vorhandener und neuer öffentlicher HTML-Seiten aus dem bisherigen CMS. Das Studio verwendet die bestehende Mainserver-GraphQL-API. [Studio-Issue #1439](https://github.com/smart-village-solutions/sva-studio/issues/1439)

## Umfang

- Tabelle, Onepager, Detail mit Inhalt, Verwaltung und Historie, frei wählbare neue Schlüssel und versionierte HTML-Varianten.
- Bearbeiten und Löschen mit getrennten IAM-Actions und den Scopes `all`, `organization` und `own`. Die Inhaberschaft einer Seite gilt für alle Varianten und kann im Studio übertragen werden.
- Readback nach Mainserver-Mutationen mit exakter Varianten-ID und Ergebnisabgleich bei unklarem Ausgang.
- Betroffen sind das Feature-Plugin, Plugin-Katalog und Host-Routen, Mainserver-Adapter, erforderliche IAM-Anbindung sowie Tests und Dokumentation. JSON-Konfigurationen, das alte CMS und die App sind außerhalb des Lieferumfangs.
- Architekturbezug: arc42 03 (Mainserver-Grenze), 05 (Plugin und Host), 06 (Abläufe), 08 (Autorisierung und Historie), 10 (Nachweise) und 11 (externe Konkurrenz).
