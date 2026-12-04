export const tourRouteTranslations = {
  de: {
    routeAndLocation: 'Route und Ort',
    routeHint:
      'Ein Koordinatenpaar pro Zeile. Schreiben Sie zuerst den Breitengrad und dann mit einem Leerzeichen den Längengrad. Nutzen Sie einen Dezimalpunkt.',
    routeImportFile: 'Tourverlauf aus GPX oder KML laden',
    routeImportHint:
      'Wählen Sie eine Datei mit einem zusammenhängenden Verlauf (bis 5 MiB). Die Routenpunkte ändern sich erst, wenn Sie den Verlauf übernehmen.',
    routeImportReading: 'Tourverlauf wird gelesen.',
    routeImportPreview: '{{name}} enthält {{count}} Routenpunkte.',
    routeImportShowPoints: 'Importierte Routenpunkte anzeigen',
    routeImportApply: 'Verlauf übernehmen',
    routeImportUnsupported: 'Wählen Sie eine GPX- oder KML-Datei.',
    routeImportKmlTrack:
      'Google-Tracks in KML werden nicht unterstützt. Wählen Sie eine KML-Datei mit einer Linie oder eine GPX-Datei.',
    routeImportTooLarge: 'Die Datei darf höchstens 5 MiB groß sein.',
    routeImportInvalid: 'Die Datei ist ungültig oder enthält ungültige Koordinaten.',
    routeImportMultiple:
      'Die Datei enthält mehrere Verläufe oder Segmente. Wählen Sie eine Datei mit einem zusammenhängenden Verlauf.',
    routeImportTooFewPoints: 'Die Datei muss mindestens zwei Punkte in einem Verlauf enthalten.',
    routeImportTooManyPoints: 'Ein Tourverlauf darf höchstens 10.000 Punkte enthalten.',
  },
  en: {
    routeAndLocation: 'Route and location',
    routeHint:
      'Enter one coordinate pair per line. Put latitude first, then a space and longitude. Use a decimal point.',
    routeImportFile: 'Load route from GPX or KML',
    routeImportHint:
      'Choose a file with one continuous route (up to 5 MiB). The route points change when you apply the route.',
    routeImportReading: 'Reading the route file.',
    routeImportPreview: '{{name}} contains {{count}} route points.',
    routeImportShowPoints: 'Show imported route points',
    routeImportApply: 'Apply route',
    routeImportUnsupported: 'Choose a GPX or KML file.',
    routeImportKmlTrack:
      'Google tracks in KML are unsupported. Choose a KML file with a line or a GPX file.',
    routeImportTooLarge: 'The file must be 5 MiB or smaller.',
    routeImportInvalid: 'The file is invalid or contains invalid coordinates.',
    routeImportMultiple:
      'The file contains multiple routes or segments. Choose a file with one continuous route.',
    routeImportTooFewPoints: 'The file must contain at least two points in one route.',
    routeImportTooManyPoints: 'A tour route can contain at most 10,000 points.',
  },
} as const;
