import { Input } from '../../components/ui/input';
import { ContentCategoryFilter } from './-content-category-filter';
import {
  normalizeLanguageFilter,
  normalizeStatusFilter,
  normalizeTypeFilter,
  type ContentListRouteState,
} from './-content-list-route-state';
import type { RegisteredStudioContentType } from '@sva/plugin-sdk';

import { Button } from '@sva/studio-ui-react';
import { Label } from '../../components/ui/label';
import { Select } from '../../components/ui/select';
import { t } from '../../i18n';
import { resolveStudioContentTypeLabel } from '../../lib/studio-content-types';

const QUICK_FILTER_CONTENT_TYPES = ['news.article', 'events.event-record'] as const;
const QUICK_FILTER_CONTENT_TYPE_SET = new Set<string>(QUICK_FILTER_CONTENT_TYPES);

const getQuickFilterOrder = (contentType: string): number =>
  QUICK_FILTER_CONTENT_TYPES.indexOf(contentType as (typeof QUICK_FILTER_CONTENT_TYPES)[number]);

export const ContentTypeFilters = ({
  contentTypes,
  selectedType,
  onTypeChange,
}: Readonly<{
  contentTypes: readonly RegisteredStudioContentType[];
  selectedType: string;
  onTypeChange: (contentType: string) => void;
}>) => {
  const quickFilterContentTypes = [
    ...contentTypes.filter((definition) =>
      QUICK_FILTER_CONTENT_TYPE_SET.has(definition.contentType)
    ),
  ].sort(
    (left, right) => getQuickFilterOrder(left.contentType) - getQuickFilterOrder(right.contentType)
  );
  const dropdownContentTypes = contentTypes.filter(
    (definition) => !QUICK_FILTER_CONTENT_TYPE_SET.has(definition.contentType)
  );
  const selectedDropdownType = dropdownContentTypes.some(
    (definition) => definition.contentType === selectedType
  )
    ? selectedType
    : '';

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-foreground">
          {t('content.filters.quickTypeLabel')}
        </span>
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={t('content.filters.quickTypeLabel')}
        >
          <Button
            type="button"
            size="sm"
            variant={selectedType === 'all' ? 'primary' : 'secondary'}
            aria-pressed={selectedType === 'all'}
            onClick={() => onTypeChange('all')}
          >
            {t('content.filters.quickAll')}
          </Button>
          {quickFilterContentTypes.map((definition) => {
            const isSelected = selectedType === definition.contentType;
            return (
              <Button
                key={definition.contentType}
                type="button"
                size="sm"
                variant={isSelected ? 'primary' : 'secondary'}
                aria-pressed={isSelected}
                onClick={() => onTypeChange(definition.contentType)}
              >
                {resolveStudioContentTypeLabel(definition)}
              </Button>
            );
          })}
        </div>
      </div>
      {dropdownContentTypes.length > 0 ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="content-type-filter">{t('content.filters.otherTypeLabel')}</Label>
          <Select
            id="content-type-filter"
            value={selectedDropdownType}
            onChange={(event) => onTypeChange(event.target.value)}
          >
            <option value="" disabled>
              {t('content.filters.otherTypePlaceholder')}
            </option>
            {dropdownContentTypes.map((definition) => (
              <option key={definition.contentType} value={definition.contentType}>
                {resolveStudioContentTypeLabel(definition)}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
    </>
  );
};

const ActiveContentFilters = ({
  routeState,
  navigateSearch,
}: Readonly<{
  routeState: ContentListRouteState;
  navigateSearch: (next: Partial<ContentListRouteState>) => void;
}>) => (
  <>
    {' '}
    {(['q', 'jobFilters', 'constructionSiteFilters', 'staticPageVersion'] as const).map((key) => {
      const active = routeState[key];
      const value =
        typeof active === 'string'
          ? active
          : Object.values(active ?? {})
              .filter(Boolean)
              .join(', ');
      return (
        value && (
          <Button
            key={key}
            type="button"
            variant="secondary"
            onClick={() => navigateSearch({ [key]: undefined, page: 1 })}
          >
            {t('content.map.clear', { label: t(`content.map.${key}`), value })}
          </Button>
        )
      );
    })}
  </>
);

export const ContentListFilters = ({
  routeState,
  readableContentTypes,
  navigateSearch,
}: Readonly<{
  routeState: ContentListRouteState;
  readableContentTypes: readonly RegisteredStudioContentType[];
  navigateSearch: (next: Partial<ContentListRouteState>) => void;
}>) => (
  <>
    <ActiveContentFilters routeState={routeState} navigateSearch={navigateSearch} />
    <ContentCategoryFilter
      value={routeState.categoryId}
      onChange={(categoryId) => navigateSearch({ categoryId, page: 1 })}
    />
    <ContentTypeFilters
      contentTypes={readableContentTypes}
      selectedType={routeState.type}
      onTypeChange={(type) =>
        navigateSearch({
          type: normalizeTypeFilter(type),
          q: undefined,
          jobFilters: undefined,
          constructionSiteFilters: undefined,
          staticPageVersion: undefined,
          page: 1,
        })
      }
    />
    {routeState.type === 'vouchers.voucher' && routeState.poiId ? (
      <Button
        type="button"
        variant="secondary"
        onClick={() => navigateSearch({ poiId: undefined, page: 1 })}
      >
        {t('content.filters.clearVoucherLocation')}
      </Button>
    ) : null}
    {routeState.type === 'faq.faq' ? (
      <div className="flex flex-col gap-1">
        <Label htmlFor="content-faq-language-filter">
          {t('content.filters.languageCodeLabel')}
        </Label>
        <Input
          id="content-faq-language-filter"
          className="w-28 max-w-full"
          value={routeState.languageCode ?? ''}
          onChange={(event) =>
            navigateSearch({
              languageCode: normalizeLanguageFilter(event.currentTarget.value),
              page: 1,
            })
          }
        />
      </div>
    ) : null}
    <div className="flex flex-col gap-1">
      <Label htmlFor="content-status-filter">{t('content.filters.statusLabel')}</Label>
      <Select
        id="content-status-filter"
        value={routeState.status}
        onChange={(event) =>
          navigateSearch({ status: normalizeStatusFilter(event.target.value), page: 1 })
        }
      >
        <option value="all">{t('content.filters.statusAll')}</option>
        <option value="draft">{t('content.status.draft')}</option>
        <option value="in_review">{t('content.status.inReview')}</option>
        <option value="approved">{t('content.status.approved')}</option>
        <option value="published">{t('content.status.published')}</option>
        <option value="archived">{t('content.status.archived')}</option>
      </Select>
    </div>
  </>
);
