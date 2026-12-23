import { applyEdits, getNodeValue, modify, type Node } from 'jsonc-parser';

import type { AppConfigurationValueField as Field } from '../app-configuration-list-fields.js';
import {
  appConfigurationFields,
  appConfigurationRegister as register,
  type AppConfigurationField,
} from '../app-configuration-register.js';
import type { AppConfigurationFieldError, AppConfigurationFields } from '../app-configuration.js';
import { nodeAt } from './app-configuration-json.js';
import { fingerprint } from './app-configuration-lists.js';
import type { Effective } from './app-configuration-rules-types.js';

/**
 * Feldart „Objekt-Schalter“ (contract, decision 12): a switch whose path is also the object of its
 * subfields. The app treats any true value as on and only `false` as off (`settings.locationService`,
 * `SueReportLocation.tsx` `locationService !== false`). Subfields name the switch in `switchPath`.
 */

const samePath = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((key, index) => key === right[index]);
const switchPathOf = (field: AppConfigurationField) =>
  (register[field] as { switchPath?: readonly string[] }).switchPath;

/** The object switch a subfield lives in. */
export const objectSwitchOf = (field: AppConfigurationField): AppConfigurationField | undefined => {
  const path = switchPathOf(field);
  if (!path || register[field].kind === 'objectSwitch') return undefined;
  return appConfigurationFields.find(
    (candidate) =>
      register[candidate].kind === 'objectSwitch' && samePath(register[candidate].path, path)
  );
};

/** Keys of the switch object that the register knows: the first key of each subfield path. */
const knownKeys = (path: readonly string[]) =>
  appConfigurationFields
    .filter((field) => register[field].kind !== 'objectSwitch')
    .map((field) => ({ field, switchPath: switchPathOf(field) }))
    .filter(({ switchPath }) => switchPath && samePath(switchPath, path))
    .map(({ field }) => register[field].path[path.length]);

type Projected = NonNullable<AppConfigurationFields[AppConfigurationField]>;

/** Projection of a switch: `false` stays apart from `null` and a missing key, which are both off. */
export const projectObjectSwitch = (path: readonly string[], node: Node): Projected => {
  const stored: unknown = getNodeValue(node);
  if (stored === null) return { state: 'null' };
  const isObject = typeof stored === 'object' && !Array.isArray(stored);
  if (typeof stored !== 'boolean' && !isObject) return { state: 'unsupported' };
  const known = knownKeys(path);
  return {
    state: 'value',
    value: stored !== false,
    unknownContent: isObject && Object.keys(stored).some((key) => !known.includes(key)),
    fingerprint: fingerprint(stored),
  } as Projected;
};

/**
 * A subfield stored in a shape the studio cannot edit counts as unknown content of its switch:
 * switching off would drop it (general, decision 5; contract, decision 12).
 */
export const withUnreadableSubfields = (fields: AppConfigurationFields): AppConfigurationFields =>
  Object.fromEntries(
    Object.entries(fields).map(([name, projected]) => {
      const field = name as AppConfigurationField;
      if (register[field].kind !== 'objectSwitch' || projected?.state !== 'value')
        return [name, projected];
      const unreadable = Object.entries(fields).some(
        ([child, value]) =>
          objectSwitchOf(child as AppConfigurationField) === field && value?.state === 'unsupported'
      );
      return [name, unreadable ? { ...projected, unknownContent: true } : projected];
    })
  );

/** A subfield is missing while its switch holds `true`, `false`, `null` or nothing. */
export const switchHoldsNoObject = (node: Node | undefined | null) =>
  node === undefined || node?.type === 'boolean' || node?.type === 'null';

/** On writes an object (its subfields follow in the same edit), off writes `false`. */
export const storedSwitchValue = (on: boolean) => (on ? {} : false);

/** Replaces a stored `true` (or anything else but an object) by `{}` before a subfield is set. */
export const withSwitchObject = (content: string, field: Field) => {
  const path = objectSwitchOf(field) && switchPathOf(field);
  if (!path || nodeAt(content, path)?.type === 'object') return content;
  return applyEdits(content, modify(content, [...path], {}, {}));
};

/** Whether the stored switch object changed since loading; then every subfield change conflicts. */
export const switchMoved = (
  field: AppConfigurationField,
  current: AppConfigurationFields,
  baseline: AppConfigurationFields
) => {
  const owner = objectSwitchOf(field);
  return owner !== undefined && JSON.stringify(current[owner]) !== JSON.stringify(baseline[owner]);
};

const isOn = (stored: AppConfigurationFields[AppConfigurationField] | undefined) =>
  stored?.state === 'value' && stored.value === true;

/**
 * Combination rules of object switches. Subfields are only written while their switch is on, also
 * when the same request turns it on; the reconciliation never creates the object on the side
 * (general, decision 4). Off writes `false` and is refused while the object holds unknown keys or
 * the same request changes subfields.
 */
export const objectSwitchErrors = (
  raw: string,
  effective: Effective,
  current: AppConfigurationFields
): AppConfigurationFieldError[] => {
  const changes = effective as Partial<Record<AppConfigurationField, { set?: unknown }>>;
  const errors: AppConfigurationFieldError[] = [];
  for (const [name, change] of Object.entries(changes)) {
    const field = name as AppConfigurationField;
    if (register[field].kind === 'objectSwitch' && change?.set === false) {
      const stored = current[field] as { unknownContent?: boolean } | undefined;
      if (stored?.unknownContent) errors.push({ field, code: 'switchOffUnknownContent' });
      continue;
    }
    const owner = objectSwitchOf(field);
    if (!owner || !change || !('set' in change)) continue;
    const switched = changes[owner]?.set;
    if (switched === false) errors.push({ field, code: 'switchOffWithValues' });
    else if (switched !== true && !isOn(current[owner]) && !nodeIsObject(raw, owner))
      errors.push({ field, code: 'requiresEnabled' });
  }
  return errors;
};

const nodeIsObject = (raw: string, owner: AppConfigurationField) =>
  nodeAt(raw, register[owner].path)?.type === 'object';
