import { Link } from '@tanstack/react-router';
import type { IamLegalTextListItem } from '@sva/core';
import React from 'react';

import { StudioFilterSurface } from '../../../components/StudioFilterSurface';
import { StudioSummaryCard } from '../../../components/StudioSummaryCard';
import { StudioTableSurface } from '../../../components/StudioTableSurface';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import {
  Button,
  StudioDataTable,
  StudioEmptyState,
  StudioListPageTemplate,
  StudioStatusBadge,
  StudioTableValueAction,
  type StudioColumnDef,
} from '@sva/studio-ui-react';
import { createStudioDataTableLabels } from '../../../components/studio-data-table-labels';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Select } from '../../../components/ui/select';
import { useLegalTexts } from '../../../hooks/use-legal-texts';
import { isIamAccessAllowed, useIamResourceAccess } from '../../../hooks/use-iam-resource-access';
import { t, type TranslationKey } from '../../../i18n';
import {
  formatLegalTextDateTime,
  getLegalTextErrorMessage,
  type LegalTextStatus,
} from './-legal-texts-shared';

type StatusFilter = 'all' | 'draft' | 'valid' | 'archived';

const statusLabelKeyByValue: Record<LegalTextStatus, TranslationKey> = {
  draft: 'admin.legalTexts.status.draft',
  valid: 'admin.legalTexts.status.valid',
  archived: 'admin.legalTexts.status.archived',
};

const collapseWhitespace = (value: string): string => {
  let result = '';
  let previousWasWhitespace = true;

  for (const character of value) {
    if (/\s/.test(character)) {
      if (!previousWasWhitespace) {
        result += ' ';
        previousWasWhitespace = true;
      }
      continue;
    }

    result += character;
    previousWasWhitespace = false;
  }

  return result.trim();
};

const stripHtml = (value: string): string => {
  let result = '';
  let insideTag = false;

  for (const character of value) {
    if (character === '<') {
      insideTag = true;
      result += ' ';
      continue;
    }

    if (character === '>') {
      insideTag = false;
      result += ' ';
      continue;
    }

    if (!insideTag) {
      result += character;
    }
  }

  return collapseWhitespace(result);
};

const summarizeHtml = (value: string): string => {
  const plainText = stripHtml(value);
  if (plainText.length <= 120) {
    return plainText || '—';
  }
  return `${plainText.slice(0, 117)}...`;
};

const summarizeTargets = (input: {
  readonly roleIds?: readonly string[];
  readonly groupIds?: readonly string[];
}): string => {
  const roleCount = input.roleIds?.length ?? 0;
  const groupCount = input.groupIds?.length ?? 0;
  if (roleCount === 0 && groupCount === 0) {
    return t('admin.legalTexts.table.targetsAll');
  }

  return t('admin.legalTexts.table.targetSummary', {
    roles: String(roleCount),
    groups: String(groupCount),
  });
};

const legalTextColumns = (): readonly StudioColumnDef<IamLegalTextListItem>[] => [
  {
    id: 'name',
    header: t('admin.legalTexts.table.headerName'),
    cell: (item) => (
      <StudioTableValueAction asChild emphasis="primary">
        <Link to="/admin/legal-texts/$legalTextVersionId" params={{ legalTextVersionId: item.id }}>
          {item.name}
        </Link>
      </StudioTableValueAction>
    ),
  },
  {
    id: 'version',
    header: t('admin.legalTexts.table.headerVersion'),
    cell: (item) => item.legalTextVersion,
  },
  { id: 'locale', header: t('admin.legalTexts.table.headerLocale'), cell: (item) => item.locale },
  {
    id: 'status',
    header: t('admin.legalTexts.table.headerStatus'),
    cell: (item) => (
      <StudioStatusBadge tone={item.status === 'valid' ? 'success' : 'neutral'}>
        {t(statusLabelKeyByValue[item.status])}
      </StudioStatusBadge>
    ),
  },
  {
    id: 'targets',
    header: t('admin.legalTexts.table.headerTargets'),
    cell: (item) => summarizeTargets(item.targets ?? {}),
  },
  {
    id: 'content',
    header: t('admin.legalTexts.table.headerContent'),
    className: 'max-w-xs',
    cell: (item) => summarizeHtml(item.contentHtml),
  },
  {
    id: 'published',
    header: t('admin.legalTexts.table.headerPublished'),
    cell: (item) => formatLegalTextDateTime(item.publishedAt),
  },
  {
    id: 'created',
    header: t('admin.legalTexts.table.headerCreated'),
    cell: (item) => formatLegalTextDateTime(item.createdAt),
  },
  {
    id: 'updated',
    header: t('admin.legalTexts.table.headerUpdated'),
    cell: (item) => formatLegalTextDateTime(item.updatedAt),
  },
  {
    id: 'acceptances',
    header: t('admin.legalTexts.table.headerAcceptances'),
    cell: (item) =>
      t('admin.legalTexts.table.acceptanceSummary', {
        active: String(item.activeAcceptanceCount),
        total: String(item.acceptanceCount),
      }),
  },
  {
    id: 'lastAccepted',
    header: t('admin.legalTexts.table.headerLastAccepted'),
    cell: (item) => formatLegalTextDateTime(item.lastAcceptedAt),
  },
  {
    id: 'id',
    header: t('admin.legalTexts.table.headerUuid'),
    cell: (item) => <span className="break-all">{item.id}</span>,
  },
];

export const LegalTextsPage = () => {
  const legalTextsApi = useLegalTexts();
  const access = useIamResourceAccess('legalText');
  const canCreateLegalTexts = isIamAccessAllowed(access.create);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all');

  const filteredLegalTexts = React.useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return legalTextsApi.legalTexts.filter((item) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        item.id.toLowerCase().includes(normalizedSearch) ||
        item.name.toLowerCase().includes(normalizedSearch) ||
        item.legalTextVersion.toLowerCase().includes(normalizedSearch) ||
        item.locale.toLowerCase().includes(normalizedSearch) ||
        stripHtml(item.contentHtml).toLowerCase().includes(normalizedSearch);

      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [legalTextsApi.legalTexts, search, statusFilter]);

  const metrics = React.useMemo(() => {
    const total = legalTextsApi.legalTexts.length;
    const valid = legalTextsApi.legalTexts.filter((item) => item.status === 'valid').length;
    const locales = new Set(legalTextsApi.legalTexts.map((item) => item.locale)).size;
    const acceptances = legalTextsApi.legalTexts.reduce(
      (sum, item) => sum + item.activeAcceptanceCount,
      0
    );
    return { total, valid, locales, acceptances };
  }, [legalTextsApi.legalTexts]);

  return (
    <StudioListPageTemplate
      title={t('admin.legalTexts.page.title')}
      description={t('admin.legalTexts.page.subtitle')}
      primaryAction={
        canCreateLegalTexts
          ? {
              label: t('admin.legalTexts.actions.create'),
              render: (
                <Button asChild>
                  <Link to="/admin/legal-texts/new">{t('admin.legalTexts.actions.create')}</Link>
                </Button>
              ),
            }
          : undefined
      }
    >
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <StudioSummaryCard eyebrow={t('admin.legalTexts.metrics.total')} value={metrics.total} />
        <StudioSummaryCard eyebrow={t('admin.legalTexts.metrics.valid')} value={metrics.valid} />
        <StudioSummaryCard
          eyebrow={t('admin.legalTexts.metrics.locales')}
          value={metrics.locales}
        />
        <StudioSummaryCard
          eyebrow={t('admin.legalTexts.metrics.acceptances')}
          value={metrics.acceptances}
        />
      </div>

      <StudioFilterSurface className="grid gap-3 lg:grid-cols-[1fr_14rem]">
        <div className="flex flex-col gap-1 text-xs uppercase tracking-wide text-muted-foreground">
          <Label htmlFor="legal-texts-search">{t('admin.legalTexts.filters.searchLabel')}</Label>
          <Input
            id="legal-texts-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('admin.legalTexts.filters.searchPlaceholder')}
          />
        </div>
        <div className="flex flex-col gap-1 text-xs uppercase tracking-wide text-muted-foreground">
          <Label htmlFor="legal-texts-status">{t('admin.legalTexts.filters.statusLabel')}</Label>
          <Select
            id="legal-texts-status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
          >
            <option value="all">{t('admin.legalTexts.filters.statusAll')}</option>
            <option value="draft">{t('admin.legalTexts.filters.statusDraft')}</option>
            <option value="valid">{t('admin.legalTexts.filters.statusValid')}</option>
            <option value="archived">{t('admin.legalTexts.filters.statusArchived')}</option>
          </Select>
        </div>
      </StudioFilterSurface>

      {legalTextsApi.error ? (
        <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
          <AlertDescription className="flex flex-col gap-3">
            <span>{getLegalTextErrorMessage(legalTextsApi.error)}</span>
            <div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void legalTextsApi.refetch()}
              >
                {t('admin.legalTexts.actions.retry')}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      <StudioTableSurface>
        <StudioDataTable
          ariaLabel={t('admin.legalTexts.table.ariaLabel')}
          caption={t('admin.legalTexts.table.caption')}
          labels={createStudioDataTableLabels()}
          data={filteredLegalTexts}
          columns={legalTextColumns()}
          sorting={{ mode: 'disabled' }}
          getRowId={(item) => item.id}
          isLoading={legalTextsApi.isLoading}
          emptyState={
            legalTextsApi.error ? null : (
              <StudioEmptyState>
                <p className="font-semibold">{t('admin.legalTexts.empty.title')}</p>
                <p>{t('admin.legalTexts.empty.body')}</p>
              </StudioEmptyState>
            )
          }
        />
      </StudioTableSurface>
    </StudioListPageTemplate>
  );
};
