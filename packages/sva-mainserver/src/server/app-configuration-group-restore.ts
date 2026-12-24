import type { AppConfigurationValueField as Field } from '../app-configuration-list-fields.js';
import {
  appConfigurationGroupOf as groupOf,
  appConfigurationRegister as register,
  sameProjection,
} from '../app-configuration-register.js';
import {
  appConfigurationRestoreCandidates,
  appConfigurationRestoresGroup,
  appConfigurationRestoring,
} from '../app-configuration-restore.js';
import type { AppConfigurationFields, AppConfigurationSave } from '../app-configuration.js';
import { objectSwitchOf } from './app-configuration-object-switch.js';
import type { Effective } from './app-configuration-rules-types.js';

const isSwitch = (field: string) => register[field as Field]?.kind === 'objectSwitch';

/**
 * „Meine Änderung“ on a group row writes what the row showed (contract, decision 24; general,
 * decision 35): in a conflicting group of an object switch decided for the studio, every field the
 * row names with its own choice `studio`, unchanged by the editor and changed in the Mainserver
 * since loading, gets its loaded value back; the switch comes back on for its subfields (general,
 * decision 27). Only groups of object switches restore, so other modules keep their behaviour.
 * The restored fields are returned as well: they count for the minimum app version like changes
 * (only those actually restored), and need the update right (choices are checked like changes).
 * Switches are written first, so their subfields find the object; subfields of a switch the editor
 * turns off stay off.
 */
export const withKeptGroupValues = (
  effective: Effective,
  changed: readonly Field[],
  conflicts: readonly Field[],
  current: AppConfigurationFields,
  input: AppConfigurationSave
): { effective: Effective; restored: Field[] } => {
  const decided = new Set(
    conflicts
      .filter((field) => input.choices?.[field] === 'studio')
      .map((field) => groupOf(field))
      .filter(appConfigurationRestoresGroup)
  );
  const switchedOff = (field: Field) => {
    const owner = objectSwitchOf(field);
    const switched = (effective as Partial<Record<string, { set?: unknown }>>)[owner ?? ''];
    return owner !== undefined && switched?.set === false;
  };
  const restored = appConfigurationRestoreCandidates(input)
    .filter(
      (field) =>
        decided.has(groupOf(field) as string) &&
        !changed.includes(field) &&
        !sameProjection(current[field], input.baseline[field]) &&
        !switchedOff(field)
    )
    .flatMap((field) => {
      const change = appConfigurationRestoring(field, input.baseline[field], current[field]);
      return change ? [[field, change] as const] : [];
    });
  if (!restored.length) return { effective, restored: [] };
  const ordered = [...restored, ...Object.entries(effective)].sort(
    ([left], [right]) => Number(isSwitch(right)) - Number(isSwitch(left))
  );
  return {
    effective: Object.fromEntries(ordered) as Effective,
    restored: restored.map(([field]) => field),
  };
};
