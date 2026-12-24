import {
  Button,
  Input,
  Select,
  StudioDataTable,
  StudioEmptyState,
  StudioErrorState,
  StudioPagination,
  StudioStatusBadge,
  StudioTableQueryProvider,
  StudioTableValueAction,
  type StudioColumnDef,
  type StudioDataTableSorting,
} from '@sva/studio-ui-react';
import { useState } from 'react';

import { t } from '../../i18n';
import { StudioFilterSurface } from '../StudioFilterSurface';
import { StudioTableSurface } from '../StudioTableSurface';
import {
  createStudioDataTableLabels,
  createStudioDataTableSortingLabels,
} from '../studio-data-table-labels';
import type { PatternState } from './catalog';

export type DemoRecord = Readonly<{
  id: string;
  title: string;
  body?: string;
  area: number;
  published: boolean;
}>;
type Sorting = Extract<StudioDataTableSorting, { mode: 'external' }>['state'];

export type DemoListContext = Readonly<{
  query: string;
  area: string;
  sorting: Sorting;
  page: number;
}>;

export const initialDemoListContext: DemoListContext = {
  query: '',
  area: '',
  sorting: [{ id: 'title', desc: false }],
  page: 1,
};

export const demoRecords = (): DemoRecord[] =>
  Array.from({ length: 8 }, (_, position) => ({
    id: String(position + 1),
    title: t(`uiPatterns.fixture.record${position + 1}`),
    area: (position % 3) + 1,
    published: position % 3 === 1,
  }));

const pageSize = 3;

const filterRecords = (records: readonly DemoRecord[], list: DemoListContext) => {
  const name = list.query.trim().toLocaleLowerCase();
  const matches = records.filter(
    (row) =>
      (!list.area || String(row.area) === list.area) && row.title.toLocaleLowerCase().includes(name)
  );
  const sortedBy = list.sorting?.[0];
  return sortedBy?.id === 'title'
    ? matches.sort((a, b) => a.title.localeCompare(b.title) * (sortedBy.desc ? -1 : 1))
    : matches;
};

export function ExampleTable({
  records,
  list,
  onListChange,
  state,
  onOpen,
  onRecover,
  detailHref,
}: Readonly<{
  records: readonly DemoRecord[];
  list: DemoListContext;
  onListChange: (list: DemoListContext) => void;
  state: PatternState;
  onOpen: (row: DemoRecord) => void;
  onRecover: () => void;
  detailHref?: string;
}>) {
  const [selected, setSelected] = useState<Record<string, true>>(
    state === 'selected' ? { '1': true } : {}
  );
  const [bulkResult, setBulkResult] = useState<number>();
  const changeList = (next: DemoListContext) => {
    setSelected({});
    setBulkResult(undefined);
    onListChange(next);
  };
  const matches = state === 'empty' || state === 'error' ? [] : filterRecords(records, list);
  const maxPage = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(maxPage, list.page);
  const visible = matches.slice((page - 1) * pageSize, page * pageSize);
  const label = t('uiPatterns.fixture.tableCaption');
  const columns: StudioColumnDef<DemoRecord>[] = [
    {
      id: 'title',
      sortable: true,
      header: t('uiPatterns.fixture.title'),
      sortLabel: t('uiPatterns.fixture.title'),
      sortValue: (row) => row.title,
      cell: (row) =>
        detailHref ? (
          <StudioTableValueAction asChild emphasis="primary">
            <a
              href={detailHref}
              data-pattern-record={row.id}
              onClick={(event) => {
                event.preventDefault();
                onOpen(row);
              }}
            >
              {row.title}
            </a>
          </StudioTableValueAction>
        ) : (
          <StudioTableValueAction type="button" emphasis="primary" onClick={() => onOpen(row)}>
            {row.title}
          </StudioTableValueAction>
        ),
    },
    {
      id: 'area',
      header: t('uiPatterns.fixture.area'),
      cell: (row) => t(`uiPatterns.fixture.option${row.area}`),
    },
    {
      id: 'status',
      header: t('uiPatterns.fixture.status'),
      cell: (row) => (
        <StudioStatusBadge tone={row.published ? 'success' : 'neutral'}>
          {t(row.published ? 'uiPatterns.fixture.published' : 'uiPatterns.fixture.draft')}
        </StudioStatusBadge>
      ),
    },
  ];

  return (
    <StudioTableQueryProvider scope={null}>
      <div className="space-y-3">
        <StudioFilterSurface className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="pattern-record-query" className="text-sm">
              {t('uiPatterns.fixture.search')}
            </label>
            <Input
              id="pattern-record-query"
              type="search"
              value={list.query}
              onChange={(event) => changeList({ ...list, query: event.target.value, page: 1 })}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pattern-record-area" className="text-sm">
              {t('uiPatterns.fixture.area')}
            </label>
            <Select
              id="pattern-record-area"
              value={list.area}
              onChange={(event) => changeList({ ...list, area: event.target.value, page: 1 })}
            >
              <option value="">{t('uiPatterns.fixture.all')}</option>
              {[1, 2, 3].map((area) => (
                <option key={area} value={area}>
                  {t(`uiPatterns.fixture.option${area}`)}
                </option>
              ))}
            </Select>
          </div>
        </StudioFilterSurface>
        <StudioTableSurface className="rounded-md border">
          <StudioDataTable
            ariaLabel={label}
            caption={label}
            labels={createStudioDataTableLabels()}
            data={visible}
            columns={columns}
            getRowId={(record) => record.id}
            sorting={{
              mode: 'external',
              labels: createStudioDataTableSortingLabels(),
              state: list.sorting,
              onChange: (sorting) => changeList({ ...list, sorting, page: 1 }),
            }}
            isLoading={state === 'loading'}
            selectionMode="multiple"
            selection={{ state: selected, onChange: setSelected }}
            bulkActions={[
              {
                id: 'apply',
                label: t('uiPatterns.fixture.selection'),
                onClick: ({ selectedRows, clearSelection }) => {
                  setBulkResult(selectedRows.length);
                  clearSelection();
                },
              },
            ]}
            emptyState={
              state === 'error' ? (
                <StudioErrorState>
                  <span>{t('uiPatterns.fixture.error')}</span>
                  <Button variant="secondary" onClick={onRecover}>
                    {t('uiPatterns.fixture.retry')}
                  </Button>
                </StudioErrorState>
              ) : (
                <StudioEmptyState>{t('uiPatterns.fixture.noRows')}</StudioEmptyState>
              )
            }
            footer={
              <StudioPagination
                ariaLabel={t('uiPatterns.fixture.pagination')}
                page={page}
                hasNextPage={page < maxPage}
                pageLabel={t('uiPatterns.fixture.page', { page, count: maxPage })}
                previousLabel={t('uiPatterns.fixture.previous')}
                nextLabel={t('uiPatterns.fixture.next')}
                onPageChange={(nextPage) => changeList({ ...list, page: nextPage })}
              />
            }
          />
        </StudioTableSurface>
        {bulkResult !== undefined ? (
          <p role="status">{t('uiPatterns.fixture.selectedCount', { count: bulkResult })}</p>
        ) : null}
      </div>
    </StudioTableQueryProvider>
  );
}
