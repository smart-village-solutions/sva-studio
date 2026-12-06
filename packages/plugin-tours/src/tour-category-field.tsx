import { requestMainserverJson, type usePluginTranslation } from '@sva/plugin-sdk';
import { SearchableMultiSelect, SearchableSelect, StudioField } from '@sva/studio-ui-react';
import { useEffect, useState } from 'react';

import { hasEditableCategorySnapshot, type TourCategory } from './tour-edit-metadata.js';

type Translate = ReturnType<typeof usePluginTranslation>;
type CategoryOption = { id: string; name: string };

export function TourCategoryField({
  pt,
  existing,
  disabled,
  onChange,
}: {
  pt: Translate;
  existing?: readonly TourCategory[];
  disabled: boolean;
  onChange: () => void;
}) {
  const [categories, setCategories] = useState<readonly CategoryOption[]>();
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    void requestMainserverJson<{ data: readonly CategoryOption[] }>({
      url: '/api/v1/mainserver/categories?dataType=tour',
      init: { signal: abort.signal },
    }).then(
      ({ data }) => {
        if (!abort.signal.aborted) setCategories(data);
      },
      () => {
        if (!abort.signal.aborted) setFailed(true);
      }
    );
    return () => abort.abort();
  }, []);
  if (existing)
    return (
      <TourCategoryChoices
        pt={pt}
        existing={existing}
        categories={categories}
        failed={failed}
        disabled={disabled}
        onChange={onChange}
      />
    );
  const selectedCategory = categories?.find(({ id }) => id === category);
  return (
    <>
      <input type="hidden" name="category" value={category} />
      <SearchableSelect
        id="tour-category"
        label={pt('categories')}
        value={category}
        placeholder={pt('unknown')}
        searchPlaceholder={pt('searchCategories')}
        emptyText={pt('noCategoryResults')}
        clearLabel={selectedCategory ? pt('clearCategory') : undefined}
        describedBy={selectedCategory ? 'tour-category-selection' : undefined}
        options={categories?.map(({ id, name }) => ({ value: id, label: name })) ?? []}
        disabled={disabled || !categories}
        onValueChange={(value) => {
          setCategory(value);
          onChange();
        }}
      />
      {selectedCategory ? (
        <span id="tour-category-selection" className="sr-only">
          {selectedCategory.name}
        </span>
      ) : null}
      {failed ? <p role="status">{pt('categoriesUnavailable')}</p> : null}
    </>
  );
}

function TourCategoryChoices({
  pt,
  existing,
  categories,
  failed,
  disabled,
  onChange,
}: {
  pt: Translate;
  existing: readonly TourCategory[];
  categories?: readonly CategoryOption[];
  failed: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const [selectedIds, setSelectedIds] = useState(() =>
    existing.filter(({ editable }) => editable).map(({ id }) => id)
  );
  const existingById = new Map(existing.map((category) => [category.id, category]));
  const editableOptions = hasEditableCategorySnapshot(existing)
    ? categories?.filter(({ id }) => existingById.get(id)?.editable !== false)
    : undefined;
  const editableIds = new Set(editableOptions?.map(({ id }) => id));
  const remaining = existing.filter(({ id }) => !editableIds.has(id));
  const editableSelection = selectedIds.filter((id) => editableIds.has(id));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{pt('categories')}</legend>
      {editableOptions ? (
        <>
          <input type="hidden" name="editableCategories" value="1" />
          {editableSelection.map((id) => (
            <input key={id} type="hidden" name="category" value={id} />
          ))}
          <StudioField id="tour-category" label={pt('editableCategories')}>
            <SearchableMultiSelect
              id="tour-category"
              value={editableSelection}
              options={editableOptions.map(({ id, name }) => ({ value: id, label: name }))}
              placeholder={pt('chooseCategories')}
              searchLabel={pt('searchCategories')}
              emptyText={pt('noCategoryResults')}
              unavailableText={pt('categoriesUnavailable')}
              removeLabel={(name) => pt('removeCategory', { name })}
              disabled={disabled}
              onValueChange={(ids) => {
                setSelectedIds(ids);
                onChange();
              }}
            />
          </StudioField>
        </>
      ) : null}
      {remaining.length ? (
        <div className="text-sm">
          <p>{pt('readOnlyCategories')}</p>
          <ul className="list-disc pl-5">
            {remaining.map(({ id, name, editable }) => (
              <li key={id}>
                {name ?? id}
                {editableOptions && editable ? (
                  <input type="hidden" name="category" value={id} />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {failed ? <p role="status">{pt('categoriesUnavailable')}</p> : null}
    </fieldset>
  );
}
