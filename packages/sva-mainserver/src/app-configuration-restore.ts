import type { AppConfigurationValueField as Field } from './app-configuration-list-fields.js';
import {
  appConfigurationGroupMembers,
  appConfigurationGroupOf as groupOf,
  appConfigurationRegister as register,
  appConfigurationTarget,
  sameProjection,
} from './app-configuration-register.js';
import type {
  AppConfigurationChange as Change,
  AppConfigurationFields,
  AppConfigurationSave,
} from './app-configuration.js';

/**
 * „Meine Änderung“ restores a group as loaded (contract, decision 24; general, decision 35). Shared
 * by the server, which writes it, and the page, whose conflict row shows it, so both agree.
 */

type Stored = AppConfigurationFields[keyof AppConfigurationFields];

const groupSwitch = (group: string) =>
  appConfigurationGroupMembers(group).find((field) => register[field].kind === 'objectSwitch');

/**
 * Only groups of an object switch restore: their row names fields the Mainserver changed next to
 * the edited ones (general, decision 21). Rows of other groups name only changed fields.
 */
export const appConfigurationRestoresGroup = (group: string | undefined): group is string =>
  group !== undefined && groupSwitch(group) !== undefined;

/**
 * The change that writes a field exactly as loaded; none when that is impossible: a value outside
 * the save rules, one that would be written in another form (HTML stock), a switch that was off
 * (writing off would drop what the Mainserver added since loading) or is on anyway, or a field the
 * Mainserver now holds in a form the studio cannot read (it stays read-only; contract, decision 24).
 */
export const appConfigurationRestoring = (
  field: Field,
  loaded: Stored,
  current: Stored
): Change | undefined => {
  if (current?.state === 'unsupported') return undefined;
  const entry = register[field];
  // A switch comes back on only when it is off now; one that is on needs nothing.
  if (entry.kind === 'objectSwitch')
    return loaded?.state === 'value' &&
      loaded.value === true &&
      !(current?.state === 'value' && current.value === true)
      ? { set: true }
      : undefined;
  if (entry.kind === 'secret') return undefined;
  let change: Change | undefined;
  if (loaded?.state === 'missing') change = entry.removable ? { remove: true } : undefined;
  else if (loaded?.state === 'value') {
    const parsed = entry.save.safeParse(loaded.value);
    change = parsed.success ? ({ set: parsed.data } as Change) : undefined;
  }
  return change && sameProjection(appConfigurationTarget(field, change), loaded)
    ? change
    : undefined;
};

/**
 * Fields a request may restore: those with their own choice `studio` in a group that restores, and
 * that group's switch, which subfields need (general, decision 27). Fields the request changes are
 * written as changed instead.
 */
export const appConfigurationRestoreCandidates = (
  input: Pick<AppConfigurationSave, 'changes' | 'choices'>
): Field[] => {
  const chosen = Object.entries(input.choices ?? {})
    .filter(([name, choice]) => choice === 'studio' && name in register)
    .map(([name]) => name as Field)
    .filter((field) => appConfigurationRestoresGroup(groupOf(field)));
  const switches = chosen.map((field) => groupSwitch(groupOf(field) as string) as Field);
  return [...new Set([...switches, ...chosen])].filter((field) => !(field in input.changes));
};
