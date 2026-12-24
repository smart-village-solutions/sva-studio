import { z } from 'zod';

import { coordinatePair, entry, moduleOwner } from './app-configuration-kinds.js';

const general = { document: 'globalSettings', ...moduleOwner('app-general') } as const;
const locationService = ['settings', 'locationService'] as const;
/** The location switch and its subfields are decided together in a conflict (contract, decision 12). */
const location = { group: 'app-general.locationService', switchPath: locationService } as const;

/**
 * Location features and intro of the app (OpenSpec `add-app-general-configuration`). Keep
 * `locationService` before its subfields: changes are written in register order, so switching on
 * writes the object before the subfields go into it (`object-switch.test.ts`, „Switching on“).
 */
export const generalFields = {
  locationService: entry({
    ...general,
    path: locationService,
    kind: 'objectSwitch',
    group: location.group,
    minAppVersion: '2.1.3',
    save: z.boolean(),
    removable: false,
  }),
  alternativeLocation: entry({
    ...general,
    ...location,
    path: [...locationService, 'showAlternativeLocationButton'],
    kind: 'boolean',
    minAppVersion: '4.1.0',
    save: z.boolean(),
    removable: true,
  }),
  locationDefaultPosition: entry({
    ...general,
    ...location,
    path: [...locationService, 'defaultAlternativePosition'],
    kind: 'coordinates',
    minAppVersion: '2.3.0',
    save: coordinatePair,
    removable: true,
  }),
  onboarding: entry({
    ...general,
    path: ['settings', 'onboarding'],
    kind: 'boolean',
    minAppVersion: '2.3.0',
    save: z.boolean(),
    removable: false,
  }),
  introSlides: entry({
    ...general,
    document: 'appIntroSlides',
    path: [],
    kind: 'introSlides',
    minAppVersion: '2.3.0',
    // Changes are checked slide by slide (`server/app-configuration-intro-slides.ts`).
    save: z.never(),
    removable: false,
  }),
} as const;
