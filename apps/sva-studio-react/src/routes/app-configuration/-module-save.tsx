import React from 'react';
import { Card, CardTitle, Select, StudioField, StudioNotice } from '@sva/studio-ui-react';
import type { AppConfigurationFields, AppConfigurationSave, AppConfigurationSyncResult } from '@sva/sva-mainserver';
import { text } from './-module-page';
import { displayValue } from './-module-fields';

type FieldName = keyof AppConfigurationFields;
type Projected = AppConfigurationFields[FieldName];

/** One differing field of a conflict: what was loaded, what I changed, what the Mainserver has. */
export type ConflictRow = {
  field: FieldName;
  label: string;
  loaded: string;
  mine: string;
  mainserver: string;
  help?: string;
};

/** Frame 04: error notice and the card „Abweichende Felder“ with one choice per field. */
export function ConflictCard({
  rows,
  choices,
  choose,
  title,
}: {
  rows: ConflictRow[];
  choices: AppConfigurationSave['choices'];
  choose: (field: FieldName, value: 'studio' | 'mainserver' | undefined) => void;
  title: string;
}) {
  // The revision changed, but nothing contradicts the editor's changes: only confirm.
  if (rows.length === 0)
    return (
      <StudioNotice tone="warning" role="alert" title={text('common.conflict.revisionTitle')}>
        {text('common.conflict.revisionText')}
      </StudioNotice>
    );
  return (
    <>
      <StudioNotice tone="error" role="alert" title={title}>
        {text('common.conflict.description')}
      </StudioNotice>
      <Card className="space-y-4 p-6">
        <div className="space-y-1">
          <CardTitle className="text-xl">{text('common.conflict.fieldsTitle')}</CardTitle>
          {rows.map((row) => (
            <p key={row.field} className="text-muted-foreground">
              {text('common.conflict.summary', {
                field: row.label,
                loaded: row.loaded,
                mine: row.mine,
                mainserver: row.mainserver,
              })}
            </p>
          ))}
        </div>
        <div className="flex flex-wrap gap-6">
          {rows.map((row) => (
            <StudioField
              key={row.field}
              id={`conflict-${row.field}`}
              label={text('common.conflict.question', { field: row.label })}
              description={
                row.help ??
                text('common.conflict.choiceHelp', { mine: row.mine, mainserver: row.mainserver })
              }
              // Question on one line from the tablet width on, like frame 04; select and help 240 px.
              className="w-full sm:w-auto sm:[&>label]:whitespace-nowrap [&>p]:max-w-[240px]"
            >
              <Select
                id={`conflict-${row.field}`}
                className="w-full sm:w-[240px]"
                value={choices?.[row.field] ?? ''}
                onChange={(event) => {
                  const value = event.target.value;
                  choose(row.field, value === 'studio' || value === 'mainserver' ? value : undefined);
                }}
              >
                <option value="">{text('common.conflict.choose')}</option>
                <option value="studio">{text('common.conflict.keepMine')}</option>
                <option value="mainserver">{text('common.conflict.keepMainserver')}</option>
              </Select>
            </StudioField>
          ))}
        </div>
      </Card>
    </>
  );
}

/** Save bar: status line, optional result notice and the primary action when usable. */
export function SaveBar({
  status,
  notice,
  action,
  statusRef,
}: {
  status: string;
  notice?: React.ReactNode;
  action?: React.ReactNode;
  /** Receives focus when the action that had it disappears. */
  statusRef?: React.Ref<HTMLParagraphElement>;
}) {
  return (
    <section className="space-y-2 rounded-xl border border-border bg-card p-6">
      {notice}
      <p ref={statusRef} tabIndex={-1} role="status" className="text-base text-muted-foreground outline-none">
        {status}
      </p>
      {action ? <div className="flex flex-wrap justify-end gap-2">{action}</div> : null}
    </section>
  );
}

/** Feedback text for a result that did not save. */
export const failureText = (
  result: Exclude<AppConfigurationSyncResult, { status: 'saved' | 'review' }>
) => {
  switch (result.status) {
    case 'rejected':
      return text(`common.rejected.${result.reason}`);
    case 'invalid':
      return text('common.invalid');
    case 'missing':
      return text('variantMissing');
    default:
      return text(result.status);
  }
};

/**
 * Rows of the conflict card, one per field: loaded value, my change and the Mainserver's value.
 * Values come from the field kinds unless the module formats them (`display`).
 */
export const conflictRowsFor = <F extends FieldName>({
  conflicts,
  loaded,
  current,
  changes,
  label,
  display = displayValue,
}: {
  conflicts: readonly F[];
  loaded: AppConfigurationFields;
  current: AppConfigurationFields | null | undefined;
  changes: AppConfigurationSave['changes'];
  label: (field: F) => string;
  display?: (field: F, value: Projected | undefined) => string;
}): ConflictRow[] =>
  conflicts.map((field) => {
    const edited = changes[field];
    let mine = display(field, loaded[field]);
    if (edited && 'remove' in edited) mine = text('common.notSetInline');
    else if (edited) mine = display(field, { state: 'value', value: edited.set } as Projected);
    return {
      field,
      label: label(field),
      loaded: display(field, loaded[field]),
      mine,
      mainserver: display(field, current?.[field]),
    };
  });

/** Status line of the save bar (weather, decision 15). */
export const saveStatus = (state: {
  busy: boolean;
  review: boolean;
  conflicts: number;
  editable: boolean;
  dirty: boolean;
  invalid: boolean;
}) => {
  if (state.busy) return text('common.saving');
  if (state.review && state.invalid) return text('common.unsavedInvalid');
  if (state.review) return text(state.conflicts ? 'common.conflictPending' : 'common.reviewPending');
  if (!state.editable) return text('common.noChanges');
  if (!state.dirty) return text('common.allSaved');
  return text(state.invalid ? 'common.unsavedInvalid' : 'common.unsaved');
};
