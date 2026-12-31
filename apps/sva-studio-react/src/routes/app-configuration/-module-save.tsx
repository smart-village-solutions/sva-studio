import React from 'react';
import { Card, CardTitle, Select, StudioField, StudioNotice } from '@sva/studio-ui-react';
import { appConfigurationGroupOf } from '@sva/sva-mainserver/app-configuration';
import type {
  AppConfigurationConflict,
  AppConfigurationFields,
  AppConfigurationSave,
  AppConfigurationSyncResult,
  AppConfigurationValueField,
} from '@sva/sva-mainserver';
import { text } from './-module-page';
import { displayValue } from './-module-fields';

type FieldName = AppConfigurationValueField;
type Choice = 'studio' | 'mainserver' | undefined;

/**
 * One decision of a conflict: what was loaded, what I changed, what the Mainserver has. A field
 * group has one row for all its fields (module contract, decision 10).
 */
export type ConflictRow = {
  fields: readonly AppConfigurationConflict[];
  label: string;
  loaded: string;
  mine: string;
  mainserver: string;
  help?: string;
  /** A changed list only offers the Mainserver state (contract, decision 8). */
  mainserverOnly?: boolean;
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
  choose: (fields: readonly AppConfigurationConflict[], value: Choice) => void;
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
            <p key={row.fields.join()} className="text-muted-foreground">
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
              key={row.fields.join()}
              id={`conflict-${row.fields.join('-')}`}
              label={text('common.conflict.question', { field: row.label })}
              description={
                row.help ??
                text('common.conflict.choiceHelp', { mine: row.mine, mainserver: row.mainserver })
              }
              // Question on one line from the tablet width on, like frame 04; select and help 240 px.
              className="w-full sm:w-auto sm:[&>label]:whitespace-nowrap [&>p]:max-w-[240px]"
            >
              <Select
                id={`conflict-${row.fields.join('-')}`}
                className="w-full sm:w-[240px]"
                value={choices?.[row.fields[0] ?? ''] ?? ''}
                onChange={(event) => {
                  const value = event.target.value;
                  choose(
                    row.fields,
                    value === 'studio' || value === 'mainserver' ? value : undefined
                  );
                }}
              >
                <option value="">{text('common.conflict.choose')}</option>
                {!row.mainserverOnly && (
                  <option value="studio">{text('common.conflict.keepMine')}</option>
                )}
                <option value="mainserver">
                  {text(
                    row.mainserverOnly
                      ? 'common.conflict.takeMainserver'
                      : 'common.conflict.keepMainserver'
                  )}
                </option>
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
      <p
        ref={statusRef}
        tabIndex={-1}
        role="status"
        className="text-base text-muted-foreground outline-none"
      >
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

type Projected = AppConfigurationFields[keyof AppConfigurationFields];

/**
 * Rows of the conflict card: one per field, one per field group with the changed fields of the
 * group. Values come from the field kinds unless the module formats them (`display`).
 */
export const conflictRowsFor = <F extends FieldName>({
  conflicts,
  loaded,
  current,
  changes,
  label,
  display = (field, value) => displayValue(field, value),
  groups = {},
  kept,
}: {
  conflicts: readonly F[];
  loaded: AppConfigurationFields;
  current: AppConfigurationFields | null | undefined;
  changes: AppConfigurationSave['changes'];
  label: (field: F) => string;
  display?: (field: F, value: Projected | undefined) => string;
  /** Label of each field group the module shows as one decision. */
  groups?: Partial<Record<string, string>>;
  /** Fields „Meine Änderung“ leaves as they are in the Mainserver (general, decision 35). */
  kept?: readonly F[];
}): ConflictRow[] => {
  const mine = (field: F) => {
    if (kept?.includes(field)) return display(field, current?.[field]);
    const edited = changes[field];
    if (!edited) return display(field, loaded[field]);
    if ('remove' in edited) return text('common.noValueInline');
    return display(field, { state: 'value', value: edited.set } as Projected);
  };
  const rows = new Map<string, { label: string; fields: F[]; group: boolean }>();
  for (const field of conflicts) {
    const group = appConfigurationGroupOf(field);
    const groupLabel = group === undefined ? undefined : groups[group];
    const key = groupLabel === undefined ? field : `group:${group}`;
    const row = rows.get(key) ?? {
      label: groupLabel ?? label(field),
      fields: [],
      group: groupLabel !== undefined,
    };
    row.fields.push(field);
    rows.set(key, row);
  }
  // A group row names each field, so the decision for the whole group is clear (review finding).
  const valuesOf = (row: { fields: F[]; group: boolean }, of: (field: F) => string) =>
    row.group
      ? row.fields
          .map((field) => text('common.conflictPart', { field: label(field), value: of(field) }))
          .join('; ')
      : row.fields.map(of).join(', ');
  return [...rows.values()].map((row) => ({
    fields: row.fields,
    label: row.label,
    loaded: valuesOf(row, (field) => display(field, loaded[field])),
    mine: valuesOf(row, mine),
    mainserver: valuesOf(row, (field) => display(field, current?.[field])),
  }));
};

/** Status line of the save bar (weather, decision 15). */
export const saveStatus = (state: {
  busy: boolean;
  review: boolean;
  conflicts: number;
  editable: boolean;
  dirty: boolean;
  invalid: boolean;
  /** Page-specific text for an invalid draft (general, Figma frame 05). */
  invalidText?: string;
}) => {
  const invalidText = state.invalidText ?? text('common.unsavedInvalid');
  if (state.busy) return text('common.saving');
  if (state.review && state.invalid) return invalidText;
  if (state.review)
    return text(state.conflicts ? 'common.conflictPending' : 'common.reviewPending');
  if (!state.editable) return text('common.noChanges');
  if (!state.dirty) return text('common.allSaved');
  return state.invalid ? invalidText : text('common.unsaved');
};
