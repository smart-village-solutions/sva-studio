import React from 'react';
import { StudioConfirmDialog } from '@sva/studio-ui-react';
import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationFields } from '@sva/sva-mainserver';
import { text } from './-module-page';
import { effectHelp, FormCard, SwitchRow, ValueRow, type Effect } from './-module-fields';
import {
  hasUnknownLocationContent,
  valuesLostBySwitchOff,
  type Errors,
  type SettingsDraft,
  type SettingsField,
} from './-general-draft';

/**
 * Reiter „Standort“ (Figma frames 01, 05, 06, 07; decisions 3 and 5): the main switch as object
 * switch, its subfields only while on, the fallback location as a pair.
 */
export function GeneralLocationTab({
  draft,
  fields,
  errors,
  effectOf,
  editableFor,
  differ,
  onChange,
}: {
  draft: SettingsDraft;
  fields: AppConfigurationFields;
  errors: Errors;
  effectOf: (field: SettingsField) => Effect;
  editableFor: (field: SettingsField) => boolean;
  differ: (field: SettingsField) => React.ReactNode;
  onChange: (next: Partial<SettingsDraft>) => void;
}) {
  const [confirmOff, setConfirmOff] = React.useState(false);
  const locked = hasUnknownLocationContent(fields) && draft.location;
  const lost = valuesLostBySwitchOff(fields);
  const help = (field: SettingsField, lines: string[]) =>
    effectHelp(effectOf(field), appConfigurationRegister[field].minAppVersion, lines);
  const switchHelp = () => {
    if (draft.location) return text('general.location.switchOnHelp');
    // Only an explicit `false` hides „Mein Standort“ in the defect reporter (decision 3, finding 3).
    // A stored value at all (on or `false`) is `false` after saving; only a missing key or `null`
    // that stays off keeps the button.
    const explicitOff = fields.locationService?.state === 'value';
    return text(
      explicitOff ? 'general.location.switchOffHelp' : 'general.location.switchMissingHelp'
    );
  };
  const position = (key: 'latitude' | 'longitude', errorKey: 'lat' | 'lng') => (
    <div className="max-w-[480px]">
      <ValueRow
        label={text(`general.location.${key}`)}
        help={help('locationDefaultPosition', [text(`general.location.${key}Help`)])}
        input="text"
        stored={fields.locationDefaultPosition}
        value={draft[key]}
        editable={editableFor('locationDefaultPosition')}
        removable={false}
        // A refusal of the server for the pair shows once, at the first coordinate (review #2602).
        error={
          errors[`locationDefaultPosition.${errorKey}`] ??
          (errorKey === 'lat' ? errors.locationDefaultPosition : undefined)
        }
        onChange={(value) => onChange({ [key]: value })}
      />
    </div>
  );
  return (
    <FormCard
      title={text('general.location.title')}
      description={text('general.location.description')}
    >
      <SwitchRow
        label={text('general.location.switch')}
        // Locked: the hint replaces the help text (Figma frame 07).
        help={
          locked ? text('general.location.lockedText') : help('locationService', [switchHelp()])
        }
        value={draft.location}
        stored={fields.locationService}
        editable={editableFor('locationService') && !locked}
        difference={differ('locationService')}
        error={errors.locationService}
        onChange={(on) => {
          if (!on && lost.length > 0) setConfirmOff(true);
          else onChange({ location: on });
        }}
      />
      {draft.location && (
        <>
          <SwitchRow
            label={text('general.location.alternative')}
            help={help('alternativeLocation', [text('general.location.alternativeHelp')])}
            value={draft.alternative}
            fallback
            stored={fields.alternativeLocation}
            editable={editableFor('alternativeLocation')}
            difference={differ('alternativeLocation')}
            error={errors.alternativeLocation}
            onChange={(alternative) => onChange({ alternative })}
          />
          {position('latitude', 'lat')}
          {position('longitude', 'lng')}
          {differ('locationDefaultPosition')}
        </>
      )}
      <StudioConfirmDialog
        open={confirmOff}
        title={text('general.location.offTitle')}
        description={`${text('general.location.offText')} ${text(
          lost.length === 1 ? 'general.location.offLostOne' : 'general.location.offLostMany',
          { values: lost.join(text('general.location.and')) }
        )}`}
        confirmLabel={text('general.location.offConfirm')}
        cancelLabel={text('general.location.offCancel')}
        onConfirm={() => {
          setConfirmOff(false);
          onChange({ location: false });
        }}
        onCancel={() => setConfirmOff(false)}
      />
    </FormCard>
  );
}
