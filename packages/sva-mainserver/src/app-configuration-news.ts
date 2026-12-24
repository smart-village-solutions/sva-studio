import { z } from 'zod';

import { defineEntryList, type EntryError, type EntryKey } from './app-configuration-entry-list.js';

/**
 * Sections of the news page (OpenSpec `add-app-news-configuration`): shape, edited keys and the
 * rules for new or changed sections, used by the server and the page alike. The list is changed as
 * a whole (decision 4); each section names its index in the loaded list (`origin`), a new one `null`.
 */

/** Date formats the page offers (decision 2); any other stored value is „Eigenes Format“. */
export const newsDateFormats = [
  'DD.MM.YYYY',
  'DD.MM.YYYY, HH:mm [Uhr]',
  'dd., D. MMMM YYYY',
] as const;

/** A category ID is a number or a text of digits; an unchanged one keeps its type (decision 7). */
const categoryId = z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]);
const sectionShape = {
  title: z.string().optional(),
  titleDetail: z.string().optional(),
  button: z.string().optional(),
  categoryId: categoryId.optional(),
  indexCategoryIds: z.array(categoryId).optional(),
};
const index = z.number().int().min(0).max(9999);

export const newsSectionSchema = z
  .object({
    ...sectionShape,
    origin: index,
    /** Hash of the whole stored section: a foreign change of an unknown key is a changed list too. */
    fingerprint: z.string(),
  })
  .strict();
export const newsSectionEditSchema = z
  .object({ ...sectionShape, origin: index.nullable() })
  .strict();

export type NewsSectionProjection = z.infer<typeof newsSectionSchema>;
export type NewsSectionEdit = z.infer<typeof newsSectionEditSchema>;

/** The edited keys of a section: name in the file, whether required and from which app it works. */
const keys = {
  title: { path: 'categoryTitle', required: true },
  titleDetail: { path: 'categoryTitleDetail', required: true },
  button: { path: 'categoryButton', required: false },
  categoryId: { path: 'categoryId', required: false, untrimmed: true },
  indexCategoryIds: { path: 'indexCategoryIds', required: false, minAppVersion: '3.0.0' },
} satisfies Record<string, EntryKey>;
export type NewsSectionKey = keyof typeof keys;

const maxText = 80;
const maxSections = 20;

export type NewsSectionError = EntryError<NewsSectionKey>;

/**
 * The section helpers for the server and, through the contract entry, the browser. Both titles are
 * required, a changed text has at most 80 characters (decision 13). Never an empty list (the app
 * breaks on it), and over 20 sections only while it does not grow.
 */
export const newsSections = {
  ...defineEntryList<NewsSectionKey, NewsSectionEdit>(keys, {
    checkEntry: (section, changed) =>
      changed
        .filter((key) => key !== 'categoryId')
        .filter((key) => {
          const value = section[key];
          return typeof value === 'string' && value.trim().length > maxText;
        })
        .map((key) => ({ key, code: 'invalidValue' as const })),
    isSizeAllowed: (count, loadedCount) =>
      count > 0 && (count <= maxSections || count <= loadedCount),
  }),
  maxText,
  maxSections,
} as const;
