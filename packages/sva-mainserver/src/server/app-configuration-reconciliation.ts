import { isDeepStrictEqual } from 'node:util';

import {
  applyEdits,
  getNodeValue,
  modify,
  parseTree,
  type Node,
  type ParseError,
} from 'jsonc-parser';

import {
  appConfigurationFields,
  appConfigurationFieldsOf,
  appConfigurationRegister as register,
  type AppConfigurationField as Field,
} from '../app-configuration-register.js';
import type {
  AppConfigurationChange as Change,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '../app-configuration.js';

type Projected = NonNullable<AppConfigurationFields[Field]>;
type Changes = AppConfigurationSave['changes'];

const missing = { state: 'missing' } as const;
const unsupported = { state: 'unsupported' } as const;

/** `undefined` = key absent, `null` = a container on the way is no object or a key is duplicated. */
const readNode = (root: Node, path: readonly string[]): Node | undefined | null => {
  let node: Node | undefined = root;
  for (const key of path) {
    if (!node) return undefined;
    if (node.type !== 'object') return null;
    const matches: Node[] =
      node.children?.filter((property) => property.children?.[0]?.value === key) ?? [];
    if (matches.length > 1) return null;
    node = matches[0]?.children?.[1];
  }
  return node;
};

/**
 * Root node of a readable configuration file: valid JSON and an object. A duplicate key only makes
 * the fields on its path `unsupported` (module contract, design 6), see `readNode`.
 */
const parse = (raw: string) => {
  try {
    JSON.parse(raw);
  } catch {
    return undefined;
  }
  const errors: ParseError[] = [];
  const root = parseTree(raw, errors, { disallowComments: true });
  return root?.type === 'object' && !errors.length ? root : undefined;
};

const typeChecks = {
  boolean: (value: unknown) => typeof value === 'boolean',
  number: (value: unknown) => typeof value === 'number',
  text: (value: unknown) => typeof value === 'string',
  url: (value: unknown) => typeof value === 'string',
} as const;

const project = (field: Field, node: Node | undefined | null): Projected => {
  if (node === undefined) return missing;
  if (node === null) return unsupported;
  const value: unknown = getNodeValue(node);
  const { kind } = register[field];
  // The secret value never leaves the server.
  if (kind === 'secret')
    return value === null || value === ''
      ? missing
      : typeof value === 'string'
        ? { state: 'set' }
        : unsupported;
  if (kind === 'url' && (value === null || value === '')) return missing;
  if (value === null) return { state: 'null' };
  return typeChecks[kind](value) ? ({ state: 'value', value } as Projected) : unsupported;
};

/** Projects every registered field of `document`; `null` if the file is not readable. */
export const readAppConfigurationFields = (
  raw: string,
  document: string
): AppConfigurationFields | null => {
  const root = parse(raw);
  if (!root) return null;
  return Object.fromEntries(
    appConfigurationFieldsOf(document).map((field) => [
      field,
      project(field, readNode(root, register[field].path)),
    ])
  );
};

/** Address and key of the water temperature service as stored in `raw`. Server-side only. */
export const readWaterTemperatureTarget = (raw: string) => {
  const root = parse(raw);
  const value = (field: Field) => {
    const node = root && readNode(root, register[field].path);
    const stored: unknown = node ? getNodeValue(node) : undefined;
    return typeof stored === 'string' && stored !== '' ? stored : undefined;
  };
  return { url: value('waterTemperatureUrl'), secret: value('waterTemperatureSecret') };
};

const isSecret = (field: Field) => register[field].kind === 'secret';

/** Whether the field's path holds a node, whatever its value. Removing a missing path writes nothing. */
const exists = (content: string, field: Field) => {
  const root = parse(content);
  return !!(root && readNode(root, register[field].path));
};

/** The projection a change leads to. */
const target = (field: Field, change: Change): Projected =>
  'remove' in change
    ? missing
    : isSecret(field)
      ? { state: 'set' }
      : ({ state: 'value', value: change.set } as Projected);

const same = (left: Projected | undefined, right: Projected | undefined) =>
  isDeepStrictEqual(left, right);

const changeOf = (changes: Changes, field: Field) => changes[field] as Change | undefined;

/**
 * Fields whose change differs from the caller's baseline. A secret change always counts: a new key
 * is never comparable, and removing also clears a stored `""` or `null` that projects as missing.
 */
export const changedAppConfigurationFields = (input: AppConfigurationSave): Field[] =>
  appConfigurationFields.filter((field) => {
    const change = changeOf(input.changes, field);
    if (!change) return false;
    if (isSecret(field)) return true;
    return !same(input.baseline[field], target(field, change));
  });

/**
 * Checks changed values against the register's save rules. Unchanged values are never checked,
 * so a stored value outside the bounds does not block saving other fields.
 */
export const validateAppConfigurationChanges = (
  input: AppConfigurationSave
):
  | { status: 'valid'; input: AppConfigurationSave }
  | { status: 'invalid'; errors: AppConfigurationFieldError[] } => {
  const errors: AppConfigurationFieldError[] = [];
  const changes: Record<string, Change> = {};
  for (const field of changedAppConfigurationFields(input)) {
    const change = changeOf(input.changes, field) as Change;
    const entry = register[field];
    if ('remove' in change) {
      if (entry.removable) changes[field] = change;
      else errors.push({ field, code: 'invalidValue' });
      continue;
    }
    const parsed = entry.save.safeParse(change.set);
    if (parsed.success) changes[field] = { set: parsed.data } as Change;
    else errors.push({ field, code: 'invalidValue' });
  }
  return errors.length
    ? { status: 'invalid', errors }
    : { status: 'valid', input: { ...input, changes: changes as Changes } };
};

const isConflict = (
  field: Field,
  current: AppConfigurationFields,
  revision: string,
  input: AppConfigurationSave
) => {
  const stored = current[field];
  // Without a comparable value, any foreign revision may have replaced the secret.
  if (isSecret(field))
    return !same(stored, input.baseline[field]) || revision !== input.baselineRevision;
  return (
    !same(stored, input.baseline[field]) &&
    !same(stored, target(field, changeOf(input.changes, field) as Change))
  );
};

const isUnsupported = (
  changed: Field[],
  current: AppConfigurationFields,
  input: AppConfigurationSave
) =>
  changed.some(
    (field) =>
      input.baseline[field] === undefined ||
      current[field]?.state === 'unsupported' ||
      input.baseline[field]?.state === 'unsupported'
  );

type Rule = (
  effective: Partial<Record<Field, Change>>,
  current: AppConfigurationFields,
  input: AppConfigurationSave
) => AppConfigurationFieldError[];

/** A key stored for one address never goes to another one (weather, decision 16 and 19). */
const addressNeedsNewSecret: Rule = (effective, current) => {
  const url = effective.waterTemperatureUrl;
  if (!url || 'remove' in url) return [];
  if (same(current.waterTemperatureUrl, target('waterTemperatureUrl', url))) return [];
  if (current.waterTemperatureSecret?.state !== 'set' || effective.waterTemperatureSecret)
    return [];
  return [{ field: 'waterTemperatureSecret', code: 'addressNeedsNewSecret' }];
};

/**
 * A new key was entered for the loaded address; when another writer changed the address since,
 * the key never goes to it (weather, decision 27).
 */
const addressChanged: Rule = (effective, current, input) => {
  const secret = effective.waterTemperatureSecret;
  if (!secret || !('set' in secret) || effective.waterTemperatureUrl) return [];
  if (same(current.waterTemperatureUrl, input.baseline.waterTemperatureUrl)) return [];
  return [{ field: 'waterTemperatureSecret', code: 'addressChanged' }];
};

/**
 * An unreadable stored key is never written, also not removed with its address; so the address
 * stays as it is until the key is fixed in the Mainserver (weather, decision 31).
 */
const secretUnreadable: Rule = (effective, current) => {
  const url = effective.waterTemperatureUrl;
  if (!url || same(current.waterTemperatureUrl, target('waterTemperatureUrl', url))) return [];
  return current.waterTemperatureSecret?.state === 'unsupported'
    ? [{ field: 'waterTemperatureSecret', code: 'secretUnreadable' }]
    : [];
};

/** Combination rules checked on the result after the conflict decisions. */
const rules: Rule[] = [secretUnreadable, addressNeedsNewSecret, addressChanged];

export const reconcileAppConfiguration = (
  raw: string,
  current: AppConfigurationFields,
  revision: string,
  input: AppConfigurationSave
) => {
  const changed = changedAppConfigurationFields(input);
  if (isUnsupported(changed, current, input)) return { status: 'unsupported' as const };
  const conflicts = changed.filter((field) => isConflict(field, current, revision, input));
  if (
    (revision !== input.baselineRevision && input.reviewedRevision !== revision) ||
    conflicts.some((field) => !input.choices?.[field])
  )
    return { status: 'review' as const, conflicts };
  const effective = Object.fromEntries(
    changed
      .filter((field) => input.choices?.[field] !== 'mainserver')
      .map((field) => [field, changeOf(input.changes, field) as Change])
  ) as Partial<Record<Field, Change>>;
  // Clearing the address removes the key in the same reconciliation, also a stored "" or null
  // and a new key sent with it (weather, decisions 16 and 22).
  const url = effective.waterTemperatureUrl;
  if (url && 'remove' in url) effective.waterTemperatureSecret = { remove: true };
  const errors = rules.flatMap((rule) => rule(effective, current, input));
  if (errors.length) return { status: 'invalid' as const, errors };
  let content = raw;
  for (const [field, change] of Object.entries(effective) as [Field, Change][]) {
    if (!isSecret(field) && same(current[field], target(field, change))) continue;
    if ('remove' in change && !exists(content, field)) continue;
    const value = 'remove' in change ? undefined : change.set;
    content = applyEdits(content, modify(content, [...register[field].path], value, {}));
  }
  return { status: 'ready' as const, content };
};
