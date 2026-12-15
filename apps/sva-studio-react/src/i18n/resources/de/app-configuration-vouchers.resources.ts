/**
 * Texts of the voucher page under App › Module (#2191). Labels and hints follow the spec
 * `add-app-vouchers-configuration` (decisions 8, 10, 11) and the Figma page „App · Gutschein“;
 * texts without a source are ours and listed as open questions in the PR.
 */
export const appConfigurationVouchersDEResources = {
  title: 'Gutscheine',
  titleReadOnly: 'Gutscheine ansehen',
  description: 'Legt fest, wie die Kacheln der Gutschein-Startseite aussehen und welche Gutscheine ihre Liste zeigt.',
  readOnly:
    'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Gutschein-Startseite bearbeiten“.',
  unreadable:
    'Die Datei „voucherHome“ enthält keine Liste von Kacheln und wird nicht unterstützt. Das SVS-Team prüft sie im Mainserver.',
  empty: 'Die Gutschein-Startseite zeigt keine Kacheln. Kacheln legt das SVS-Team im Mainserver an.',
  conflictTitle: 'Die Gutschein-Kacheln wurden inzwischen an anderer Stelle geändert',
  tiles: 'Gutschein-Kacheln',
  tileFallback: 'Kachel {{n}}',
  cardDescription: 'Kachel auf der Gutschein-Startseite und die Gutscheinliste, die sie öffnet.',
  otherTarget: {
    title: 'Diese Kachel öffnet keine Gutscheinliste',
    text: 'Sie lässt sich hier nur ansehen. Ihre Angaben pflegt das SVS-Team im Mainserver.',
  },
  image: {
    change: 'Bild ändern',
    choose: 'Bild wählen',
    none: 'Kein Bild',
  },
  fields: {
    tile: {
      label: 'Kachelbild',
      help: 'Wird nur gezeigt, wenn die Kachel kein Symbol hat.',
      icon: 'Diese Kachel zeigt ein Symbol, das Bild wird nicht genutzt.',
    },
    accessibilityLabel: {
      label: 'Text für Screenreader',
      help: 'Liest der Screenreader für die Kachel vor. Pflicht, sobald Sie etwas an dieser Kachel ändern.',
      personalization: 'Eine Änderung setzt die persönliche Anordnung dieser Kachel in der App zurück.',
    },
    title: {
      label: 'Titel der Gutscheinliste',
      help: 'Steht in der Kopfzeile der Liste, die die Kachel öffnet.',
      missing: 'Ohne Angabe bleibt die Kopfzeile leer.',
    },
    headerImage: {
      label: 'Bild der Gutschein-Startseite (optional)',
      help: 'Erscheint oben auf der Gutschein-Startseite, nachdem sich jemand über „Anmelden“ in der Liste dieser Kachel angemeldet hat. In der Liste selbst ist es nicht zu sehen.',
    },
    showFilter: {
      label: 'Kategorie-Auswahl über der Liste zeigen',
      help: 'Über der Liste erscheint eine Auswahl, mit der man Gutscheine nach Kategorie filtert.',
      missing: 'Ohne Angabe gilt: Auswahl wird gezeigt.',
      fixedCategory:
        'Die Liste ist auf eine Kategorie festgelegt. Ab App 4.3.0 blendet die App die Auswahl dann aus.',
    },
    limit: {
      label: 'Höchstzahl angezeigter Gutscheine',
      help: 'Die Liste zeigt höchstens so viele Gutscheine. Weitere erscheinen nicht.',
      missing: 'Die Liste zeigt alle Gutscheine.',
      placeholder: 'alle',
    },
    order: {
      label: 'Sortierung',
      missing: 'Ohne Angabe gilt: Neueste zuerst.',
      null: 'In der Datei steht kein Wert (null).',
      nullInline: 'kein Wert (null)',
      choose: 'Bitte wählen',
      custom: 'Eigene Sortierung ({{value}})',
      options: {
        createdAt_DESC: 'Neueste zuerst',
        createdAt_ASC: 'Älteste zuerst',
        title_ASC: 'Titel A–Z',
        title_DESC: 'Titel Z–A',
        updatedAt_DESC: 'Zuletzt geändert zuerst',
      },
    },
  },
  more: {
    label: 'Weitere Angaben aus der Datei',
    opens: 'Öffnet: {{target}}',
    voucherList: 'Gutscheinliste',
    fixedCategory: 'Feste Kategorie: {{id}}',
    categories: 'Kategorien: {{count}} hinterlegt',
    kept: 'Diese Angaben bleiben beim Speichern erhalten und lassen sich hier nicht ändern.',
  },
  conflict: {
    list: 'Gutschein-Kacheln',
    listValue: 'Kacheln: {{count}}',
    listMine: 'geänderte Kacheln: {{count}}',
    listCurrent: 'Kacheln: {{count}}, inzwischen geändert',
    listHelp:
      'Die Kacheln wurden im Mainserver geändert und lassen sich nicht einzeln zuordnen. Übernehmen Sie den Stand im Mainserver und bearbeiten Sie die Kacheln danach erneut.',
    key: '{{tile}}: {{field}}',
  },
  errors: {
    labelRequired: 'Bitte einen Text für Screenreader angeben.',
    reloadAfterChange: 'Diese Angabe passt nicht mehr zum Stand im Mainserver. Bitte laden Sie die Seite neu.',
  },
};
