import { z } from 'zod';

import { entry } from './app-configuration-kinds.js';

const workspace = {
  document: 'globalSettings',
  plugin: 'application-workspace',
  readAction: 'application-workspace.settings.read',
  updateAction: 'application-workspace.settings.update',
} as const;

/** Shared app settings of the page "App-Konfiguration" (plugin `application-workspace`). */
export const workspaceFields = {
  alternativeLocation: entry({
    ...workspace,
    path: ['settings', 'locationService', 'showAlternativeLocationButton'],
    kind: 'boolean',
    save: z.boolean(),
    removable: true,
  }),
  tileTitleLines: entry({
    ...workspace,
    path: ['appDesignSystem', 'serviceTiles', 'numberOfLines'],
    kind: 'number',
    save: z.number().int().positive(),
    removable: true,
  }),
} as const;
