import type { publicWasteDE } from './public-waste-translations.de.resources.js';

export const publicWasteEN = {
  calendar: {
    title: 'Waste calendar',
    loading: 'Loading waste calendar.',
  },
  pdf: {
    action: 'PDF / Print version',
    downloadYear: 'Download PDF for {{year}}',
    downloadingYear: 'Preparing PDF for {{year}}…',
    noYears: 'No PDF calendars are available for the current selection.',
  },
  calendarExport: {
    action: 'Export calendar',
    reminders: 'Calendar reminders',
    reminderNumber: 'Reminder {{number}}',
    leadDays: 'Lead time',
    time: 'Time',
    collectionDay: 'On collection day',
    oneDayBefore: '1 day before',
    daysBefore: '{{days}} days before',
    invalidTime: 'Enter a valid time.',
    download: 'Download ICS file',
    hint: 'Your calendar app will remind you at the selected times (German local time).',
    noReminders: 'The export includes selected collections without additional reminders.',
    partialSupport: 'Calendar reminders are unavailable for some selected waste types. The export contains no alarms.',
  },
  selection: {
    back: 'Back',
    fractionsWithEmailReminder:
      'This selection controls the list, calendar export, PDF/print version and email reminders.',
    fractionsWithoutEmailReminder:
      'This selection controls the list, calendar export and PDF/print version.',
  },
  errors: {
    boundRegionUnavailable:
      'The specified region is invalid or unavailable for the public waste calendar.',
    loadFailed: 'The public waste calendar data could not be loaded.',
  },
  reminder: {
    action: 'Email reminder',
    description: 'Choose when you would like to receive a collection reminder by email.',
    sendTime: 'Times are shown in German local time.',
    email: 'Email address',
    consentFallback: 'I agree to the processing of my data.',
    privacy: 'Privacy policy',
    unsupported:
      'Email reminders are unavailable for some selected waste types. Adjust your selection.',
    submit: 'Request email reminder',
    submitting: 'Requesting…',
    unavailable: 'The email reminder service is currently unavailable.',
    invalidInput: 'Enter a valid email address and accept the privacy notice.',
    requestFailed: 'The reminder could not be requested.',
  },
} satisfies typeof publicWasteDE;
