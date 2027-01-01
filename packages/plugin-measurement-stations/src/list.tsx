import React from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  formatDateTimeInEditorTimeZone,
  normalizeListSearch,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
  type HostContentListViewData,
} from '@sva/plugin-sdk';
import {
  Button,
  Input,
  Select,
  StudioDataTable,
  StudioEmptyState,
  StudioErrorState,
  StudioField,
  StudioLoadingState,
  StudioOverviewPageTemplate,
  StudioPagination,
  StudioTableValueAction,
  type StudioColumnDef,
} from '@sva/studio-ui-react';
import { z } from 'zod';
import { contentType } from './descriptor.js';

const payload = z.object({
  network: z.string(),
  measurementHealth: z
    .object({ latest: z.number().nullable(), oldest: z.number().nullable(), hours: z.number() })
    .optional(),
});
type Item = HostContentListViewData['items'][number];
export function stationRow(item: Pick<Item, 'id' | 'title' | 'payload'>, now: number) {
  const fields = payload.safeParse(item.payload).data;
  const health = fields?.measurementHealth;
  const state = !health
    ? 'unassigned'
    : !health.oldest
      ? 'noData'
      : health.oldest < now - health.hours * 3600000
        ? 'stale'
        : 'current';
  return {
    id: item.id,
    title: item.title,
    network: fields?.network,
    latest: health?.latest,
    state,
  };
}
export function StationList({
  contentList,
  children,
}: {
  contentList?: HostContentListViewData;
  children?: React.ReactNode;
}) {
  const t = usePluginTranslation('measurement-stations');
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();
  const { page, pageSize } = normalizeListSearch(search);
  const session = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const update = (patch: Record<string, unknown>) =>
    void navigate({
      to: '/admin/content',
      search: (prior: Record<string, unknown>) => ({
        ...prior,
        type: contentType,
        page: 1,
        pageSize,
        ...patch,
      }),
      replace: true,
    });
  const columns: readonly StudioColumnDef<ReturnType<typeof stationRow>>[] = [
    {
      id: 'title',
      header: t('name'),
      cell: (item) => (
        <StudioTableValueAction asChild emphasis="primary">
          <Link
            to="/admin/measurement-stations/$id"
            params={{ id: item.id }}
            data-content-list-row={item.id}
            state={(previous) => ({ ...previous, contentListReturn: { search, rowId: item.id } })}
          >
            {item.title}
          </Link>
        </StudioTableValueAction>
      ),
    },
    { id: 'network', header: t('network'), cell: (item) => item.network ?? t('unavailable') },
    {
      id: 'latest',
      header: t('latest'),
      cell: (item) =>
        item.latest
          ? formatDateTimeInEditorTimeZone(new Date(item.latest).toISOString())
          : t('noData'),
    },
    { id: 'attention', header: t('attention'), cell: (item) => t(item.state) },
  ];
  const now = Date.now();
  return (
    <StudioOverviewPageTemplate title={t('title')} description={t('overview')}>
      <div className="flex items-end gap-3">
        <StudioField id="stations-query" label={t('search')}>
          <Input
            id="stations-query"
            type="search"
            value={typeof search.q === 'string' ? search.q : ''}
            onChange={(event) => update({ q: event.target.value || undefined })}
          />
        </StudioField>
        {session.permissionActions.includes('measurement-stations.create') && (
          <Button asChild>
            <Link
              to="/admin/measurement-stations/new"
              state={(previous) => ({ ...previous, contentListReturn: { search } })}
            >
              {t('actions.create')}
            </Link>
          </Button>
        )}
      </div>
      {children}
      {contentList?.error && (
        <StudioErrorState onRetry={contentList.retry}>{contentList.error}</StudioErrorState>
      )}
      {!contentList || (contentList.isLoading && !contentList.items.length) ? (
        <StudioLoadingState>{t('loading')}</StudioLoadingState>
      ) : (
        <>
          <StudioDataTable
            sorting={{ mode: 'disabled' }}
            ariaLabel={t('title')}
            data={contentList.items.map((item) => stationRow(item, now))}
            getRowId={(item) => item.id}
            selectionMode="none"
            columns={columns}
            emptyState={<StudioEmptyState>{t('empty')}</StudioEmptyState>}
            labels={{
              selectionColumn: t('name'),
              actionsColumn: t('name'),
              loading: t('loading'),
              selectAllRows: (label) => label,
              selectRow: ({ label }) => label,
            }}
          />
          <StudioField id="stations-size" label={t('pageSize')}>
            <Select
              id="stations-size"
              value={String(pageSize)}
              onChange={(event) => update({ pageSize: Number(event.target.value) })}
            >
              {[25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          </StudioField>
          <StudioPagination
            page={page}
            hasNextPage={page * pageSize < contentList.pagination.total}
            ariaLabel={t('title')}
            pageLabel={t('page', { page })}
            previousLabel={t('previous')}
            nextLabel={t('next')}
            onPageChange={(next) => update({ page: next })}
          />
        </>
      )}
    </StudioOverviewPageTemplate>
  );
}
