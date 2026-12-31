import { applyEdits, getNodeValue, modify, type Node } from 'jsonc-parser';

import {
  newsSections,
  newsSectionSchema,
  type NewsSectionEdit,
  type NewsSectionProjection,
} from '../app-configuration-news.js';
import { appConfigurationRegister as register, sameProjection } from '../app-configuration-register.js';
import type {
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '../app-configuration.js';
import { nodeAt } from './app-configuration-json.js';
import {
  fingerprint,
  hasRepeatedOrigin,
  refusesWholeList,
  wholeListConflict,
  type ListStrategy,
} from './app-configuration-lists.js';

/**
 * News sections (OpenSpec `add-app-news-configuration`): a list that can grow, shrink and be
 * reordered. Conflicts concern the whole list; every section is written from its stored text, so
 * unknown keys stay as they are (decisions 4 and 5).
 */

type Field = 'newsSections';
type Change = NonNullable<AppConfigurationSave['changes'][Field]>;

/** A key named twice anywhere in an entry: rewriting it would lose one of the values. */
const hasDoubledKey = (node: Node): boolean => {
  const children = node.children ?? [];
  if (node.type === 'object') {
    const names = children.map((property) => String(property.children?.[0]?.value));
    if (new Set(names).size !== names.length) return true;
  }
  return children.some(hasDoubledKey);
};

const projectSection = (node: Node, origin: number) => {
  if (node.type !== 'object' || hasDoubledKey(node)) return undefined;
  const stored = getNodeValue(node) as Record<string, unknown>;
  const parsed = newsSectionSchema.safeParse({
    origin,
    fingerprint: fingerprint(stored),
    ...Object.fromEntries(
      newsSections.keyNames.flatMap((key) => {
        const { path } = newsSections.keys[key];
        return path in stored ? [[key, stored[path]]] : [];
      })
    ),
  });
  return parsed.success ? parsed.data : undefined;
};

/** Projection of the list at `node`; `unsupported` unless every entry can be read and kept. */
export const projectNewsSections = (node: Node) => {
  const sections = node.type === 'array' ? (node.children ?? []).map(projectSection) : [];
  return sections.length && sections.every((section) => section !== undefined)
    ? { state: 'value' as const, value: sections }
    : { state: 'unsupported' as const };
};

/** The sections of a projection; none for a missing list, `undefined` for an unreadable one. */
const sectionsOf = (projected: AppConfigurationFields[Field]) => {
  if (projected?.state === 'missing') return [];
  return projected?.state === 'value' ? (projected.value as NewsSectionProjection[]) : undefined;
};

const isChanged = (change: Change, loaded: readonly NewsSectionProjection[] | undefined) => {
  if (!loaded) return true;
  return 'remove' in change
    ? loaded.length > 0
    : !loaded.length || !newsSections.isUnchanged(change.set, loaded);
};

/** An origin the loaded list does not have; its section cannot be compared with stock. */
const isUnknownOrigin = ({ origin }: NewsSectionEdit, loaded: readonly NewsSectionProjection[]) =>
  origin !== null && origin >= loaded.length;

const errorsOf = (sections: readonly NewsSectionEdit[], loaded: readonly NewsSectionProjection[]) => {
  if (!newsSections.isSizeAllowed(sections.length, loaded.length))
    return [{ field: 'newsSections', code: 'invalidValue' } satisfies AppConfigurationFieldError];
  return newsSections
    .check(sections, loaded)
    .map(
      ({ index, key, code }) =>
        ({ field: 'newsSections', code, item: { index, key } }) satisfies AppConfigurationFieldError
    );
};

/** Text of one section: the stored one with its changed keys, or a new object. */
const sectionText = (
  section: NewsSectionEdit,
  stored: readonly Node[],
  loaded: readonly NewsSectionProjection[],
  content: string
) => {
  const node = section.origin === null ? undefined : stored[section.origin];
  const start = node ? content.slice(node.offset, node.offset + node.length) : '{}';
  return newsSections
    .changedKeys(section, newsSections.loadedOf(section, loaded))
    .reduce((text, key) => {
      const value = newsSections.writtenValue(section, key);
      return applyEdits(text, modify(text, [newsSections.keys[key].path], value, {}));
    }, start);
};

const write = (content: string, change: Change, loaded: readonly NewsSectionProjection[]) => {
  const path = [...register.newsSections.path];
  if ('remove' in change) return applyEdits(content, modify(content, path, undefined, {}));
  const list = nodeAt(content, path);
  const texts = change.set.map((section) =>
    sectionText(section, list?.children ?? [], loaded, content)
  );
  const text = `[${texts.join(',')}]`;
  if (list) return content.slice(0, list.offset) + text + content.slice(list.offset + list.length);
  return applyEdits(content, modify(content, path, JSON.parse(text), {}));
};

export const newsSectionsStrategy: ListStrategy<Field> = {
  isChanged: (field, input) => {
    const change = input.changes[field];
    return !!change && isChanged(change, sectionsOf(input.baseline[field]));
  },
  minAppVersions: (field, input) => {
    const change = input.changes[field];
    const loaded = sectionsOf(input.baseline[field]) ?? [];
    if (!change || 'remove' in change) return [];
    return change.set.flatMap((section) =>
      newsSections
        .changedKeys(section, newsSections.loadedOf(section, loaded))
        .flatMap((key) => newsSections.keys[key].minAppVersion ?? [])
    );
  },
  validate: (field, input) => {
    const change = input.changes[field];
    const loaded = sectionsOf(input.baseline[field]);
    // A wrong origin or an unreadable list is refused in `reconcile`, with its own answer.
    if (!change || 'remove' in change || !loaded) return { errors: [], change };
    if (change.set.some((section) => isUnknownOrigin(section, loaded)))
      return { errors: [], change };
    return { errors: errorsOf(change.set, loaded), change };
  },
  reconcile: (field, context) => {
    const { current, input } = context;
    const change = input.changes[field] as Change;
    const loaded = sectionsOf(input.baseline[field]);
    const stored = sectionsOf(current[field]);
    if (!loaded || !stored) return { status: 'unsupported' };
    if (
      'set' in change &&
      (hasRepeatedOrigin(change.set.map((section) => section.origin)) ||
        change.set.some((section) => isUnknownOrigin(section, loaded)))
    )
      return { status: 'rejected', reason: 'invalidOrigin' };
    if (refusesWholeList(field, input)) return { status: 'rejected', reason: 'listConflict' };
    if (!sameProjection(loaded, stored)) return wholeListConflict(field, context);
    return {
      status: 'compared',
      conflicts: [],
      undecided: false,
      errors: [],
      write: (content) => write(content, change, loaded),
    };
  },
};
