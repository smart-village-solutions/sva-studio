import { usePluginTranslation } from '@sva/plugin-sdk/plugin-translations';
import { formatDateTimeInEditorTimeZone } from '@sva/plugin-sdk/temporal';

import { Button } from './button.js';
import { useStudioTableQuery } from './studio-table-query.js';

import { StudioEmptyState, StudioLoadingState } from './studio-state-blocks.js';

export type StudioContentHistoryEntry = Readonly<{
  id: string;
  action: string;
  actor: string;
  changedFields: readonly string[];
  createdAt: string;
  summary?: string;
}>;

export type StudioContentHistoryLabels = Readonly<{
  loading: string;
  error: string;
  empty: string;
  createHint: string;
  tableLabel: string;
  time: string;
  action: string;
  actor: string;
  summary: string;
  sourceNotice?: string;
  emptySummary: string;
}>;

type FormatHistoryAction = (action: string) => string;
type TranslateHistory = (key: string) => string;

export type StudioContentHistoryProps = Readonly<{
  contentId?: string;
  contentType: string;
  loadHistory: (
    contentId: string,
    signal: AbortSignal
  ) => Promise<readonly StudioContentHistoryEntry[]>;
  formatDate?: (value: string) => string;
  formatField?: (field: string) => string;
  formatError?: (error: unknown) => string;
}> &
  (
    | Readonly<{
        translate: TranslateHistory;
        labels?: Partial<StudioContentHistoryLabels>;
        formatAction?: FormatHistoryAction;
      }>
    | Readonly<{
        translate?: undefined;
        labels: StudioContentHistoryLabels;
        formatAction: FormatHistoryAction;
      }>
  );

type HistoryTableProps = Readonly<{
  entries: readonly StudioContentHistoryEntry[];
  labels: StudioContentHistoryLabels;
  formatAction: FormatHistoryAction;
  formatDate: (value: string) => string;
  formatField: (field: string) => string;
}>;

const resolveHistoryLabels = (
  translate: TranslateHistory,
  labels: Partial<StudioContentHistoryLabels> = {}
): StudioContentHistoryLabels => ({
  loading: labels.loading ?? translate('history.loading'),
  error: labels.error ?? translate('history.error'),
  empty: labels.empty ?? translate('history.empty'),
  createHint: labels.createHint ?? translate('history.createHint'),
  tableLabel: labels.tableLabel ?? translate('history.tableLabel'),
  time: labels.time ?? translate('history.columns.time'),
  action: labels.action ?? translate('history.columns.action'),
  actor: labels.actor ?? translate('history.columns.actor'),
  summary: labels.summary ?? translate('history.columns.summary'),
  sourceNotice: labels.sourceNotice ?? translate('history.sourceNotice'),
  emptySummary: labels.emptySummary ?? translate('history.emptySummary'),
});

const historyActionKey = (action: string) => {
  if (action === 'created') return 'history.actions.created';
  if (action === 'status_changed') return 'history.actions.statusChanged';
  return 'history.actions.updated';
};

const formatHistoryDate = (value: string) => formatDateTimeInEditorTimeZone(value) ?? value;

const HistoryTable = ({
  entries,
  labels,
  formatAction,
  formatDate,
  formatField,
}: HistoryTableProps) => (
  <div
    role="region"
    aria-label={labels.tableLabel}
    tabIndex={0}
    onKeyDown={(event) => {
      if (
        event.target !== event.currentTarget ||
        event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
      ) {
        return;
      }

      const scroller = event.currentTarget;
      const previousPosition = scroller.scrollLeft;
      scroller.scrollLeft += event.key === 'ArrowLeft' ? -40 : 40;
      if (scroller.scrollLeft !== previousPosition) event.preventDefault();
    }}
    className="overflow-x-auto rounded-xl border border-border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  >
    <table className="min-w-full border-collapse text-sm" aria-label={labels.tableLabel}>
      <thead className="bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
        <tr>
          <th scope="col" className="px-3 py-2">
            {labels.time}
          </th>
          <th scope="col" className="px-3 py-2">
            {labels.action}
          </th>
          <th scope="col" className="px-3 py-2">
            {labels.actor}
          </th>
          <th scope="col" className="px-3 py-2">
            {labels.summary}
          </th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const fields = entry.changedFields.map(formatField).join(', ');
          return (
            <tr key={entry.id} className="border-t border-border align-top">
              <td className="px-3 py-3 text-muted-foreground">{formatDate(entry.createdAt)}</td>
              <td className="px-3 py-3">{formatAction(entry.action)}</td>
              <td className="px-3 py-3 text-muted-foreground">{entry.actor}</td>
              <td className="px-3 py-3 text-muted-foreground">
                {entry.summary || fields || labels.emptySummary}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export function StudioContentHistory(props: StudioContentHistoryProps) {
  const {
    contentId,
    contentType,
    loadHistory,
    translate,
    formatDate = formatHistoryDate,
    formatField = (field) => field,
  } = props;
  const labels = translate ? resolveHistoryLabels(translate, props.labels) : props.labels;
  const formatAction = translate
    ? (props.formatAction ?? ((action) => translate(historyActionKey(action))))
    : props.formatAction;
  const formatError = props.formatError ?? (() => labels.error);
  const t = usePluginTranslation('shared');
  const history = useStudioTableQuery(
    ['content-history', contentType, contentId],
    async (signal) => {
      if (!contentId) return [];
      const entries = await loadHistory(contentId, signal);
      return [...entries].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },
    Boolean(contentId)
  );
  const { data: entries, state, error } = history;

  if (!contentId) return <StudioEmptyState>{labels.createHint}</StudioEmptyState>;

  return (
    <div className="space-y-3">
      {labels.sourceNotice ? (
        <p role="note" className="text-sm text-muted-foreground">
          {labels.sourceNotice}
        </p>
      ) : null}
      {state === 'loading' ? <StudioLoadingState>{labels.loading}</StudioLoadingState> : null}
      {error ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">
            {formatError(error)}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void history.refetch()}
          >
            {t('errorFallback.retry')}
          </Button>
        </div>
      ) : null}
      {entries?.length === 0 ? <StudioEmptyState>{labels.empty}</StudioEmptyState> : null}
      {entries && entries.length > 0 ? (
        <HistoryTable
          entries={entries}
          labels={labels}
          formatAction={formatAction}
          formatDate={formatDate}
          formatField={formatField}
        />
      ) : null}
    </div>
  );
}
