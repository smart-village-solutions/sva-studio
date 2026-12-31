import { z } from 'zod';

import { entry, httpsUrl, moduleOwner, secretValue } from './app-configuration-kinds.js';

const weather = { document: 'globalSettings', ...moduleOwner('weather') } as const;

/** Weather settings of the app (OpenSpec `add-app-weather-configuration`). */
export const weatherFields = {
  weatherAlerts: entry({
    ...weather,
    path: ['settings', 'weather', 'showAlerts'],
    kind: 'boolean',
    minAppVersion: '4.0.2',
    save: z.boolean(),
    removable: false,
  }),
  waterTemperatureUrl: entry({
    ...weather,
    path: ['settings', 'waterTemperature', 'serverUrl'],
    kind: 'url',
    minAppVersion: '3.0.0',
    save: httpsUrl,
    removable: true,
  }),
  waterTemperatureSecret: entry({
    ...weather,
    path: ['settings', 'waterTemperature', 'authSecret'],
    kind: 'secret',
    minAppVersion: '3.0.0',
    save: secretValue,
    removable: true,
  }),
} as const;
