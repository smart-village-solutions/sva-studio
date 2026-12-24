/**
 * Texts of the page „Allgemein“ under App (#2181). Labels and help follow the Figma page „App ·
 * Allgemein“ (frames 02 and 06 word for word) and the spec `add-app-general-configuration`; texts
 * without a source there are ours and listed in the PR.
 */
export const appConfigurationGeneralDEResources = {
  title: 'Allgemein',
  titleReadOnly: 'Allgemein ansehen',
  description:
    'Legt fest, wie die App mit dem Standort umgeht und welche Einführung sie beim ersten Start zeigt.',
  readOnly:
    'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Allgemeine Einstellungen der App bearbeiten“.',
  areas: 'Allgemein-Bereiche',
  conflictTitle: 'Die allgemeinen Einstellungen wurden inzwischen an anderer Stelle geändert',
  errors: {
    requiresEnabled:
      'Diese Einstellung lässt sich nur bei eingeschalteten Standortfunktionen speichern.',
    switchOffUnknownContent:
      'Ausschalten ist hier nicht möglich, weil die Einstellungen Angaben enthalten, die das Studio nicht kennt.',
    switchOffWithValues:
      'Beim Ausschalten lassen sich keine weiteren Standort-Einstellungen ändern.',
  },
  location: {
    tab: 'Standort',
    documentLabel: 'Standort und Intro-Schalter (globalSettings)',
    title: 'Standort',
    description: 'Wie die App den Standort der Nutzerinnen und Nutzer verwendet.',
    switch: 'Standortfunktionen der App',
    switchOnHelp:
      'Schaltet die Standortabfrage, die Sortierung nach Entfernung und den Eintrag „Standort“ in den App-Einstellungen ein. Aus blendet auch „Mein Standort“ im Mängelmelder aus.',
    switchOffHelp:
      'Ausgeschaltet fragt die App nicht nach dem Standort, sortiert nicht nach Entfernung und zeigt keinen Eintrag „Standort“ in den App-Einstellungen. Im Mängelmelder fehlt „Mein Standort“. Nach dem Einschalten erscheinen die weiteren Einstellungen.',
    switchMissingHelp:
      'Ausgeschaltet fragt die App nicht nach dem Standort, sortiert nicht nach Entfernung und zeigt keinen Eintrag „Standort“ in den App-Einstellungen. Im Mängelmelder bleibt „Mein Standort“ sichtbar. Nach dem Einschalten erscheinen die weiteren Einstellungen.',
    lockedText:
      'Ausschalten ist hier nicht möglich, weil die Einstellungen Angaben enthalten, die das Studio nicht kennt. Das SVS-Team kann sie im Mainserver ausschalten.',
    alternative: 'Alternative Standortwahl anbieten',
    alternativeHelp: 'Wer die Ortung nicht freigibt, kann einen Ort auf der Karte wählen.',
    fallback: 'Ersatzstandort',
    latitude: 'Ersatzstandort, Breitengrad',
    latitudeHelp: 'Wird genutzt, wenn keine Ortung möglich ist. Ohne Angabe: kein Ersatzstandort.',
    longitude: 'Ersatzstandort, Längengrad',
    longitudeHelp: 'Gehört zum Breitengrad. Beide zusammen ergeben den Ersatzstandort.',
    position: 'Breitengrad {{lat}}, Längengrad {{lng}}',
    conflictUnknown:
      'Im Mainserver wurden weitere Standort-Angaben geändert, die das Studio nicht anzeigt.',
    offTitle: 'Standortfunktionen ausschalten?',
    offText:
      'Die App fragt dann nicht mehr nach dem Standort, sortiert nicht nach Entfernung und zeigt in den App-Einstellungen keinen Eintrag „Standort“. Im Mängelmelder fehlt der Button „Mein Standort“.',
    // Figma frame 05 names two values; with one, the verb is singular (review #2602).
    offLostOne: 'Beim Speichern entfällt auch: {{values}}.',
    offLostMany: 'Beim Speichern entfallen auch: {{values}}.',
    lostAlternative: 'Alternative Standortwahl',
    lostFallback: 'der Ersatzstandort',
    and: ' und ',
    invalidStatus:
      'Ungespeicherte Änderungen · Bitte den Ersatzstandort korrigieren, dann speichern.',
    offConfirm: 'Ausschalten',
    offCancel: 'Abbrechen',
    errors: {
      latMissing: 'Bitte auch den Breitengrad angeben.',
      lngMissing: 'Bitte auch den Längengrad angeben.',
      latRange: 'Der Breitengrad liegt zwischen -90 und 90.',
      lngRange: 'Der Längengrad liegt zwischen -180 und 180.',
      zero: 'Die App behandelt 0 wie keinen Wert. Bitte einen anderen Wert eingeben.',
    },
  },
  intro: {
    tab: 'Intro',
    documentLabel: 'Folien (appIntroSlides)',
    title: 'Intro',
    description:
      'Die Einführung beim ersten Start der App. Die Folien erscheinen in dieser Reihenfolge.',
    switch: 'Intro beim ersten Start zeigen',
    switchHelp:
      'Zeigt neuen Nutzerinnen und Nutzern die Folien. Später lässt sich das Intro in den App-Einstellungen erneut ansehen. Ausgeschaltet gilt die Datenschutzerklärung als akzeptiert.',
    slides: 'Folien',
    empty: 'Keine Folien. Die App überspringt das Intro.',
    unreadable:
      'Die Datei „appIntroSlides“ enthält keine Liste von Folien und wird nicht unterstützt. Das SVS-Team prüft sie im Mainserver.',
    untitled: 'Ohne Titel',
    notShown: 'Wird in der App nicht angezeigt',
    lastSlide: 'Auf der letzten Folie führt die App keine Aktion aus.',
    unknownAction: 'Unbekannte Aktion aus der Datei',
    up: 'Nach oben',
    down: 'Nach unten',
    remove: 'Folie entfernen',
    slideAction: '{{action}}: {{slide}}',
    conflictHelp:
      'Die Folien wurden im Mainserver geändert. Übernehmen Sie den Stand im Mainserver und nehmen Sie Ihre Änderungen danach neu vor.',
    problems: {
      missingTitle: 'Es fehlt ein Titel.',
      missingText: 'Es fehlt ein Text.',
      missingImage: 'Es fehlt ein Bild.',
      unknownAction: 'Die Aktion beim Weiterblättern kennt die App nicht.',
    },
    fields: {
      title: 'Titel',
      titleHelp: 'Pflicht. Ohne Titel zeigt die App die Folie nicht. Höchstens {{max}} Zeichen.',
      text: 'Text',
      textHelp: 'Pflicht. Höchstens {{max}} Zeichen.',
      image: 'Bild',
      imageHelp: 'Pflicht. Medienauswahl oder https-Adresse.',
      action: 'Beim Weiterblättern',
      actionHelp: 'Was die App tut, wenn man die Folie verlässt.',
      privacyFrom: '„Datenschutz zustimmen lassen“ wirkt erst ab App {{version}}.',
      file: 'Datenschutz-Datei',
      fileHelp: 'Die HTML-Seite hinter dem Link zur Datenschutzerklärung.',
      fileNone: 'Keine Datei gewählt',
    },
    actions: {
      none: 'Nichts weiter',
      locationService: 'Standort abfragen',
      pushNotifications: 'Mitteilungen erlauben lassen',
      matomoTracking: 'Nutzungsstatistik abfragen',
      termsAndConditions: 'Datenschutz zustimmen lassen',
    },
    errors: {
      titleRequired: 'Bitte einen Titel eingeben.',
      textRequired: 'Bitte einen Text eingeben.',
      imageRequired: 'Bitte ein Bild wählen.',
      imageInvalid: 'Bitte eine gültige https-Adresse verwenden.',
      onLeaveSlideInvalid: 'Diese Aktion kennt die App nicht.',
      contentNameInvalid: 'Die Datenschutz-Datei gehört nur zu „Datenschutz zustimmen lassen“.',
      titleInvalid: 'Der Titel darf höchstens {{max}} Zeichen lang sein.',
      textInvalid: 'Der Text darf höchstens {{max}} Zeichen lang sein.',
    },
  },
} as const;
