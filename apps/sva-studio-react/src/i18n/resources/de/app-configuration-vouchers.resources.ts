/**
 * Texts of the voucher page under App › Module (#2191). Labels and hints follow the spec
 * `add-app-vouchers-configuration` (decisions 8, 10, 11) and the Figma page „App · Gutschein“;
 * texts without a source are ours and listed as open questions in the PR.
 */
export const appConfigurationVouchersDEResources = {
  title: 'Gutscheine',
  titleReadOnly: 'Gutscheine ansehen',
  description: 'Legt fest, welche Kacheln die Gutschein-Startseite der App zeigt und was sie öffnen.',
  readOnly:
    'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Gutschein-Startseite bearbeiten“.',
  unreadable:
    'Die Datei „voucherHome“ enthält keine Liste von Kacheln und wird nicht unterstützt. Das SVS-Team prüft sie im Mainserver.',
  empty: {
    title: 'Kacheln auf der Gutschein-Startseite',
    description: 'Jede Kachel öffnet eine Gutscheinliste. Die Reihenfolge ist die in der App.',
    text: 'Für diese App-Version gibt es noch keine Kacheln. Die Gutschein-Startseite zeigt dann nur den Text und die Anmeldung. Kacheln richtet das SVS-Team ein.',
  },
  conflictTitle: 'Die Gutschein-Kacheln wurden inzwischen an anderer Stelle geändert',
  tiles: 'Gutschein-Kacheln',
  tileFallback: 'Kachel {{n}}',
  position: 'Kachel {{n}} von {{total}} in der App.',
  opensList: 'Öffnet eine Gutscheinliste.',
  otherTarget: {
    title: 'Diese Kachel öffnet keine Gutscheinliste',
    text: 'Sie führt in der App zu „{{target}}“. Solche Kacheln zeigt das Studio nur an. Beim Speichern bleiben sie unverändert.',
    routes: { Map: 'Karte' },
  },
  image: {
    change: 'Bild ändern',
    choose: 'Bild auswählen',
    none: 'Kein Bild ausgewählt',
  },
  fields: {
    tile: {
      label: 'Kachelbild',
      icon: 'Diese Kachel zeigt ein Symbol, das Bild wird nicht genutzt.',
    },
    accessibilityLabel: {
      label: 'Text für Screenreader',
      help: 'Beschreibt die Kachel für Menschen, die das Bild nicht sehen. Pflicht.',
      personalization:
        'Ist in der App die persönliche Anordnung aktiv, setzt eine Änderung die Anordnung dieser Kachel zurück.',
    },
    title: {
      label: 'Titel der Gutscheinliste',
      help: 'Steht oben in der Liste, die die Kachel öffnet. Höchstens 200 Zeichen.',
    },
    headerImage: {
      label: 'Bild der Gutschein-Startseite (optional)',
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
      help: 'Die Liste zeigt höchstens so viele Gutscheine. Weitere erscheinen nicht. Höchstens 50.',
      unit: 'Gutscheine',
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
    labelUnreadable:
      'Der Text für Screenreader ist in der Datei nicht lesbar. Diese Kachel lässt sich erst ändern, wenn das SVS-Team ihn im Mainserver korrigiert.',
    reloadAfterChange: 'Diese Angabe passt nicht mehr zum Stand im Mainserver. Bitte laden Sie die Seite neu.',
  },
};
