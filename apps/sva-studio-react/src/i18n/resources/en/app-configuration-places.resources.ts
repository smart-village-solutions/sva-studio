/** Texts of the places page under App › Module (#2190); English wording is ours (open question). */
export const appConfigurationPlacesENResources = {
  title: 'Places',
  titleReadOnly: 'View places',
  description: 'Sets how the app shows opening times in the place view.',
  readOnly:
    'You can view these settings but not change them. You lack the right “Edit app place settings”.',
  conflictTitle: 'The place settings were changed elsewhere in the meantime',
  openingTimes: {
    title: 'Opening times',
    description: 'Set how the app shows opening times in the view of a place.',
  },
  notSetAction: 'Only switching it sets the value.',
  notEvaluatedByAppVersion: 'This app version does not use this setting.',
  null: 'The file holds no value (null).',
  nullInline: 'no value (null)',
  openStatus: {
    label: 'Show “Open / Closed” status',
    help: 'Shows in the place view whether the place is open right now. The opening times themselves always stay visible.',
    notSetDefault: 'Without a value: the status is shown.',
    nullDefault: 'The app then hides the status.',
  },
  groupOpeningTimes: {
    label: 'Group identical opening times',
    help: 'Combines weekdays with the same times into one line, e.g. “Mon–Fri 9:00–17:00”.',
    helpOff: 'When switched off, each day is listed separately.',
    notSetDefault: 'Without a value: grouped.',
    nullDefault: 'The app then groups them.',
  },
};
