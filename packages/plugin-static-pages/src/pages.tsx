import { ReconciliationNotice } from './editor-controls.js';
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
  pt,
}: {
  items: Variant[];
  variants: Variant[];
  pt: Translator;
}) {
  const latest = new Map<string, Variant>();
  for (const variant of [...variants].sort(byNewestVersion)) {
    if (!latest.has(variant.name)) latest.set(variant.name, variant);
  }
  return (
    <StudioDataTable
      ariaLabel={pt('navigation.title')}
      columns={[
        {
          id: 'key',
          header: pt('fields.name'),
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
          header: pt('fields.version'),
          cell: (item) => (
            <div className="flex flex-wrap items-center gap-2">
              {versionLabel(item.version, pt)}
              {latest.get(item.name)?.id === item.id ? (
                <Badge variant="secondary">{pt('variants.latest')}</Badge>
              ) : null}
            </div>
          ),
        },
        {
          id: 'updatedAt',
          header: pt('fields.updatedAt'),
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
      emptyState={<StudioEmptyState>{pt('empty')}</StudioEmptyState>}
      rowActions={(item) => (
        <Button asChild size="sm" variant="secondary">
          <Link to="/admin/static-pages/$id" params={{ id: item.id }}>
            {pt('actions.open')}
          </Link>
        </Button>
      )}
      labels={{
        actionsColumn: pt('fields.actions'),
        selectionColumn: pt('fields.name'),
        loading: pt('loading'),
        selectAllRows: (label) => label,
        selectRow: ({ label }) => label,
      }}
    />
  );
}

export const StaticPagesList = () => {
  const pt = usePluginTranslation('static-pages');
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const { canRead, canCreate } = resolveStandardContentAccessCapabilities('static-pages', access, {});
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
      title={pt('navigation.title')}
      primaryAction={
        canRead && canCreate ? (
          <Button asChild>
            <Link to="/admin/static-pages/new">{pt('actions.create')}</Link>
          </Button>
        ) : undefined
      }
      toolbar={
        <div className="flex flex-wrap gap-3">
          <StudioField id="static-pages-search" label={pt('fields.search')}>
            <Input
              id="static-pages-search"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </StudioField>
          <StudioField id="static-pages-filter" label={pt('fields.filter')}>
            <Select
              id="static-pages-filter"
              value={versionFilter}
              onChange={(event) => setVersionFilter(event.currentTarget.value as VersionFilter)}
            >
              <option value="all">{pt('variants.all')}</option>
              <option value="standard">{pt('variants.standard')}</option>
              <option value="versioned">{pt('variants.versioned')}</option>
            </Select>
          </StudioField>
        </div>
      }
    >
      <ReconciliationNotice pt={pt} />
      {query.state === 'loading' ? <StudioLoadingState>{pt('loading')}</StudioLoadingState> : null}
      {query.error ? (
        <StudioErrorState onRetry={() => void query.refetch()}>{pt('error')}</StudioErrorState>
      ) : null}
      {query.state === 'ready' ? (
        <VariantTable items={items} variants={query.data ?? []} pt={pt} />
      ) : null}
    </StudioOverviewPageTemplate>
  );
};
