import {
  isAppConfigurationList,
  type AppConfigurationListField,
  type AppConfigurationValueField as Field,
} from '../app-configuration-list-fields.js';
import {
  appConfigurationGroupOf as groupOf,
  appConfigurationReaches,
  appConfigurationRegister as register,
  appConfigurationWritableFields,
  sameProjection,
  type AppConfigurationWritableField,
} from '../app-configuration-register.js';
import type {
  AppConfigurationChange as Change,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '../app-configuration.js';
import { rulesFor } from './app-configuration-rules.js';
import type { Effective, ModuleRules } from './app-configuration-rules-types.js';
import type { ListOutcome, ListStrategy } from './app-configuration-lists.js';
import { introSlidesStrategy } from './app-configuration-intro-slides.js';
import { newsSectionsStrategy } from './app-configuration-news-sections.js';
import { withKeptGroupValues } from './app-configuration-group-restore.js';
import { objectSwitchErrors, switchMoved } from './app-configuration-object-switch.js';
import { serviceTilesStrategy } from './app-configuration-service-tiles.js';
import { writeFields } from './app-configuration-write.js';

export { readAppConfigurationFields } from './app-configuration-projection.js';

type Changes = AppConfigurationSave['changes'];

/** One strategy per list field (contract, decision 8); the plain fields share the code below. */
const listStrategies: { [F in AppConfigurationListField]: ListStrategy<F> } = {
  voucherTiles: serviceTilesStrategy,
  newsSections: newsSectionsStrategy,
  introSlides: introSlidesStrategy,
};
const listStrategy = <F extends AppConfigurationListField>(field: F) =>
  listStrategies[field] as unknown as ListStrategy<AppConfigurationListField>;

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
    if (isAppConfigurationList(field)) return listStrategy(field).isChanged(field, input);
    const change = changeOf(input.changes, field);
    if (!change) return false;
    if (isSecret(field)) return true;
    return !appConfigurationReaches(field, input.baseline[field], change);
  });

/** Minimum app versions of the given fields, also of keys inside list entries (decision 7). */
export const appConfigurationMinimumsOf = (
  fields: readonly AppConfigurationWritableField[],
  input: AppConfigurationSave
): string[] =>
  fields.flatMap((field) => [
    ...(register[field].minAppVersion ? [register[field].minAppVersion] : []),
    ...(isAppConfigurationList(field)
      ? (listStrategy(field).minAppVersions?.(field, input) ?? [])
      : []),
  ]);

/**
 * Minimum app versions of everything a request changes. Fields restored as loaded count too, but
 * only once the comparison knows them: `reconcileAppConfiguration` returns them (contract, decision
 * 24), so a field that is not written never blocks the save.
 */
export const changedAppConfigurationMinimums = (input: AppConfigurationSave): string[] =>
  appConfigurationMinimumsOf(changedAppConfigurationFields(input), input);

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
    if (isAppConfigurationList(field)) {
      const list = listStrategy(field).validate(field, input);
      errors.push(...list.errors);
      if (list.change) changes[field] = list.change;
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
  // A foreign change inside an object switch concerns all its subfields (contract, decision 12).
  if (switchMoved(field, current, input.baseline)) return true;
  return (
    !sameProjection(stored, input.baseline[field]) &&
    !appConfigurationReaches(field, stored, changeOf(input.changes, field) as Change)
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

type Compared = Extract<ListOutcome, { status: 'compared' }>;

/** The changed lists, or the first answer that ends the request. */
const compareLists = (
  fields: readonly AppConfigurationListField[],
  context: Parameters<ListStrategy<AppConfigurationListField>['reconcile']>[1]
): Compared[] | Exclude<ListOutcome, Compared> => {
  const compared: Compared[] = [];
  for (const field of fields) {
    const outcome = listStrategy(field).reconcile(field, context);
    if (outcome.status !== 'compared') return outcome;
    compared.push(outcome);
  }
  return compared;
};

/**
 * Reconciles the changed plain fields and lists against the current text: one answer for all of
 * them, and one text to write.
 */
export const reconcileAppConfiguration = (
  raw: string,
  current: AppConfigurationFields,
  revision: string,
  input: AppConfigurationSave
) => {
  const named = changedAppConfigurationFields(input);
  const changed = named.filter((field): field is Field => !isAppConfigurationList(field));
  const lists = compareLists(named.filter(isAppConfigurationList), { current, revision, input });
  if (!Array.isArray(lists)) return lists;
  if (groupChoiceMismatch(input))
    return { status: 'rejected' as const, reason: 'groupChoiceMismatch' as const };
  if (isUnsupported(changed, current, input)) return { status: 'unsupported' as const };
  const conflicts = withGroups(
    changed,
    changed.filter((field) => isConflict(field, current, revision, input))
  );
  if (
    (revision !== input.baselineRevision && input.reviewedRevision !== revision) ||
    conflicts.some((field) => !input.choices?.[field]) ||
    lists.some((list) => list.undecided)
  )
    return {
      status: 'review' as const,
      conflicts: [...conflicts, ...lists.flatMap((list) => list.conflicts)],
    };
  const modules = rulesFor(changed);
  const context = { raw, current, input };
  const kept = withKeptGroupValues(
    Object.fromEntries(
      changed
        .filter((field) => input.choices?.[field] !== 'mainserver')
        .map((field) => [field, changeOf(input.changes, field) as Change])
    ),
    changed,
    conflicts,
    current,
    input
  );
  const effective = modules.reduce<Effective>(
    (result, module) => module.expand?.(result, context) ?? result,
    kept.effective
  );
  if (lockedByUnreadable(modules, effective, current)) return { status: 'unsupported' as const };
  const errors = [
    ...objectSwitchErrors(raw, effective, current),
    ...modules.flatMap((module) =>
      (module.rules ?? []).flatMap((rule) => rule(effective, context))
    ),
    ...lists.flatMap((list) => list.errors),
  ];
  if (errors.length) return { status: 'invalid' as const, errors };
  // A field a module rule adds (e.g. "Kein Button") is written like a changed one, so an
  // `unsupported` stored value refuses the save as well (contract: it stays read-only). A module
  // rule with its own message for such a value (weather: secretUnreadable) runs first. Rules only
  // add fields of the same plugin and right as the field that triggered them.
  if (Object.keys(effective).some((field) => current[field as Field]?.state === 'unsupported'))
    return { status: 'unsupported' as const };
  return {
    status: 'ready' as const,
    content: lists.reduce(
      (content, list) => list.write(content),
      writeFields(raw, current, effective, modules)
    ),
    // Fields restored as loaded, for their minimum app version (contract, decision 24).
    ...(kept.restored.length ? { restored: kept.restored } : {}),
  };
};
