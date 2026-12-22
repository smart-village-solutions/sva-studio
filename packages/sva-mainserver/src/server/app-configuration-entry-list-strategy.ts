import { applyEdits, getNodeValue, modify, type Node } from 'jsonc-parser';
import type { z } from 'zod';

import type { EntryKey } from '../app-configuration-entry-list.js';
import type { AppConfigurationListField } from '../app-configuration-list-fields.js';
import {
  appConfigurationRegister as register,
  sameProjection,
} from '../app-configuration-register.js';
import type {
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '../app-configuration.js';
import { nodeAt, parseConfiguration } from './app-configuration-json.js';
import {
  fingerprint,
  hasRepeatedOrigin,
  refusesWholeList,
  wholeListConflict,
  type ListContext,
  type ListOutcome,
  type ListStrategy,
} from './app-configuration-lists.js';

/**
 * Lists that grow, shrink and are reordered as a whole (contract, decision 8): news sections and
 * intro slides. Conflicts concern the whole list; every entry is written from its stored text, so
 * unknown keys stay as they are.
 */

type Edit = { origin: number | null } & Record<string, unknown>;
type Loaded = { origin: number; fingerprint: string } & Record<string, unknown>;
/** The helpers of `defineEntryList`, as far as the server needs them. */
type EntryHelpers = {
  keys: Record<string, EntryKey>;
  keyNames: readonly string[];
  writtenValue: (entry: Edit, key: string) => unknown;
  changedKeys: (entry: Edit, loaded: Loaded | undefined) => string[];
  isUnchanged: (entries: readonly Edit[], loaded: readonly Loaded[]) => boolean;
  check: (
    entries: readonly Edit[],
    loaded: readonly Loaded[]
  ) => { index: number; key: string; code: 'invalidValue' | 'missingRequired' }[];
  isSizeAllowed: (count: number, loadedCount: number) => boolean;
  minAppVersions: (entry: Edit, loaded: Loaded | undefined) => string[];
};
type Change = { set: Edit[] } | { remove: true };

/** A key named twice anywhere in an entry: rewriting it would lose one of the values. */
const hasDoubledKey = (node: Node): boolean => {
  const children = node.children ?? [];
  if (node.type === 'object') {
    const names = children.map((property) => String(property.children?.[0]?.value));
    if (new Set(names).size !== names.length) return true;
  }
  return children.some(hasDoubledKey);
};

/**
 * Projection of a list: `unsupported` unless every entry can be read and kept. `allowEmpty` says
 * whether an empty list is a value (intro slides) or unusable stock (news: the app breaks on it).
 */
export const projectEntryList = (
  node: Node,
  list: Pick<EntryHelpers, 'keys' | 'keyNames'>,
  schema: z.ZodType,
  allowEmpty: boolean
) => {
  const project = (entry: Node, origin: number) => {
    if (entry.type !== 'object' || hasDoubledKey(entry)) return undefined;
    const stored = getNodeValue(entry) as Record<string, unknown>;
    const parsed = schema.safeParse({
      origin,
      fingerprint: fingerprint(stored),
      ...Object.fromEntries(
        list.keyNames.flatMap((key) => {
          const { path } = list.keys[key] as EntryKey;
          return path in stored ? [[key, stored[path]]] : [];
        })
      ),
    });
    return parsed.success ? parsed.data : undefined;
  };
  const entries = node.type === 'array' ? (node.children ?? []).map(project) : undefined;
  return entries &&
    (allowEmpty || entries.length > 0) &&
    entries.every((entry) => entry !== undefined)
    ? { state: 'value' as const, value: entries }
    : { state: 'unsupported' as const };
};

const entriesOf = (projected: AppConfigurationFields[AppConfigurationListField]) => {
  if (projected?.state === 'missing') return [];
  return projected?.state === 'value' ? (projected.value as unknown as Loaded[]) : undefined;
};

/** An origin the loaded list does not have; its entry cannot be compared with stock. */
const isUnknownOrigin = ({ origin }: Edit, loaded: readonly Loaded[]) =>
  origin !== null && origin >= loaded.length;

const loadedOf = (entry: Edit, loaded: readonly Loaded[]) =>
  entry.origin === null ? undefined : loaded[entry.origin];

const isChanged = (list: EntryHelpers, change: Change, loaded: readonly Loaded[] | undefined) => {
  if (!loaded) return true;
  // A set on a missing list is always a change, so its size is checked (news: never empty).
  return 'remove' in change
    ? loaded.length > 0
    : !loaded.length || !list.isUnchanged(change.set, loaded);
};

const errorsOf = (
  list: EntryHelpers,
  field: AppConfigurationListField,
  entries: readonly Edit[],
  loaded: readonly Loaded[]
): AppConfigurationFieldError[] => {
  if (!list.isSizeAllowed(entries.length, loaded.length))
    return [{ field, code: 'invalidValue' } as AppConfigurationFieldError];
  return list
    .check(entries, loaded)
    .map(
      ({ index, key, code }) =>
        ({ field, code, item: { index, key } }) as AppConfigurationFieldError
    );
};

/** Text of one entry: the stored one with its changed keys, or a new object. */
const entryText = (
  list: EntryHelpers,
  entry: Edit,
  stored: readonly Node[],
  loaded: readonly Loaded[],
  content: string
) => {
  const node = entry.origin === null ? undefined : stored[entry.origin];
  const start = node ? content.slice(node.offset, node.offset + node.length) : '{}';
  return list.changedKeys(entry, loadedOf(entry, loaded)).reduce((text, key) => {
    const value = list.writtenValue(entry, key);
    return applyEdits(text, modify(text, [(list.keys[key] as EntryKey).path], value, {}));
  }, start);
};

const write = (
  list: EntryHelpers,
  field: AppConfigurationListField,
  content: string,
  change: Change,
  loaded: readonly Loaded[]
) => {
  const path = [...register[field].path];
  if ('remove' in change) return applyEdits(content, modify(content, path, undefined, {}));
  // A list as root (`appIntroSlides`) is the whole file.
  const node = path.length ? nodeAt(content, path) : parseConfiguration(content, 'array');
  const texts = change.set.map((entry) =>
    entryText(list, entry, node?.children ?? [], loaded, content)
  );
  const text = `[${texts.join(',')}]`;
  if (node) return content.slice(0, node.offset) + text + content.slice(node.offset + node.length);
  return applyEdits(content, modify(content, path, JSON.parse(text), {}));
};

const changeOf = (field: AppConfigurationListField, input: AppConfigurationSave) =>
  input.changes[field] as unknown as Change | undefined;
const hasInvalidOrigin = (change: Change, loaded: readonly Loaded[]) =>
  'set' in change &&
  (hasRepeatedOrigin(change.set.map((entry) => entry.origin)) ||
    change.set.some((entry) => isUnknownOrigin(entry, loaded)));

const validate = (
  list: EntryHelpers,
  field: AppConfigurationListField,
  input: AppConfigurationSave
) => {
  const change = changeOf(field, input);
  const loaded = entriesOf(input.baseline[field]);
  const unchanged = { errors: [], change: input.changes[field] };
  // A wrong origin or an unreadable list is refused in `reconcile`, with its own answer.
  if (!change || 'remove' in change || !loaded) return unchanged;
  if (change.set.some((entry) => isUnknownOrigin(entry, loaded))) return unchanged;
  return { errors: errorsOf(list, field, change.set, loaded), change: input.changes[field] };
};

const reconcile = (
  list: EntryHelpers,
  field: AppConfigurationListField,
  context: ListContext
): ListOutcome => {
  const { current, input } = context;
  const change = changeOf(field, input) as Change;
  const loaded = entriesOf(input.baseline[field]);
  const stored = entriesOf(current[field]);
  if (!loaded || !stored) return { status: 'unsupported' };
  if (hasInvalidOrigin(change, loaded)) return { status: 'rejected', reason: 'invalidOrigin' };
  if (refusesWholeList(field, input)) return { status: 'rejected', reason: 'listConflict' };
  if (!sameProjection(loaded, stored)) return wholeListConflict(field, context);
  return {
    status: 'compared',
    conflicts: [],
    undecided: false,
    errors: [],
    write: (content) => write(list, field, content, change, loaded),
  };
};

export const entryListStrategy = <F extends AppConfigurationListField>(
  list: EntryHelpers
): ListStrategy<F> => ({
  isChanged: (field, input) => {
    const change = changeOf(field, input);
    return !!change && isChanged(list, change, entriesOf(input.baseline[field]));
  },
  minAppVersions: (field, input) => {
    const change = changeOf(field, input);
    const loaded = entriesOf(input.baseline[field]) ?? [];
    if (!change || 'remove' in change) return [];
    return change.set.flatMap((entry) => list.minAppVersions(entry, loadedOf(entry, loaded)));
  },
  validate: (field, input) =>
    validate(list, field, input) as ReturnType<ListStrategy<F>['validate']>,
  reconcile: (field, context) => reconcile(list, field, context),
});

/** The changes type of a list field, for callers that know their field. */
export type EntryListChange<F extends AppConfigurationListField> = NonNullable<
  AppConfigurationSave['changes'][F]
>;
