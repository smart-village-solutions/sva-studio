import React from 'react';
import { StudioDetailTabs, StudioNotice } from '@sva/studio-ui-react';
import { VariantDifference, text } from './-module-page';
import { fieldEditable, type Effect } from './-module-fields';
import { ModuleFormFrame, tabState, useModuleSave } from './-module-form';
import { moduleFieldEffect, type ModuleFormProps } from './-module-page-shell';
import { useNewsCategories } from './-news-categories';
import {
  conflictRows,
  displayFields,
  draftErrors,
  fieldLabel,
  isSavedAs,
  loadedSections,
  newsDisplay,
  newsModule,
  sectionOfError,
  sectionUid,
  type Draft,
  type Errors,
  type Field,
  type Tab,
} from './-news-draft';
import { NewsDisplayTab } from './-news-display-tab';
import { NewsSectionsTab } from './-news-sections-tab';

/** What both tabs get from the form. */
export type NewsTabProps = {
  draft: Draft;
  initial: Draft;
  fields: ModuleFormProps['document']['fields'];
  errors: Errors;
  effectOf: (field: Field) => Effect;
  editableFor: (field: Field) => boolean;
  differ: (field: Field) => React.ReactNode;
  onChange: (next: Partial<Draft>) => void;
};

/** Form of the news page: two tabs on the shared save flow (Figma frames 01–06). */
export function NewsForm({
  document,
  version,
  canWrite,
  others,
  reportDirty,
  onSaved,
}: ModuleFormProps) {
  const [tab, setTab] = React.useState<Tab>('display');
  const [openSection, setOpenSection] = React.useState<string>();
  const categories = useNewsCategories();
  const sections = React.useRef<Draft['sections']>([]);
  const state = useModuleSave({
    document,
    version,
    module: newsModule,
    onSaved: (saved) => {
      // Saved sections are numbered anew; the open one stays open at its place, unless the
      // Mainserver state replaced my sections and another one may stand there.
      const place = sections.current.findIndex((section) => section.uid === openSection);
      const mine = isSavedAs(sections.current, loadedSections(saved.fields));
      setOpenSection(place >= 0 && mine ? sectionUid(place) : undefined);
      onSaved(saved);
    },
    onTab: setTab,
  });
  const { fields, initial, draft, changes, serverErrors } = state;
  sections.current = draft.sections;
  // A refused save opens the section of its first error.
  const refused = serverErrors.map((error) => sectionOfError(error, draft.sections)).find(Boolean);
  const refusedUid = refused?.uid;
  React.useEffect(() => {
    if (refusedUid) setOpenSection(refusedUid);
  }, [refusedUid]);

  const { selected } = version;
  const editable = canWrite && version.editable;
  const errors = draftErrors(draft, initial, fields, serverErrors);
  const effectOf = (field: Field) => moduleFieldEffect(selected, field);
  const tabProps: NewsTabProps = {
    draft,
    initial,
    fields,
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
        display={(value) => newsDisplay(field, value, fields[field])}
      />
    ),
    onChange: state.change,
  };
  const sectionErrors = Object.keys(errors).filter(
    (key) => !(displayFields as string[]).includes(key)
  );
  return (
    <>
      {document.derived?.newsHomeOverride && (
        <StudioNotice tone="info" title={text('news.homeOverrideTitle')}>
          {text('news.homeOverrideText')}
        </StudioNotice>
      )}
      <ModuleFormFrame
        state={state}
        version={version}
        canWrite={canWrite}
        conflictTitle={text('news.conflictTitle')}
        conflictRows={conflictRows(state.review, fields, draft, changes)}
        invalid={Object.keys(errors).length > 0}
        reportDirty={reportDirty}
      >
        {(lock) => (
          <StudioDetailTabs<Tab>
            ariaLabel={text('news.areas')}
            mobileSelectLabel={text('news.areas')}
            value={tab}
            onValueChange={setTab}
            keepMounted="all"
            tabs={[
              {
                id: 'display',
                label: text('news.display.tab'),
                icon: 'eye',
                title: null,
                ...tabState(displayFields, changes, errors),
                panel: lock(<NewsDisplayTab tab={tabProps} />),
              },
              {
                id: 'sections',
                label: text('news.sections.tab'),
                icon: 'category',
                title: null,
                ...tabState(['newsSections', ...sectionErrors], changes, errors),
                panel: lock(
                  <NewsSectionsTab
                    tab={tabProps}
                    selected={selected}
                    categories={categories}
                    open={openSection}
                    onOpen={setOpenSection}
                  />
                ),
              },
            ]}
          />
        )}
      </ModuleFormFrame>
    </>
  );
}
