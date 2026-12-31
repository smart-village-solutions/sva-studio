import {
  isCalendarDate,
  usePluginTranslation,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';
import {
  DateInput,
  Input,
  Select,
  StudioField,
  MainserverPrincipalControl,
  resolveMainserverPrincipalOptions,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useNavigate } from '@tanstack/react-router';

type CategoryLookup = Readonly<{
  options: readonly { id: string; name: string }[];
  unavailable: boolean;
}>;

export function ListFilters({
  filters,
  categories,
  filter,
}: Readonly<{
  filters: Record<string, string>;
  categories: CategoryLookup;
  filter: (key: string, value: string) => void;
}>) {
  const pt = usePluginTranslation('construction-sites');
  return (
    <>
      <StudioField id="cs-search" label={pt('fields.search')}>
        <Input
          id="cs-search"
          type="search"
          value={filters.search}
          onChange={(event) => filter('search', event.currentTarget.value)}
        />
      </StudioField>
      <StudioField
        id="cs-category"
        label={pt('fields.categories')}
        errorId="cs-category-error"
        error={
          categories.unavailable ? (
            <span role="status">{pt('fields.categoryLoadError')}</span>
          ) : undefined
        }
      >
        <Select
          id="cs-category"
          aria-describedby={categories.unavailable ? 'cs-category-error' : undefined}
          value={filters.category}
          onChange={(event) => filter('category', event.currentTarget.value)}
        >
          <option value="">{pt('fields.allCategories')}</option>
          {filters.category &&
          !categories.options.some((item) => item.name === filters.category) ? (
            <option value={filters.category}>{filters.category}</option>
          ) : null}
          {categories.options.map((category) => (
            <option key={category.id} value={category.name}>
              {category.name}
            </option>
          ))}
        </Select>
      </StudioField>
      {(['dateStart', 'dateEnd'] as const).map((key) => (
        <StudioField key={key} id={`cs-filter-${key}`} label={pt(`fields.${key}`)}>
          <DateInput
            label={pt(`fields.${key}`)}
            id={`cs-filter-${key}`}
            value={filters[key]}
            onValueChange={(value) => {
              if (!value || isCalendarDate(value)) filter(key, value);
            }}
          />
        </StudioField>
      ))}
    </>
  );
}
export function listFilters(
  search: Record<string, unknown>,
  navigate: ReturnType<typeof useNavigate>,
  pageSize: number
) {
  const filters = Object.fromEntries(
    ['search', 'category', 'dateStart', 'dateEnd'].map((key) => [
      key,
      typeof search[key === 'search' ? 'q' : key] === 'string'
        ? (search[key === 'search' ? 'q' : key] as string)
        : '',
    ])
  );
  const filter = (key: string, value: string) =>
    void navigate({
      to: '/admin/content',
      search: (current: Record<string, unknown>) => ({
        ...current,
        type: 'construction-sites.construction-site',
        q: key === 'search' ? value || undefined : current.q,
        ...(key === 'search' ? {} : { [key]: value || undefined }),
        page: 1,
        pageSize,
      }),
      replace: true,
    });
  return { filters, filter };
}

export function listPrincipal(
  principalControl: MainserverPrincipalControlModel | undefined,
  principal: MainserverActingPrincipalType,
  setPrincipal: (principal: MainserverActingPrincipalType) => void,
  pt: ReturnType<typeof usePluginTranslation>
) {
  return (
    <MainserverPrincipalControl
      id="cs-list-principal"
      label={pt('principal.categoryLookupAs')}
      value={principal}
      onChange={setPrincipal}
      options={resolveMainserverPrincipalOptions(principalControl, {
        value: principal,
        label: pt(`principal.${principal}`),
      })}
      contextOptions={principalControl?.contextOptions}
      onContextChange={principalControl?.onContextChange}
      readinessByPrincipal={principalControl?.readinessByPrincipal}
      readinessMessage={principalControl?.readinessMessage}
    />
  );
}
