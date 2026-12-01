import { requestMainserverJson, type usePluginTranslation } from '@sva/plugin-sdk';
import { StudioField } from '@sva/studio-ui-react';
import { useEffect, useState } from 'react';

import { hasEditableCategorySnapshot, type TourCategory } from './tour-edit-metadata.js';

type Translate = ReturnType<typeof usePluginTranslation>;
type CategoryOption = { id: string; name: string };

export function TourCategoryField({
  pt,
  existing,
}: {
  pt: Translate;
  existing?: readonly TourCategory[];
}) {
  const [categories, setCategories] = useState<readonly CategoryOption[]>();
  const [failed, setFailed] = useState(false);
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
      <TourCategoryChoices pt={pt} existing={existing} categories={categories} failed={failed} />
    );
  return (
    <StudioField id="tour-category" label={pt('categories')}>
      <select
        id="tour-category"
        name="category"
        className="min-h-9 w-full rounded-md border bg-background px-3 text-sm"
      >
        <option value="">{pt('unknown')}</option>
        {categories?.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </StudioField>
  );
}

function TourCategoryChoices({
  pt,
  existing,
  categories,
  failed,
}: {
  pt: Translate;
  existing: readonly TourCategory[];
  categories?: readonly CategoryOption[];
  failed: boolean;
}) {
  const existingById = new Map(existing.map((category) => [category.id, category]));
  const editableOptions = hasEditableCategorySnapshot(existing)
    ? categories?.filter(({ id }) => existingById.get(id)?.editable !== false)
    : undefined;
  const editableIds = new Set(editableOptions?.map(({ id }) => id));
  const remaining = existing.filter(({ id }) => !editableIds.has(id));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{pt('categories')}</legend>
      {editableOptions ? <input type="hidden" name="editableCategories" value="1" /> : null}
      {editableOptions?.map(({ id, name }) => (
        <label key={id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="category" value={id} defaultChecked={existingById.has(id)} />
          {name}
        </label>
      ))}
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
