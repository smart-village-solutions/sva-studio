import { z } from 'zod';

import {
  choiceOf,
  countBetween,
  entry,
  formIntroText,
  httpsUrl,
  moduleOwner,
  trimmedText,
} from './app-configuration-kinds.js';

const events = { document: 'globalSettings', ...moduleOwner('events') } as const;
/** Fields of "Veranstaltung melden", decided together in a conflict (events, decision 9). */
const suggestion = { group: 'events.suggestion', nullAsMissing: true, removable: true } as const;
const eventListIntro = (key: string) => ['sections', 'eventListIntro', key] as const;

/**
 * Events settings of the app (OpenSpec `add-app-events-configuration`, Feldregister). `null` in the
 * file is its own state only where the app deviates from its default (design, column "null").
 */
export const eventsFields = {
  eventsCalendarToggle: entry({
    ...events,
    path: ['settings', 'calendarToggle'],
    kind: 'boolean',
    minAppVersion: '3.1.1',
    save: z.boolean(),
    removable: false,
    nullAsMissing: true,
  }),
  eventsCalendarSubList: entry({
    ...events,
    path: ['settings', 'eventCalendar', 'subList'],
    kind: 'boolean',
    minAppVersion: '3.2.3',
    save: z.boolean(),
    removable: false,
    nullAsMissing: true,
  }),
  eventsCalendarDotCount: entry({
    ...events,
    path: ['settings', 'eventCalendar', 'dotCount'],
    kind: 'number',
    minAppVersion: '3.2.3',
    save: countBetween(1, 10),
    removable: true,
  }),
  eventsLimit: entry({
    ...events,
    path: ['sections', 'limitEvents'],
    kind: 'number',
    minAppVersion: '3.2.6',
    save: countBetween(1, 50),
    removable: true,
  }),
  eventsDetailNumToRender: entry({
    ...events,
    path: ['settings', 'eventDetail', 'numToRender'],
    kind: 'number',
    minAppVersion: '4.0.1',
    save: countBetween(1, 50),
    removable: true,
  }),
  eventsDetailShowMoreLabel: entry({
    ...events,
    path: ['settings', 'eventDetail', 'appointmentsShowMoreButton'],
    kind: 'text',
    minAppVersion: '4.0.1',
    save: trimmedText(40),
    removable: true,
  }),
  eventsIntroText: entry({
    ...events,
    ...suggestion,
    path: eventListIntro('introText'),
    kind: 'text',
    minAppVersion: '3.1.3',
    // Stored as typed, but never blank: the app would show an empty hint (decision 7).
    save: z
      .string()
      .max(500)
      .refine((value) => value.trim() !== ''),
  }),
  eventsSuggestionButton: entry({
    ...events,
    ...suggestion,
    ...choiceOf(['top', 'bottom-floating']),
    path: eventListIntro('buttonType'),
    minAppVersion: '4.0.3',
  }),
  eventsSuggestionTitle: entry({
    ...events,
    ...suggestion,
    path: eventListIntro('buttonTitle'),
    kind: 'text',
    minAppVersion: '4.0.3',
    save: trimmedText(40),
  }),
  eventsSuggestionUrl: entry({
    ...events,
    ...suggestion,
    path: eventListIntro('url'),
    kind: 'url',
    minAppVersion: '4.0.3',
    save: httpsUrl,
  }),
  eventsSuggestionFormIntro: entry({
    ...events,
    ...suggestion,
    path: eventListIntro('formIntroText'),
    kind: 'htmlText',
    minAppVersion: '4.0.3',
    save: formIntroText,
  }),
  eventsCalendarSources: entry({
    ...events,
    path: ['settings', 'eventCalendar', 'genericItemEventSources'],
    kind: 'readonlyList',
    minAppVersion: '5.0.0',
    save: z.never(),
    removable: false,
    nullAsMissing: true,
  }),
} as const;

/** Derived read fields of events (contract, decision 1); the server rules compute the value. */
export const eventsDerivedFields = {
  eventsHomeSectionHidden: { document: 'globalSettings', plugin: 'events' },
} as const;
