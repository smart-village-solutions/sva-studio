import React from 'react';
import { StudioDetailTabs } from '@sva/studio-ui-react';
import type { AppConfigurationField } from '@sva/sva-mainserver';
import { VariantDifference, text } from './-module-page';
import { fieldEditable } from './-module-fields';
import { ModuleFormFrame, tabState, useModuleSave } from './-module-form';
import { moduleFieldEffect, type ModuleFormProps } from './-module-page-shell';
import {
  conflictRows,
  draftErrors,
  eventsDisplay,
  eventsModule,
  fieldLabel,
  tabOf,
  type Field,
  type Tab,
} from './-events-draft';
import type { EventsTabProps } from './-events-tab';
import { EventsListTab } from './-events-list-tab';
import { EventsDetailTab } from './-events-detail-tab';
import { EventsReportTab } from './-events-report-tab';

const fieldsOf = (tab: Tab) =>
  (Object.keys(tabOf) as Field[]).filter((field) => tabOf[field] === tab);

/** Form of the events page: three tabs on the shared save flow (Figma frames 01–05). */
export function EventsForm({
  document,
  version,
  canWrite,
  others,
  reportDirty,
  onSaved,
}: ModuleFormProps) {
  const [tab, setTab] = React.useState<Tab>('list');
  const state = useModuleSave({ document, version, module: eventsModule, onSaved, onTab: setTab });
  const { fields, initial, draft, changes } = state;
  const { selected } = version;
  const editable = canWrite && version.editable;
  const errors = draftErrors(draft, initial, fields, state.serverErrors, state.reviewed);
  const effectOf = (field: AppConfigurationField) => moduleFieldEffect(selected, field);
  const tabProps: EventsTabProps = {
    draft,
    initial,
    fields,
    derived: document.derived,
    errors,
    effectOf,
    editableFor: (field) => fieldEditable(editable, effectOf(field), fields[field]),
    differ: (field) => (
      <VariantDifference
        field={field}
        label={fieldLabel(field)}
        selected={selected}
        current={fields}
        others={others}
        display={(value) => eventsDisplay(field, value)}
      />
    ),
    onChange: state.change,
  };
  const area = (id: Tab, panel: React.ReactNode, changed = false) => ({
    id,
    label: text(`events.${id}.tab`),
    icon: ({ list: 'calendar', detail: 'basis', report: 'speakerphone' } as const)[id],
    title: null,
    ...tabState(fieldsOf(id), changes, errors, changed),
    panel,
  });
  return (
    <ModuleFormFrame
      state={state}
      version={version}
      canWrite={canWrite}
      conflictTitle={text('events.conflictTitle')}
      conflictRows={conflictRows(state.review, fields, changes)}
      invalid={Object.keys(errors).length > 0}
      reportDirty={reportDirty}
    >
      {(lock) => (
        <StudioDetailTabs<Tab>
          ariaLabel={text('events.areas')}
          mobileSelectLabel={text('events.areas')}
          value={tab}
          onValueChange={setTab}
          keepMounted="all"
          tabs={[
            area('list', lock(<EventsListTab tab={tabProps} />)),
            area('detail', lock(<EventsDetailTab tab={tabProps} />)),
            area(
              'report',
              lock(<EventsReportTab tab={tabProps} />),
              draft.formIntro.mode === 'replace'
            ),
          ]}
        />
      )}
    </ModuleFormFrame>
  );
}
