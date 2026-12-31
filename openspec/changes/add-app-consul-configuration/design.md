# Technischer Entwurf: Bürgerbeteiligung / Consul

## Bestand

| Quelle | Verbraucher | Einstufung |
| --- | --- | --- |
| kein Pfad in `globalSettings` oder statischen JSONs | – | – (#2204 Z. 19) |
| Build: `secrets[namespace].consul` | `src/ConsulClient.tsx` Z. 9–12 | keine App-Konfiguration |

## Entscheidungen

1. **Keine Modulseite.** Kein leeres Formular, kein Settings-Key aus dem Modulnamen (#2204 Z. 19; Carsten, 14.12.2026).
2. **Navigation.** Einträge auf Consul-Screens gehören zur Navigation ([#2183](https://github.com/smart-village-solutions/sva-studio/issues/2183)) (#2204 Z. 19).
