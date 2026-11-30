import { usePluginTranslation } from '@sva/plugin-sdk';
import { Badge, type StudioColumnDef, type StudioDataTableLabels } from '@sva/studio-ui-react';
import { useMemo } from 'react';
import type { WasteSchedulingTableEntry } from './waste-management.scheduling.shared.js';
import { WasteSchedulingMissingValue } from './waste-management.scheduling-list.parts.js';
import {
  formatSchedulingDisplayDate,
  joinSchedulingMetaItems,
  WasteSchedulingTableMeta,
} from './waste-management.scheduling-table-meta.js';

export const useSchedulingTableLabels = () => {
  const pt = usePluginTranslation('wasteManagement');

  return {
    selectionColumn: pt('scheduling.table.selection'),
    actionsColumn: pt('scheduling.table.actions'),
    loading: pt('masterData.messages.loading'),
    selectAllRows: (label: string) => `${label}: alle Zeilen auswählen`,
    selectRow: ({ rowId }: { label: string; rowId: string }) => `${rowId}: Zeile auswählen`,
  } satisfies StudioDataTableLabels;
};

const scopeLabel = (row: WasteSchedulingTableEntry, pt: ReturnType<typeof usePluginTranslation>) =>
  pt(
    row.kind === 'holiday'
      ? 'scheduling.table.scopeHoliday'
      : row.kind === 'global'
        ? 'scheduling.table.scopeGlobal'
        : 'scheduling.table.scopeTour'
  );

const renderScopeCell = (
  row: WasteSchedulingTableEntry,
  pt: ReturnType<typeof usePluginTranslation>
) => (
  <Badge
    variant="outline"
    className="rounded-full border-border/70 bg-transparent px-2 py-0.5 text-[11px] font-medium"
  >
    {scopeLabel(row, pt)}
  </Badge>
);

const resolveContextMeta = (
  row: WasteSchedulingTableEntry,
  pt: ReturnType<typeof usePluginTranslation>
) =>
  row.kind === 'holiday'
    ? joinSchedulingMetaItems([
        `${pt('scheduling.table.stateCode')}: ${row.rule.stateCode}`,
        `${pt('scheduling.table.year')}: ${String(row.rule.year)}`,
        pt(`scheduling.holidayRules.sourceStatus.${row.rule.sourceStatus}`),
      ])
    : joinSchedulingMetaItems([
        `${pt('scheduling.table.hasYear')}: ${row.shift.hasYear ? pt('common.yes') : pt('common.no')}`,
        row.kind === 'tour' && row.shift.followUpMode
          ? `${pt('scheduling.table.followUpMode')}: ${pt(`scheduling.followUpModes.${row.shift.followUpMode}`)}`
          : '',
      ]);

const holidayDescription = (
  row: Extract<WasteSchedulingTableEntry, { kind: 'holiday' }>,
  pt: ReturnType<typeof usePluginTranslation>
) =>
  joinSchedulingMetaItems([
    row.rule.scope
      ? `${pt('scheduling.holidayRules.scopeLabel')}: ${pt(`scheduling.holidayRules.scopeOptions.${row.rule.scope === 'holiday-only' ? 'holidayOnly' : 'fullWeek'}`)}`
      : '',
    row.rule.strategy
      ? `${pt('scheduling.holidayRules.strategyLabel')}: ${pt(`scheduling.holidayRules.strategyOptions.${row.rule.strategy === 'advance' ? 'advance' : 'postpone'}`)}`
      : '',
    pt(`scheduling.holidayRules.conflictStatus.${row.rule.conflictStatus}`),
  ]);

const renderDescriptionCell = (
  row: WasteSchedulingTableEntry,
  pt: ReturnType<typeof usePluginTranslation>
) => {
  if (row.kind === 'holiday') {
    const summary = holidayDescription(row, pt);

    return summary ? (
      <WasteSchedulingTableMeta>{summary}</WasteSchedulingTableMeta>
    ) : (
      <WasteSchedulingMissingValue />
    );
  }

  const reasonLabel = row.shift.reasonType
    ? pt(`scheduling.reasonTypes.${row.shift.reasonType}`)
    : '';
  const meta = joinSchedulingMetaItems([
    reasonLabel ? `${pt('scheduling.table.reason')}: ${reasonLabel}` : '',
    row.shift.reasonKey ? `${pt('scheduling.table.reasonKey')}: ${row.shift.reasonKey}` : '',
  ]);

  return (
    <div className="space-y-1">
      {row.shift.description ? (
        <p className="text-sm">{row.shift.description}</p>
      ) : (
        <WasteSchedulingMissingValue />
      )}
      {meta ? <WasteSchedulingTableMeta>{meta}</WasteSchedulingTableMeta> : null}
    </div>
  );
};

const makeDescriptionColumn = (
  pt: ReturnType<typeof usePluginTranslation>
): StudioColumnDef<WasteSchedulingTableEntry> => ({
  id: 'description',
  header: pt('scheduling.table.descriptionColumn'),
  sortable: true,
  sortLabel: pt('scheduling.table.descriptionColumn'),
  sortValue: (row) =>
    row.kind === 'holiday'
      ? holidayDescription(row, pt)
      : row.shift.description ||
        (row.shift.reasonType
          ? pt(`scheduling.reasonTypes.${row.shift.reasonType}`)
          : row.shift.reasonKey),
  className: 'min-w-[280px]',
  headerClassName: 'min-w-[280px]',
  cell: (row) => renderDescriptionCell(row, pt),
});

export const useSchedulingColumns = () => {
  const pt = usePluginTranslation('wasteManagement');

  return useMemo(
    () =>
      [
        {
          id: 'originalDate',
          header: pt('scheduling.table.originalDate'),
          sortable: true,
          sortLabel: pt('scheduling.table.originalDate'),
          sortValue: (row) => row.originalDate,
          className: 'whitespace-nowrap',
          headerClassName: 'whitespace-nowrap',
          cell: (row) => (
            <span className="font-medium tabular-nums">
              {formatSchedulingDisplayDate(row.originalDate)}
            </span>
          ),
        },
        {
          id: 'actualDate',
          header: pt('scheduling.table.actualDate'),
          sortable: true,
          sortLabel: pt('scheduling.table.actualDate'),
          sortValue: (row) => row.actualDate ?? undefined,
          className: 'whitespace-nowrap',
          headerClassName: 'whitespace-nowrap',
          cell: (row) =>
            row.actualDate ? (
              <span className="font-medium tabular-nums">
                {formatSchedulingDisplayDate(row.actualDate)}
              </span>
            ) : row.kind === 'tour' ? (
              <span className="font-medium">{pt('scheduling.tour.fields.cancelled')}</span>
            ) : (
              <WasteSchedulingMissingValue />
            ),
        },
        {
          id: 'scope',
          header: pt('scheduling.table.scope'),
          sortable: true,
          sortLabel: pt('scheduling.table.scope'),
          sortValue: (row) => scopeLabel(row, pt),
          className: 'w-[150px]',
          headerClassName: 'w-[150px]',
          cell: (row) => renderScopeCell(row, pt),
        },
        {
          id: 'context',
          header: pt('scheduling.table.context'),
          sortable: true,
          sortLabel: pt('scheduling.table.context'),
          sortValue: (row) => row.contextLabel,
          className: 'min-w-[220px]',
          headerClassName: 'min-w-[220px]',
          cell: (row) => {
            const meta = resolveContextMeta(row, pt);

            return (
              <div className="space-y-1">
                <p className="text-sm font-medium">{row.contextLabel}</p>
                {meta ? <WasteSchedulingTableMeta>{meta}</WasteSchedulingTableMeta> : null}
              </div>
            );
          },
        },
        makeDescriptionColumn(pt),
      ] satisfies readonly StudioColumnDef<WasteSchedulingTableEntry>[],
    [pt]
  );
};
