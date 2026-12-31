import { z } from 'zod';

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

type SectionKeyEntry = { path: string; required: boolean; minAppVersion?: string };
/** The edited keys of a section: name in the file, whether required and from which app it works. */
const keys = {
  title: { path: 'categoryTitle', required: true },
  titleDetail: { path: 'categoryTitleDetail', required: true },
  button: { path: 'categoryButton', required: false },
  categoryId: { path: 'categoryId', required: false },
  indexCategoryIds: { path: 'indexCategoryIds', required: false, minAppVersion: '3.0.0' },
} satisfies Record<string, SectionKeyEntry>;
export type NewsSectionKey = keyof typeof keys;
const keyNames = Object.keys(keys) as NewsSectionKey[];

const maxText = 80;
const maxSections = 20;

type SectionValues = Pick<NewsSectionEdit, NewsSectionKey>;
export type NewsSectionError = {
  index: number;
  key: NewsSectionKey;
  code: 'invalidValue' | 'missingRequired';
};

/** The value that is written: texts trimmed; an empty text or list means no key. */
const writtenValue = (section: SectionValues, key: NewsSectionKey) => {
  const value = section[key];
  const trimmed = typeof value === 'string' && key !== 'categoryId' ? value.trim() : value;
  return trimmed === '' || (Array.isArray(trimmed) && !trimmed.length) ? undefined : trimmed;
};

const sameValue = (left: unknown, right: unknown) =>
  left === right ||
  (Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, position) => value === right[position]));

/**
 * Keys that differ from the loaded section; for a new one every key with a value. A value exactly
 * as stored is no change, nor is an emptied key that was stored empty.
 */
const changedKeys = (section: SectionValues, loaded: SectionValues | undefined) =>
  keyNames.filter((key) => {
    const target = writtenValue(section, key);
    if (!loaded) return target !== undefined;
    return (
      !sameValue(section[key], loaded[key]) &&
      !sameValue(target, loaded[key]) &&
      !(target === undefined && writtenValue(loaded, key) === undefined)
    );
  });

const loadedOf = (section: NewsSectionEdit, loaded: readonly NewsSectionProjection[]) =>
  section.origin === null ? undefined : loaded[section.origin];

/** Whether nothing was added, removed, moved or changed. */
const isUnchanged = (
  sections: readonly NewsSectionEdit[],
  loaded: readonly NewsSectionProjection[]
) =>
  sections.length === loaded.length &&
  sections.every(
    (section, position) =>
      section.origin === position && !changedKeys(section, loaded[position]).length
  );

/**
 * Rules for new and changed sections; stock is never checked. Both titles are required, a changed
 * text has at most 80 characters (decision 13).
 */
const check = (
  sections: readonly NewsSectionEdit[],
  loaded: readonly NewsSectionProjection[]
): NewsSectionError[] =>
  sections.flatMap((section, position) => {
    const stored = loadedOf(section, loaded);
    const changed = changedKeys(section, stored);
    if (stored && !changed.length) return [];
    return keyNames.flatMap((key): NewsSectionError[] => {
      const value = writtenValue(section, key);
      if (keys[key].required && value === undefined)
        return [{ index: position, key, code: 'missingRequired' }];
      const tooLong =
        key !== 'categoryId' && typeof value === 'string' && value.length > maxText;
      return tooLong && changed.includes(key)
        ? [{ index: position, key, code: 'invalidValue' }]
        : [];
    });
  });

/** Never an empty list (the app breaks on it), and over 20 sections only while it does not grow. */
const isSizeAllowed = (count: number, loadedCount: number) =>
  count > 0 && (count <= maxSections || count <= loadedCount);

/** The section helpers for the server and, through the contract entry, the browser. */
export const newsSections = {
  keys: keys as Record<NewsSectionKey, SectionKeyEntry>,
  keyNames,
  maxText,
  maxSections,
  changedKeys,
  writtenValue,
  loadedOf,
  isUnchanged,
  check,
  isSizeAllowed,
} as const;
