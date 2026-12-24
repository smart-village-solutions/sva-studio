import type { CategoryListItem } from '@sva/plugin-categories';
import { SearchableSelect, StudioField } from '@sva/studio-ui-react';
import React from 'react';
import { useOrganizationContext } from '../../hooks/use-organization-context';
import { t } from '../../i18n';
import { useAuth } from '../../providers/auth-provider';

export function ContentCategoryFilter({
  value,
  onChange,
}: Readonly<{
  value?: string;
  onChange: (value?: string) => void;
}>) {
  const { id: userId, instanceId } = useAuth().user ?? {};
  const organization = useOrganizationContext().context?.activeOrganizationId;
  const [categories, setCategories] = React.useState<readonly CategoryListItem[]>([]);
  const [status, setStatus] = React.useState<'loading' | 'ready' | 'forbidden' | 'error'>(
    'loading'
  );

  React.useEffect(() => {
    if (!userId) return;
    let active = true;
    setStatus('loading');
    setCategories([]);
    void import('@sva/plugin-categories')
      .then(({ listCategories }) => listCategories())
      .then(
        (items) => {
          if (!active) return;
          setCategories(items);
          setStatus('ready');
        },
        (error: unknown) => {
          if (!active) return;
          const denied = error instanceof Error && 'code' in error && error.code === 'forbidden';
          setStatus(denied ? 'forbidden' : 'error');
        }
      );
    return () => {
      active = false;
    };
  }, [userId, instanceId, organization]);

  const labels = categories.map(({ id, name, parent }) => ({
    value: id,
    label: parent ? `${parent.name} / ${name}` : name,
    keywords: [id],
  }));
  const labelCounts = new Map<string, number>();
  for (const { label } of labels) labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  const options = labels.map((option) => ({
    ...option,
    label:
      (labelCounts.get(option.label) ?? 0) > 1
        ? t('content.batch.categoryWithId', { label: option.label, id: option.value })
        : option.label,
  }));
  const fieldId = 'content-category-filter';
  const label = t('content.batch.category');
  const error =
    status === 'forbidden'
      ? t('content.batch.categoryForbidden')
      : status === 'error'
        ? t('content.batch.categoryError')
        : undefined;

  return (
    <StudioField id={fieldId} label={label} error={error}>
      <SearchableSelect
        id={fieldId}
        label={label}
        showLabel={false}
        value={value ?? ''}
        onValueChange={(categoryId) => onChange(categoryId || undefined)}
        options={options}
        selectedOption={
          value
            ? (options.find((option) => option.value === value) ?? {
                value,
                label: value,
              })
            : undefined
        }
        describedBy={error ? `${fieldId}-error` : undefined}
        disabled={!value && status !== 'ready'}
        emptyText={t('content.batch.emptyCategories')}
        placeholder={t(
          status === 'loading' ? 'content.batch.loadingCategories' : 'content.batch.allCategories'
        )}
        searchPlaceholder={label}
        clearLabel={t('content.batch.clearCategory')}
      />
    </StudioField>
  );
}
