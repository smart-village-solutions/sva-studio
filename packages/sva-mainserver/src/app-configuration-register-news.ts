import { z } from 'zod';

import { countBetween, entry, moduleOwner } from './app-configuration-kinds.js';
import { newsDateFormats } from './app-configuration-news.js';

const owner = { document: 'globalSettings', ...moduleOwner('news') } as const;
const dateFormat = z.enum(newsDateFormats);

/**
 * News fields (OpenSpec `add-app-news-configuration`, „Feldregister“). `categoriesNews` is changed
 * as one list; the keys of a section and their own minimum version are in `app-configuration-news.ts`.
 */
export const newsFields = {
  newsListDateFormat: entry({
    ...owner,
    path: ['settings', 'news', 'listDateFormat'],
    kind: 'text',
    minAppVersion: '5.0.0',
    save: dateFormat,
    removable: true,
  }),
  newsDetailDateFormat: entry({
    ...owner,
    path: ['settings', 'news', 'detailDateFormat'],
    kind: 'text',
    minAppVersion: '5.0.0',
    save: dateFormat,
    removable: true,
  }),
  newsLimit: entry({
    ...owner,
    path: ['sections', 'limitNews'],
    kind: 'number',
    minAppVersion: '3.2.6',
    save: countBetween(1, 50),
    removable: true,
  }),
  newsSections: entry({
    ...owner,
    path: ['sections', 'categoriesNews'],
    kind: 'newsSections',
    minAppVersion: '1.3.5',
    // Changes are checked section by section (`server/app-configuration-news-sections.ts`).
    save: z.never(),
    removable: true,
  }),
} as const;

/** Own sections or number of a news block on the home screen (decision 14). */
export const newsDerivedFields = {
  newsHomeOverride: { document: 'globalSettings', plugin: 'news' },
} as const;
