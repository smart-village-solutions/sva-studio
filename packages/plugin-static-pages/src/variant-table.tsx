import { Link } from '@tanstack/react-router';
import { formatDateTimeInEditorTimeZone } from '@sva/plugin-sdk';
import {
  Badge,
  Button,
  StudioDataTable,
  StudioTableValueAction,
  type StudioColumnDef,
} from '@sva/studio-ui-react';
import type { ReactNode } from 'react';
import { detailPath } from './editor-controls.js';
import {
  byNewestVersion,
  versionLabel,
  type VersionFilter,
  type Translator,
  type Variant,
} from './static-pages-api.js';

export type ListSearch = {
  q?: string;
  version?: VersionFilter;
  page?: number;
  pageSize?: number;
};

function variantColumns({
  search,
  latest,
  pt,
}: {
  search: ListSearch;
  latest: ReadonlyMap<string, Variant>;
  pt: Translator;
}): StudioColumnDef<Variant>[] {
  return [
    {
      id: 'key',
      header: pt('fields.name'),
      cell: (item) => (
        <StudioTableValueAction asChild emphasis="primary">
          <Link
            to={detailPath}
            params={{ id: item.id }}
            search={search}
            state={(previous) => ({ ...previous, staticPagesReturnFocus: item.id })}
            data-static-pages-row={item.id}
          >
            {item.name}
          </Link>
        </StudioTableValueAction>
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
      id: 'owner',
      header: pt('fields.owner'),
      cell: (item) => item.ownerDisplayName || pt('fields.ownerUnavailable'),
    },
    {
      id: 'updatedAt',
      header: pt('fields.updatedAt'),
      cell: (item) =>
        item.updatedAt ? (formatDateTimeInEditorTimeZone(item.updatedAt) ?? item.updatedAt) : '–',
    },
  ];
}

export function VariantTable({
  items,
  variants,
  search,
  toolbar,
  createAction,
  result,
  loading,
  emptyState,
  pt,
}: {
  items: Variant[];
  variants: Variant[];
  search: ListSearch;
  toolbar: ReactNode;
  createAction: ReactNode;
  result: ReactNode;
  loading: boolean;
  emptyState: ReactNode;
  pt: Translator;
}) {
  const latest = new Map<string, Variant>();
  for (const variant of [...variants].sort(byNewestVersion)) {
    if (!latest.has(variant.name)) latest.set(variant.name, variant);
  }
  return (
    <StudioDataTable
      ariaLabel={pt('navigation.title')}
      columns={variantColumns({ search, latest, pt })}
      data={items}
      getRowId={(item) => item.id}
      sorting={{ mode: 'disabled' }}
      selectionMode="none"
      toolbarCenter={toolbar}
      toolbarEnd={createAction}
      footer={result}
      isLoading={loading}
      keepToolbarWhileLoading
      emptyState={emptyState}
      rowActions={(item) => (
        <Button asChild size="sm" variant="tertiary">
          <Link
            to={detailPath}
            params={{ id: item.id }}
            search={search}
            state={(previous) => ({ ...previous, staticPagesReturnFocus: item.id })}
          >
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
