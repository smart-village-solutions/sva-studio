import { z } from 'zod';

import {
  appConfigurationIdSchema,
  appConfigurationSaveSchema,
  type AppConfigurationSyncResult,
} from './app-configuration.js';

/**
 * One save of a page with several documents (contract, decision 11): the chosen variant of the lead
 * document and one save per changed document. The server binds every follow document to the
 * variant it picks for the lead variant itself.
 */
export const appConfigurationPageSaveSchema = z
  .object({
    leadId: appConfigurationIdSchema,
    saves: z.array(appConfigurationSaveSchema).min(1).max(4),
  })
  .strict();

export type AppConfigurationPageSave = z.infer<typeof appConfigurationPageSaveSchema>;
/**
 * Outcome per document, in write order (contract, decision 11). Before the first write every
 * document is checked; one answer other than a planned write stops all of them, the others are
 * `unprocessed`. A failed or unconfirmed write ends the sequence; confirmed writes stay.
 */
export type AppConfigurationPageResult = {
  documents: {
    id: string;
    result: AppConfigurationSyncResult | { status: 'unprocessed' };
  }[];
};
