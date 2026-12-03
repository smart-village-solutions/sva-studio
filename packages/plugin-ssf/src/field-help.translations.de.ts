export const fieldHelpDe = {
  open: 'Hilfe zu {{topic}}',
  close: 'Schließen',
  hints: {
    verificationRequired:
      'Hält fest, ob eine Person die Übersetzungen einer Aufzeichnung prüfen soll. Den Prüfauftrag erteilen Sie separat.',
    recoveryMode:
      'Gehört zum früheren Schlüsselverfahren. Bei heutigen Organisationsschlüsseln hat die Auswahl keine Auswirkung auf die Zugangsvergabe.',
    legalBasis:
      'Wählen Sie, ob der Gast um Einwilligung gebeten oder über die gesetzliche Grundlage informiert wird.',
    signature: 'Legt fest, ob Gäste bei der Freigabe unterschreiben können oder müssen.',
    idCheck:
      'Bei „Erforderlich“ müssen Mitarbeitende vor der ersten Aufnahme bestätigen, dass sie die Identität geprüft haben.',
    timestamp: 'HTTPS-Adresse des Dienstes, der den Zeitpunkt für Aufnahmenachweise bestätigt.',
    alternativeText:
      'Beschreiben Sie kurz, was das Bild vermittelt, etwa den Namen der abgebildeten Organisation.',
    staffLocale:
      'Sprache der Mitarbeitendenseite in SSF. Eine hier gewählte Sprache kann nicht zugleich als Gastsprache angeboten werden.',
    installationLocale:
      'Sprachkennung der hier gepflegten öffentlichen Inhalte, etwa Startseite und Anmeldung.',
    guestOffer:
      '„Vorlage ansehen“ zeigt die hinterlegten Texte. Erst das Auswählen und Speichern bietet die Sprache Gästen an.',
    nativeName: 'So erkennen Gäste ihre Sprache, zum Beispiel „العربية“.',
    staffName: 'So finden Mitarbeitende dieselbe Sprache, zum Beispiel „Arabisch“.',
    placeholder: 'Ein Schreibhinweis im leeren Antwortfeld, zum Beispiel „Was hat Ihnen gefehlt?“.',
    minLabel: 'Text am unteren Ende der Skala, zum Beispiel „sehr schwierig“.',
    maxLabel: 'Text am oberen Ende der Skala, zum Beispiel „sehr einfach“.',
    legalVersion:
      'Kennzeichnen Sie den Stand der Originalfassung, auf den sich die Übersetzungen beziehen.',
    inheritance: '„Systemstandard“ zeigt die Vorgabe. Ein „Mandantenwert“ gilt für dieses Amt.',
    scope:
      'Die Installation enthält die öffentlichen Inhalte. Die Vorlage liefert die Ausgangswerte für die Ämter.',
    keyVersions:
      'An Version und Fingerabdruck erkennen Sie, welche Schlüsseldatei zu einer Aufzeichnung gehört.',
    transfer:
      'Die Zielperson braucht einen aktiven persönlichen Schlüssel. Halten Sie die passende private Schlüsseldatei des Amts bereit.',
  },
  details: {
    idCheck:
      'Bei „Aus“ fragt SSF die Prüfung nicht ab. Bei „Optional“ können Mitarbeitende eine erfolgte Identitätsprüfung bestätigen. Bei „Erforderlich“ kann die erste Aufnahme erst nach dieser Bestätigung angefordert werden. Die Identität wird durch die Mitarbeitenden geprüft.',
    passphrase:
      'Standardmäßig ist der Dateiexport und -import ausgeschaltet. Ist er erlaubt, können Mitarbeitende die Datei lokal speichern und bei Bedarf wieder einlesen. Achten Sie auf gemeinsam genutzten Geräten darauf, dass keine Kopie zurückbleibt. Die Datei enthält weder private Schlüssel noch Aufzeichnungen.',
    legal:
      'Der Text zu Aufnahmebeginn erscheint bei der ersten Anfrage, der Text zur Wiederaufnahme bei der Fortsetzung. In den Rechtstexten pflegen Sie die Erklärungen, die Schaltflächen für Zustimmung und Ablehnung sowie die Statusmeldungen. „Modus 2“ betrifft die Dokumentationsaufnahme. „Modus 3“ hält den Wortlaut für Qualitätssitzungen vor. Das Hinterlegen dieses Texts startet keine Qualitätssitzung.',
    verificationRequired:
      'Eine zuständige Person beauftragt die Prüfung für eine konkrete Aufzeichnung in SSF. Der Schalter weist niemandem einen Auftrag zu und blockiert die Aufnahme nicht. Wer prüfen kann, hängt von den Berechtigungen und Kompetenzsprachen der Person ab. Den Ausweis vor der Aufnahme zu prüfen, gehört zur separaten Identitätsprüfung.',
    recoveryMode:
      'Im früheren Verfahren genügte bei „Standard“ der Schlüsselanteil einer verwahrenden Person. „Erweitert“ erforderte die Anteile von zwei Personen. Heute erteilen Sie Zugriff auf ausgewählte Aufzeichnungen unter „Aufzeichnungszugriff übertragen“. Dafür brauchen Sie den privaten Organisationsschlüssel der passenden Version.',
    signature:
      'Bei „Aus“ wird keine Unterschrift erfasst. Bei „Optional“ kann der Gast ohne Unterschrift fortfahren. Bei „Erforderlich“ unterschreibt der Gast oder gibt ausdrücklich an, dass er nicht unterschreiben kann. SSF hält diesen Fall fest.',
    inheritance:
      'Wenn Sie eine Vorgabe im Amt anpassen, speichern Sie dort einen eigenen Wert. Mit „Systemstandard verwenden“ und anschließendem Speichern übernimmt das Amt wieder die Vorlage. Bei Logo und Icon gilt das Zurücksetzen jeweils für Bildadresse und Alternativtext zusammen.',
    scope:
      'Startseite, Anmeldung und rechtliche Links pflegen Sie unter „Standardinhalte“ im Reiter „Installation“. Texte für Mitarbeitende und Gäste gehören in die „Vorlage für Mandanten“. Unter „Standardkonfiguration“ legen Sie die zugehörigen Sprachen und Aufnahmevorgaben fest.',
    keyVersions:
      '„Vorbereitet“ bedeutet, dass die Aktivierung noch aussteht. Ein aktiver Schlüssel schützt neue Aufzeichnungen. Wenn Sie ihn ersetzen, benötigen Sie die frühere private Datei weiterhin für Zugriffsübertragungen zu älteren Aufzeichnungen. Der Fingerabdruck dient nur zum Vergleichen.',
    transfer:
      'Nach der Auswahl sehen Sie eine Gruppe pro verwendeter Schlüsselversion. Prüfen Sie für jede Gruppe Zielperson, Begründung und Aufzeichnungen, bevor Sie den Zugang erteilen. Ist eine Vorbereitung abgelaufen, bereiten Sie sie neu vor. Fehlt nach dem Bestätigen das Ergebnis, rufen Sie denselben bestätigten Auftrag erneut ab.',
  },
} as const;
