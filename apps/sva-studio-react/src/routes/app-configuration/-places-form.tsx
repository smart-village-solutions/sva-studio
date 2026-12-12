import { StudioInsetPanel } from '@sva/studio-ui-react';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationFields, AppConfigurationSave } from '@sva/sva-mainserver';
import { VariantDifference, text } from './-module-page';
import {
  displayValue,
  effectHelp,
  fieldEditable,
  FormCard,
  SwitchRow,
  type HelpLine,
} from './-module-fields';
import { ModuleFormFrame, useModuleSave, type DraftModule } from './-module-form';
import { conflictRowsFor } from './-module-save';
import { moduleFieldEffect, type ModuleFormProps } from './-module-page-shell';

type Field = 'placesOpenStatus' | 'placesGroupOpeningTimes';
type Stored = AppConfigurationFields[Field];
/** A switch the editor moved away from its loaded position; absent = as loaded. */
type Draft = Partial<Record<Field, boolean>>;

/** Render order of the card (Figma frame 01). */
const fields: readonly Field[] = ['placesOpenStatus', 'placesGroupOpeningTimes'];
const textKey = {
  placesOpenStatus: 'openStatus',
  placesGroupOpeningTimes: 'groupOpeningTimes',
} as const;

/** What the app does without a value and with `null` (places design, table „Feldzustände“). */
const appBehaviour: Record<Field, { missing: boolean; null: boolean }> = {
  placesOpenStatus: { missing: true, null: false },
  placesGroupOpeningTimes: { missing: true, null: true },
};

/** Position of the switch as loaded: the value, or what the app does without one (places, decision 2). */
const loadedPosition = (field: Field, stored: Stored) => {
  if (stored?.state === 'value') return stored.value;
  return stored?.state === 'null' ? appBehaviour[field].null : appBehaviour[field].missing;
};

/** The page never writes `null` and writes nothing while a switch is back in its loaded position. */
const changesOf = (draft: Draft): AppConfigurationSave['changes'] =>
  Object.fromEntries(
    fields.flatMap((field) => (draft[field] === undefined ? [] : [[field, { set: draft[field] }]]))
  );

export const placesModule: DraftModule<Draft, Field> = { initialDraft: () => ({}), changesOf };

/** `null` is its own state here, unlike on the weather page (places design, „Feldzustände“). */
const placesDisplay = (
  field: Field,
  stored: AppConfigurationFields[keyof AppConfigurationFields]
) => (stored?.state === 'null' ? text('places.nullInline') : displayValue(field, stored));

/**
 * Help lines by state (Figma frames 01–04, places decisions 6 and 9). The status default is a plain
 * line: apps before 4.0.1 always show the status, so it holds wherever the form is shown (a variant
 * without the status has no grouping either and shows no form). Every other default is an
 * `appDefault` line and appears only where its field fully takes effect.
 */
const helpLines = (field: Field, stored: Stored, touched: boolean): HelpLine[] => {
  const key = `places.${textKey[field]}`;
  if (!touched && stored?.state === 'missing') {
    const fallback = text(`${key}.notSetDefault`);
    const defaultLine = field === 'placesOpenStatus' ? fallback : { appDefault: fallback };
    return [text('common.notSetYet'), defaultLine, text('places.notSetAction')];
  }
  if (!touched && stored?.state === 'null')
    return [
      text('places.null'),
      { appDefault: text(`${key}.nullDefault`) },
      text('places.notSetAction'),
    ];
  return field === 'placesOpenStatus'
    ? [text(`${key}.help`)]
    : [text(`${key}.help`), { appDefault: text(`${key}.helpOff`) }];
};

export function PlacesForm({
  document,
  version,
  canWrite,
  others,
  reportDirty,
  onSaved,
}: ModuleFormProps) {
  const state = useModuleSave({ document, version, module: placesModule, onSaved });
  const { fields: stored, draft, changes } = state;
  const { selected } = version;
  const editable = canWrite && version.editable;
  return (
    <ModuleFormFrame
      state={state}
      version={version}
      canWrite={canWrite}
      conflictTitle={text('places.conflictTitle')}
      conflictRows={
        state.review
          ? conflictRowsFor({
              conflicts: state.review.conflicts,
              loaded: stored,
              current: state.review.document.fields,
              changes,
              label: (field) => text(`places.${textKey[field]}.label`),
              display: placesDisplay,
            })
          : []
      }
      invalid={false}
      reportDirty={reportDirty}
    >
      {(lock) => (
        // One area without a tab bar (places, decision 5).
        <StudioInsetPanel>
          {lock(
            <FormCard
              title={text('places.openingTimes.title')}
              description={text('places.openingTimes.description')}
            >
              <div className="space-y-5">
                {fields.map((field) => {
                  const effect = moduleFieldEffect(selected, field);
                  const label = text(`places.${textKey[field]}.label`);
                  const minAppVersion = appConfigurationRegister[field].minAppVersion;
                  if (effect === 'none') {
                    return (
                      <div key={field} className="space-y-1">
                        <p className="text-base font-semibold text-foreground">{label}</p>
                        <p className="text-sm text-muted-foreground">
                          {effectHelp(effect, minAppVersion, [text('places.notEvaluatedByAppVersion')])}
                        </p>
                      </div>
                    );
                  }
                  const position = loadedPosition(field, stored[field]);
                  const touched = draft[field] !== undefined;
                  return (
                    <SwitchRow
                      key={field}
                      label={label}
                      help={effectHelp(effect, minAppVersion, helpLines(field, stored[field], touched))}
                      value={
                        draft[field] ?? (stored[field]?.state === 'value' ? position : undefined)
                      }
                      fallback={position}
                      nullState
                      stored={stored[field]}
                      editable={fieldEditable(editable, effect, stored[field])}
                      difference={
                        <VariantDifference
                          field={field}
                          label={label}
                          selected={selected}
                          current={stored}
                          others={others}
                          display={(value) => placesDisplay(field, value)}
                        />
                      }
                      onChange={(next) =>
                        state.change({ [field]: next === position ? undefined : next })
                      }
                    />
                  );
                })}
              </div>
            </FormCard>
          )}
        </StudioInsetPanel>
      )}
    </ModuleFormFrame>
  );
}
