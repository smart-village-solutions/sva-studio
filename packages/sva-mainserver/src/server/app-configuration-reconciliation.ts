import { applyEdits, getNodeValue, modify } from 'jsonc-parser';

import { paragraphsOf } from '../app-configuration-html-text.js';
import {
  appConfigurationGroupOf as groupOf,
  appConfigurationRegister as register,
  appConfigurationTarget,
  appConfigurationWritableFields,
  sameProjection,
  type AppConfigurationValueField as Field,
  type AppConfigurationWritableField,
} from '../app-configuration-register.js';
import type {
  AppConfigurationChange as Change,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '../app-configuration.js';
import { nodeAt, nodeExists, removeIfEmpty } from './app-configuration-json.js';
import { rulesFor } from './app-configuration-rules.js';
import type { Effective, ModuleRules } from './app-configuration-rules-types.js';
import { isAppConfigurationTileList } from '../app-configuration-service-tiles.js';
import {
  changedServiceTileEdits,
  reconcileServiceTiles,
  validateServiceTiles,
} from './app-configuration-service-tiles.js';

export { readAppConfigurationFields } from './app-configuration-projection.js';

type Changes = AppConfigurationSave['changes'];

const isSecret = (field: Field) => register[field].kind === 'secret';
const changeOf = (changes: Changes, field: Field) => changes[field] as Change | undefined;

/**
 * Fields whose change differs from the caller's baseline. A secret change always counts: a new key
 * is never comparable, and removing also clears a stored `""` or `null` that projects as missing.
 */
export const changedAppConfigurationFields = (
  input: AppConfigurationSave
): AppConfigurationWritableField[] =>
  appConfigurationWritableFields.filter((field) => {
    if (isAppConfigurationTileList(field)) return changedServiceTileEdits(field, input).length > 0;
    const change = changeOf(input.changes, field);
    if (!change) return false;
    if (isSecret(field)) return true;
    return !sameProjection(input.baseline[field], appConfigurationTarget(field, change));
  });

/** Fields with a single value among `fields`; tile lists take their own path. */
const valueFields = (fields: readonly AppConfigurationWritableField[]) =>
  fields.filter((field): field is Field => !isAppConfigurationTileList(field));

/**
 * Checks changed values against the register's save rules. Unchanged values are never checked,
 * so a stored value outside the bounds does not block saving other fields. Extra details of a
 * change (`replaceHtml`) are kept.
 */
export const validateAppConfigurationChanges = (
  input: AppConfigurationSave
):
  | { status: 'valid'; input: AppConfigurationSave }
  | { status: 'invalid'; errors: AppConfigurationFieldError[] } => {
  const errors: AppConfigurationFieldError[] = [];
  const changes: Record<string, unknown> = {};
  for (const field of changedAppConfigurationFields(input)) {
    if (isAppConfigurationTileList(field)) {
      const tiles = validateServiceTiles(field, input);
      errors.push(...tiles.errors);
      if (tiles.change) changes[field] = tiles.change;
      continue;
    }
    const change = changeOf(input.changes, field) as Change;
    const entry = register[field];
    if ('remove' in change) {
      if (entry.removable) changes[field] = change;
      else errors.push({ field, code: 'invalidValue' });
      continue;
    }
    const parsed = entry.save.safeParse(change.set);
    if (parsed.success) changes[field] = { ...change, set: parsed.data } as Change;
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
    return !sameProjection(stored, input.baseline[field]) || revision !== input.baselineRevision;
  return (
    !sameProjection(stored, input.baseline[field]) &&
    !sameProjection(stored, appConfigurationTarget(field, changeOf(input.changes, field) as Change))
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

/** A change to fields a module locks together while one of them is unreadable (decision 21). */
const lockedByUnreadable = (
  modules: readonly ModuleRules[],
  effective: Effective,
  current: AppConfigurationFields
) =>
  modules.some((module) =>
    (module.lockedTogether ?? []).some(
      (fields) =>
        fields.some((field) => field in effective) &&
        fields.some((field) => current[field]?.state === 'unsupported')
    )
  );

/** Different decisions inside one field group are refused (contract, decision 10). */
const groupChoiceMismatch = (input: AppConfigurationSave) => {
  const byGroup = new Map<string, Set<string>>();
  for (const [field, choice] of Object.entries(input.choices ?? {})) {
    const group = groupOf(field as Field);
    if (group && choice) byGroup.set(group, (byGroup.get(group) ?? new Set()).add(choice));
  }
  return [...byGroup.values()].some((choices) => choices.size > 1);
};

/** A conflict in a group is decided for every changed field of that group (contract, decision 10). */
const withGroups = (changed: readonly Field[], conflicts: readonly Field[]) => {
  const groups = new Set(conflicts.map(groupOf).filter((group) => group !== undefined));
  return changed.filter((field) => {
    const group = groupOf(field);
    return conflicts.includes(field) || (group !== undefined && groups.has(group));
  });
};

/** The JSON written for a set value: HTML text as escaped paragraphs, everything else as typed. */
const storedValue = (field: Field, value: unknown) =>
  register[field].kind === 'htmlText' ? paragraphsOf(String(value)) : value;

/**
 * A key stored as `null` (or `""` for a URL) projects as missing; a removal of it must still
 * delete the key, so it is never skipped as unchanged.
 */
const isNullishStored = (raw: string, field: Field) => {
  const node = nodeAt(raw, register[field].path);
  const stored: unknown = node ? getNodeValue(node) : undefined;
  return stored === null || (stored === '' && register[field].kind !== 'text');
};

/** Writes the effective changes into `raw`, then removes containers left empty by a removal. */
const write = (
  raw: string,
  current: AppConfigurationFields,
  effective: Effective,
  modules: readonly ModuleRules[]
) => {
  let content = raw;
  const removed: (readonly string[])[] = [];
  for (const [field, change] of Object.entries(effective) as [Field, Change][]) {
    const { path } = register[field];
    const unchanged = sameProjection(current[field], appConfigurationTarget(field, change));
    if (!isSecret(field) && !isNullishStored(raw, field) && unchanged) continue;
    if ('remove' in change && !nodeExists(content, path)) continue;
    const value = 'remove' in change ? undefined : storedValue(field, change.set);
    content = applyEdits(content, modify(content, [...path], value, {}));
    if ('remove' in change) removed.push(path);
  }
  for (const prune of modules.flatMap((module) => module.pruneOnRemove ?? []))
    if (removed.some((path) => prune.path.every((key, index) => path[index] === key)))
      content = removeIfEmpty(content, prune.path, prune.isEmptyKey);
  return content;
};

export const reconcileAppConfiguration = (
  raw: string,
  current: AppConfigurationFields,
  revision: string,
  input: AppConfigurationSave
) => {
  // A tile list is the whole file (`voucherHome`), so a request names nothing else (contract 3).
  const tileList = appConfigurationWritableFields.find(
    (field) => isAppConfigurationTileList(field) && input.changes[field]
  );
  if (tileList && isAppConfigurationTileList(tileList))
    return reconcileServiceTiles(tileList, raw, current, revision, input);
  const changed = valueFields(changedAppConfigurationFields(input));
  if (groupChoiceMismatch(input))
    return { status: 'rejected' as const, reason: 'groupChoiceMismatch' as const };
  if (isUnsupported(changed, current, input)) return { status: 'unsupported' as const };
  const conflicts = withGroups(
    changed,
    changed.filter((field) => isConflict(field, current, revision, input))
  );
  if (
    (revision !== input.baselineRevision && input.reviewedRevision !== revision) ||
    conflicts.some((field) => !input.choices?.[field])
  )
    return { status: 'review' as const, conflicts };
  const modules = rulesFor(changed);
  const context = { raw, current, input };
  const effective = modules.reduce<Effective>(
    (result, module) => module.expand?.(result, context) ?? result,
    Object.fromEntries(
      changed
        .filter((field) => input.choices?.[field] !== 'mainserver')
        .map((field) => [field, changeOf(input.changes, field) as Change])
    )
  );
  if (lockedByUnreadable(modules, effective, current)) return { status: 'unsupported' as const };
  const errors = modules.flatMap((module) =>
    (module.rules ?? []).flatMap((rule) => rule(effective, context))
  );
  if (errors.length) return { status: 'invalid' as const, errors };
  // A field a module rule adds (e.g. "Kein Button") is written like a changed one, so an
  // `unsupported` stored value refuses the save as well (contract: it stays read-only). A module
  // rule with its own message for such a value (weather: secretUnreadable) runs first. Rules only
  // add fields of the same plugin and right as the field that triggered them.
  if (Object.keys(effective).some((field) => current[field as Field]?.state === 'unsupported'))
    return { status: 'unsupported' as const };
  return { status: 'ready' as const, content: write(raw, current, effective, modules) };
};
