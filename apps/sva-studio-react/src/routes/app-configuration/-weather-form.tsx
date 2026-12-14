import React from 'react';
import { StudioDetailTabs } from '@sva/studio-ui-react';
import { VariantDifference, text } from './-module-page';
import { fieldEditable } from './-module-fields';
import { ModuleFormFrame, tabState, useModuleSave } from './-module-form';
import { moduleFieldEffect, type ModuleFormProps } from './-module-page-shell';
import { AlertsCard, WaterCard } from './-weather-cards';
import {
  conflictRowsOf,
  draftErrors,
  isUrlCleared,
  weatherDisplay,
  weatherModule,
  type Field,
  type Tab,
} from './-weather-draft';

export function WeatherForm({
  document,
  version,
  canWrite,
  others,
  reportDirty,
  onSaved,
}: ModuleFormProps) {
  const [tab, setTab] = React.useState<Tab>('alerts');
  const state = useModuleSave({ document, version, module: weatherModule, onSaved, onTab: setTab });
  const { fields, initial, draft, changes } = state;
  const { selected } = version;
  const editable = canWrite && version.editable;
  const alertsEffect = moduleFieldEffect(selected, 'weatherAlerts');
  const waterEffect = moduleFieldEffect(selected, 'waterTemperatureUrl');
  const errors = draftErrors(draft, initial, fields, state.serverErrors);
  const differ = (field: Field, label: string) => (
    <VariantDifference
      field={field}
      label={label}
      selected={selected}
      current={fields}
      others={others}
      display={(value) => weatherDisplay(field, value)}
    />
  );
  return (
    <ModuleFormFrame
      state={state}
      version={version}
      canWrite={canWrite}
      conflictTitle={text('weather.conflictTitle')}
      conflictRows={conflictRowsOf(state.review, fields, changes)}
      invalid={Object.keys(errors).length > 0}
      reportDirty={reportDirty}
    >
      {(lock) => (
        <StudioDetailTabs<Tab>
          ariaLabel={text('weather.areas')}
          mobileSelectLabel={text('weather.areas')}
          value={tab}
          onValueChange={setTab}
          keepMounted="all"
          tabs={[
            {
              id: 'alerts',
              label: text('weather.alerts.tab'),
              icon: 'alert',
              title: null,
              ...tabState(['weatherAlerts'], changes, {}),
              panel: lock(
                <AlertsCard
                  value={draft.alerts}
                  field={fields.weatherAlerts}
                  effect={alertsEffect}
                  editable={fieldEditable(editable, alertsEffect, fields.weatherAlerts)}
                  difference={differ('weatherAlerts', text('weather.alerts.label'))}
                  onChange={(alerts) => state.change({ alerts })}
                />
              ),
            },
            {
              id: 'water',
              label: text('weather.water.tab'),
              icon: 'temperature',
              title: null,
              ...tabState(
                ['waterTemperatureUrl', 'waterTemperatureSecret'],
                changes,
                errors,
                draft.secret.mode !== 'keep'
              ),
              panel: lock(
                <WaterCard
                  draft={draft}
                  fields={fields}
                  effect={waterEffect}
                  urlEditable={fieldEditable(editable, waterEffect, fields.waterTemperatureUrl)}
                  secretEditable={fieldEditable(editable, waterEffect, fields.waterTemperatureSecret)}
                  urlCleared={isUrlCleared(draft, initial)}
                  errors={errors}
                  urlDifference={differ('waterTemperatureUrl', text('weather.water.url'))}
                  secretDifference={differ(
                    'waterTemperatureSecret',
                    text('weather.water.secretName')
                  )}
                  onChange={state.change}
                />
              ),
            },
          ]}
        />
      )}
    </ModuleFormFrame>
  );
}
