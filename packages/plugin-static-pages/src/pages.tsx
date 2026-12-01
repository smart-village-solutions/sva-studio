import { Link } from '@tanstack/react-router';
import {
  formatDateTimeInEditorTimeZone,
  usePluginTranslation,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  resolveStandardContentAccessCapabilities,
} from '@sva/plugin-sdk';
import {
  Badge,
  Button,
  Select,
  Input,
  StudioDataTable,
  StudioEmptyState,
  StudioErrorState,
  StudioField,
  StudioLoadingState,
  StudioOverviewPageTemplate,
  useStudioTableQuery,
} from '@sva/studio-ui-react';
import { useState, useSyncExternalStore } from 'react';

import {
  byNewestVersion,
  list,
  versionLabel,
  type Variant,
  type Translator,
  type VersionFilter,
} from './static-pages-api.js';

function VariantTable({
  items,
  variants,
  t,
}: {
  items: Variant[];
  variants: Variant[];
  t: Translator;
}) {
  const latest = new Map<string, Variant>();
  for (const variant of [...variants].sort(byNewestVersion)) {
    if (!latest.has(variant.name)) latest.set(variant.name, variant);
  }
  return (
    <StudioDataTable
      ariaLabel={t('navigation.title')}
      columns={[
        {
          id: 'key',
          header: t('fields.name'),
          cell: (item) => (
            <Link
              className="font-medium underline underline-offset-2"
              to="/admin/static-pages/$id"
              params={{ id: item.id }}
            >
              {item.name}
            </Link>
          ),
        },
        {
          id: 'version',
          header: t('fields.version'),
          cell: (item) => (
            <div className="flex flex-wrap items-center gap-2">
              {versionLabel(item.version, t)}
              {latest.get(item.name)?.id === item.id ? (
                <Badge variant="secondary">{t('variants.latest')}</Badge>
              ) : null}
            </div>
          ),
        },
        {
          id: 'updatedAt',
          header: t('fields.updatedAt'),
          cell: (item) =>
            item.updatedAt
              ? (formatDateTimeInEditorTimeZone(item.updatedAt) ?? item.updatedAt)
              : '–',
        },
      ]}
      data={items}
      getRowId={(item) => item.id}
      sorting={{ mode: 'disabled' }}
      selectionMode="none"
      emptyState={<StudioEmptyState>{t('empty')}</StudioEmptyState>}
      rowActions={(item) => (
        <Button asChild size="sm" variant="secondary">
          <Link to="/admin/static-pages/$id" params={{ id: item.id }}>
            {t('actions.open')}
          </Link>
        </Button>
      )}
      labels={{
        actionsColumn: t('fields.actions'),
        selectionColumn: t('fields.name'),
        loading: t('loading'),
        selectAllRows: (label) => label,
        selectRow: ({ label }) => label,
      }}
    />
  );
}

export const StaticPagesList = () => {
  const t = usePluginTranslation('static-pages');
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const canCreate = resolveStandardContentAccessCapabilities('static-pages', access, {}).canCreate;
  const [search, setSearch] = useState('');
  const [versionFilter, setVersionFilter] = useState<VersionFilter>('all');
  const query = useStudioTableQuery(['static-pages'], list);
  const items = (query.data ?? []).filter(
    (item) =>
      item.name.toLowerCase().includes(search.trim().toLowerCase()) &&
      (versionFilter === 'all' || (item.version === null) === (versionFilter === 'standard'))
  );

  return (
    <StudioOverviewPageTemplate
      title={t('navigation.title')}
      primaryAction={
        canCreate ? (
          <Button asChild>
            <Link to="/admin/static-pages/new">{t('actions.create')}</Link>
          </Button>
        ) : undefined
      }
      toolbar={
        <div className="flex flex-wrap gap-3">
          <StudioField id="static-pages-search" label={t('fields.search')}>
            <Input
              id="static-pages-search"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </StudioField>
          <StudioField id="static-pages-filter" label={t('fields.filter')}>
            <Select
              id="static-pages-filter"
              value={versionFilter}
              onChange={(event) => setVersionFilter(event.currentTarget.value as VersionFilter)}
            >
              <option value="all">{t('variants.all')}</option>
              <option value="standard">{t('variants.standard')}</option>
              <option value="versioned">{t('variants.versioned')}</option>
            </Select>
          </StudioField>
        </div>
      }
    >
      {query.state === 'loading' ? <StudioLoadingState>{t('loading')}</StudioLoadingState> : null}
      {query.error ? (
        <StudioErrorState onRetry={() => void query.refetch()}>{t('error')}</StudioErrorState>
      ) : null}
      {query.state === 'ready' ? (
        <VariantTable items={items} variants={query.data ?? []} t={t} />
      ) : null}
    </StudioOverviewPageTemplate>
  );
};
