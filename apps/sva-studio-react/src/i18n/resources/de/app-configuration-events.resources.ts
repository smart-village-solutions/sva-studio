/**
 * Texts of the events page under App › Module (#2189). Labels and help texts follow the Figma
 * frames 01–06 (Figma over spec, decided 10.12.2026); texts without a frame are ours and listed as
 * open questions in the PR.
 */
export const appConfigurationEventsDEResources = {
  title: 'Events',
  titleReadOnly: 'Events ansehen',
  description: 'Legt fest, wie die App Veranstaltungen in Liste, Kalender und Detailansicht zeigt.',
  readOnly:
    'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Event-Einstellungen der App bearbeiten“.',
  areas: 'Event-Bereiche',
  conflictTitle: 'Die Event-Einstellungen wurden inzwischen an anderer Stelle geändert',
  list: {
    tab: 'Liste und Kalender',
    description: 'Wie die Veranstaltungsliste und der Kalender aussehen.',
    toggle: 'Umschalter „Liste / Kalender“ anbieten',
    toggleDefault: 'Ohne Angabe gilt: nur die Liste, kein Umschalter.',
    subList: 'Termine des Tages unter dem Kalender zeigen',
    subListHelp:
      'Tippt man im Kalender auf einen Tag, stehen dessen Veranstaltungen direkt darunter.',
    subListOff: 'Ausgeschaltet öffnet sich dafür eine eigene Liste.',
    dotCount: 'Punkte pro Tag im Kalender',
    dotCountUnit: 'Punkte',
    dotCountHelp: 'Ein Punkt je Veranstaltung, höchstens so viele.',
    dotCountDefault: 'Ohne Angabe: 5.',
    dotCountNull: 'Die App zeigt dann keine Punkte.',
    limit: 'Veranstaltungen pro Ladevorgang',
    limitUnit: 'Veranstaltungen',
    limitHelp:
      'So viele lädt die Übersicht auf einmal, weitere beim Scrollen. Gilt nur für die Liste, die über den Bereich „Veranstaltungen“ auf der Startseite geöffnet wird.',
    limitDefault: 'Ohne Angabe: 15.',
    limitNull: 'Der Standard von 15 greift dann nicht.',
    homeHiddenTitle: 'Wirkt derzeit nicht',
    homeHiddenText: 'Der Bereich „Veranstaltungen“ ist auf der Startseite ausgeblendet.',
    sourcesTitle: 'Weitere Inhalte im Kalender',
    sourceItem: '„{{type}}“',
    sourcesText:
      'In Liste und Kalender, im Bereich „Veranstaltungen“ auf der Startseite und im Veranstaltungs-Widget erscheinen außerdem Einträge aus {{types}}. Das ist in der Datei hinterlegt und lässt sich hier nicht ändern.',
    sourcesUnreadable: 'Die Angabe in der Datei ist nicht lesbar und bleibt unverändert.',
  },
  detail: {
    tab: 'Detailansicht',
    description: 'Wie eine einzelne Veranstaltung ihre Termine zeigt.',
    numToRender: 'Termine zuerst anzeigen',
    numToRenderUnit: 'Termine',
    numToRenderHelp:
      'Hat eine Veranstaltung mehr Termine, erscheint darunter ein Button für die übrigen.',
    numToRenderDefault: 'Ohne Angabe: 15.',
    numToRenderNull: 'Die App zeigt dann keine Termine.',
    showMore: 'Text des Buttons für weitere Termine',
    showMorePlaceholder: 'Mehr anzeigen',
    showMoreDefault: 'Ohne Angabe: „Mehr anzeigen“.',
    showMoreNull: 'Die App zeigt den Button dann ohne Text.',
  },
  report: {
    tab: 'Veranstaltung melden',
    title: 'Veranstaltung melden',
    description:
      'Hinweis über der Veranstaltungsliste und ein Button, mit dem Bürgerinnen und Bürger eigene Veranstaltungen melden.',
    introText: 'Hinweis über der Liste (optional)',
    introTextHelp: 'Erscheint oben in der Veranstaltungsliste.',
    button: 'Button „Veranstaltung melden“',
    buttonUnknown: 'Unbekannte Einstellung',
    buttonNone: 'Kein Button',
    buttonTop: 'Über der Liste',
    buttonBottom: 'Unten, schwebend',
    buttonTopHelp: '„Über der Liste“ braucht einen Link.',
    buttonTitle: 'Beschriftung des Buttons',
    target: 'Ziel des Buttons',
    targetLink: 'Link öffnen',
    targetForm: 'Formular in der App',
    url: 'Link',
    urlHelp: 'Muss mit https:// beginnen.',
    formIntro: 'Einleitung im Formular (optional)',
    formIntroHelp: 'Steht oben im Meldeformular der App.',
    formIntroHtml: 'Die Einleitung enthält Formatierungen, die das Studio nicht bearbeiten kann.',
    formIntroCurrent: 'Bisherige Einleitung',
    cancelRemove: 'Entfernen abbrechen',
    replace: 'Ersetzen',
    cancelReplace: 'Ersetzen abbrechen',
    removing: 'Wird beim Speichern entfernt',
    removeTitle: 'Einleitung des Formulars wird entfernt',
    removeText: 'Die Einleitung enthält Formatierungen. Sie wird beim Speichern entfernt.',
    removeConfirm: 'Einleitung entfernen',
    removeCancel: 'Abbrechen',
    olderApps: 'In Apps vor 4.0.3 erscheint der Button immer über der Liste und nur mit Link.',
    legacyButton: 'In Apps vor 4.0.3 erscheint hier ein Button über der Liste.',
    unknownButton:
      'Unbekannte Einstellung in der Datei. Das SVS-Team korrigiert sie im Mainserver.',
    invalidStock:
      'Dieser Wert entspricht nicht den Regeln und wird erst bei einer Änderung geprüft.',
  },
  errors: {
    titleRequired: 'Bitte eine Beschriftung angeben.',
    urlRequired: 'Bitte einen Link angeben.',
    htmlReplaceRequired: 'Die Einleitung enthält HTML. Bitte zuerst „Ersetzen“ wählen.',
    htmlRemoveRequired: 'Die Einleitung enthält HTML. Bitte zuerst „Festlegung entfernen“ wählen.',
    replaceEmpty: 'Bitte einen Text eingeben oder „Ersetzen abbrechen“ wählen.',
    reloadAfterChange:
      'Der Stand im Mainserver hat sich geändert. Bitte laden Sie die Seite neu und prüfen Sie „Veranstaltung melden“.',
  },
} as const;
