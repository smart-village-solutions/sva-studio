import { z } from 'zod';

import { entry, moduleOwner } from './app-configuration-kinds.js';

const places = { document: 'globalSettings', ...moduleOwner('poi') } as const;

/**
 * Opening times in the place view of the app (OpenSpec `add-app-places-configuration`). Only the
 * leaf `groupByWeekday` is registered; the container `settings.openingTimes` belongs to no plugin.
 */
export const placesFields = {
  placesOpenStatus: entry({
    ...places,
    path: ['settings', 'showOpeningTimes'],
    kind: 'boolean',
    minAppVersion: '4.0.1',
    save: z.boolean(),
    removable: false,
  }),
  placesGroupOpeningTimes: entry({
    ...places,
    path: ['settings', 'openingTimes', 'groupByWeekday'],
    kind: 'boolean',
    minAppVersion: '5.0.0',
    save: z.boolean(),
    removable: false,
  }),
} as const;
