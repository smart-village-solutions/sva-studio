import type React from 'react';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationDocument, AppConfigurationFields } from '@sva/sva-mainserver';
import { text } from './-module-page';
import { effectHelp, ValueRow, type Effect } from './-module-fields';
import type { Draft, Errors, Field } from './-events-draft';

/** What every events tab gets from the form. */
export type EventsTabProps = {
  draft: Draft;
  initial: Draft;
  fields: AppConfigurationFields;
  derived: AppConfigurationDocument['derived'];
  errors: Errors;
  effectOf: (field: Field | 'eventsCalendarSources') => Effect;
  editableFor: (field: Field) => boolean;
  differ: (field: Field) => React.ReactNode;
  onChange: (next: Partial<Draft>) => void;
};

export const minAppVersionOf = (field: Field | 'eventsCalendarSources') =>
  appConfigurationRegister[field].minAppVersion;

type TextKey = 'dotCount' | 'limit' | 'numToRender' | 'showMoreLabel';

/**
 * Number or text row of the list and detail tabs. Without a key the app default is the
 * placeholder; `null` in the file names what the app does then (decision 3). Defaults appear only
 * where the field fully takes effect (module contract, decision 7).
 */
export function EventsValueRow({
  tab,
  field,
  draftKey,
  input,
  label,
  unit,
  help,
  appDefault,
  nullHelp,
  placeholder,
  warning,
}: {
  tab: EventsTabProps;
  field: Field;
  draftKey: TextKey;
  input: 'number' | 'text';
  label: string;
  unit?: string;
  help?: string;
  appDefault: string;
  nullHelp: string;
  placeholder: string;
  warning?: React.ReactNode;
}) {
  const value = tab.draft[draftKey];
  const effect = tab.effectOf(field);
  const lines = [...(help ? [help] : []), value === null ? nullHelp : { appDefault }];
  return (
    <>
      <ValueRow
        label={label}
        unit={unit}
        input={input}
        help={effectHelp(effect, minAppVersionOf(field), lines)}
        placeholder={effect === 'full' ? placeholder : undefined}
        stored={tab.fields[field]}
        value={value}
        editable={tab.editableFor(field)}
        removable={appConfigurationRegister[field].removable}
        error={tab.errors[field]}
        difference={tab.differ(field)}
        onChange={(next) => tab.onChange({ [draftKey]: next })}
      />
      {warning}
    </>
  );
}

/** Help lines of a switch: „Noch nicht festgelegt …“ while no key is set (frame 05). */
export const switchHelp = (
  effect: Effect,
  field: Field,
  value: boolean | undefined,
  lines: readonly (string | { appDefault: string })[]
) =>
  effectHelp(
    effect,
    minAppVersionOf(field),
    value === undefined
      ? [text('events.list.notSet'), ...lines, text('events.list.notSetAction')]
      : lines
  );
