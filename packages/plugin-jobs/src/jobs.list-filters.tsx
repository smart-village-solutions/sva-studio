import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { iamJobListTemporalStates, usePluginTranslation, type MainserverActingPrincipalType } from '@sva/plugin-sdk';
import {
  Input,
  Select,
  StudioField,
  MainserverPrincipalControl,
  resolveMainserverPrincipalOptions,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';

type ListFilterProps = Readonly<{
  principalControl?: MainserverPrincipalControlModel;
  principal: MainserverActingPrincipalType;
  onPrincipalChange: (principal: MainserverActingPrincipalType) => void;
  filters: Record<string, string>;
  categories: CategoryLookup;
  filter: (key: string, value: string) => void;
  createAction?: ReactNode;
}>;
type CategoryLookup = Readonly<{
  options: readonly { id: string; name: string }[];
  unavailable: boolean;
}>;

function principalOptions(
  model: MainserverPrincipalControlModel | undefined,
  principal: MainserverActingPrincipalType,
  pt: ReturnType<typeof usePluginTranslation>
) {
  return resolveMainserverPrincipalOptions(model, {
    value: principal,
    label: pt(`principal.${principal}`),
  });
}

function EmploymentTypeFilter({
  value,
  categories,
  filter,
}: Readonly<{ value: string; categories: CategoryLookup; filter: ListFilterProps['filter'] }>) {
  const pt = usePluginTranslation('jobs');
  return (
    <StudioField
      id="job-employment-filter"
      label={pt('fields.employmentType')}
      errorId="job-employment-filter-error"
      error={
        categories.unavailable ? (
          <span role="status">{pt('fields.employmentTypeLoadError')}</span>
        ) : undefined
      }
    >
      <Select
        id="job-employment-filter"
        aria-describedby={categories.unavailable ? 'job-employment-filter-error' : undefined}
        value={value}
        onChange={(event) => filter('employmentType', event.currentTarget.value)}
      >
        <option value="">{pt('fields.allEmploymentTypes')}</option>
        {value && !categories.options.some((item) => item.name === value) ? (
          <option value={value}>{value}</option>
        ) : null}
        {categories.options.map((item) => (
          <option key={item.id} value={item.name}>
            {item.name}
          </option>
        ))}
      </Select>
    </StudioField>
  );
}

export function ListFilters({
  filters,
  categories,
  filter,
  principalControl,
  principal,
  onPrincipalChange,
  createAction,
}: ListFilterProps) {
  const pt = usePluginTranslation('jobs');
  return (
    <>
      {principalControl ? (
        <MainserverPrincipalControl
          id="job-list-principal"
          label={pt('principal.createAs')}
          value={principal}
          onChange={onPrincipalChange}
          options={principalOptions(principalControl, principal, pt)}
          contextOptions={principalControl.contextOptions}
          onContextChange={principalControl.onContextChange}
          readinessByPrincipal={principalControl.readinessByPrincipal}
          readinessMessage={principalControl.readinessMessage}
        />
      ) : null}
      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 lg:flex-row lg:items-end">
        <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StudioField id="job-search" label={pt('fields.search')}>
            <Input
              id="job-search"
              type="search"
              maxLength={500}
              value={filters.search}
              onChange={(event) => filter('search', event.currentTarget.value)}
            />
          </StudioField>
          <EmploymentTypeFilter
            value={filters.employmentType}
            categories={categories}
            filter={filter}
          />
          <StudioField id="job-visible-filter" label={pt('fields.visible')}>
            <Select
              id="job-visible-filter"
              value={filters.visible}
              onChange={(event) => filter('visible', event.currentTarget.value)}
            >
              <option value="">{pt('fields.allVisibility')}</option>
              <option value="true">{pt('fields.visibleYes')}</option>
              <option value="false">{pt('fields.visibleNo')}</option>
            </Select>
          </StudioField>
          <StudioField id="job-temporal-filter" label={pt('fields.state')}>
            <Select
              id="job-temporal-filter"
              value={filters.temporal}
              onChange={(event) => filter('temporal', event.currentTarget.value)}
            >
              <option value="">{pt('fields.allTemporal')}</option>
              {iamJobListTemporalStates.map((state) => (
                <option key={state} value={state}>
                  {pt(`temporal.${state}`)}
                </option>
              ))}
            </Select>
          </StudioField>
        </div>
        {createAction ? <div className="self-end">{createAction}</div> : null}
      </div>
    </>
  );
}
export function listFilters(
  search: Record<string, unknown>,
  navigate: ReturnType<typeof useNavigate>,
  pageSize: number
) {
  const filters = {
    search: typeof search.q === 'string' ? search.q : '',
    employmentType: typeof search.employmentType === 'string' ? search.employmentType : '',
    visible: typeof search.visible === 'string' ? search.visible : '',
    temporal: typeof search.temporal === 'string' ? search.temporal : '',
  };
  const filter = (key: string, value: string) =>
    void navigate({
      to: '/admin/content',
      search: (current: Record<string, unknown>) => ({
        ...current,
        type: 'jobs.job',
        [key === 'search' ? 'q' : key]: value || undefined,
        page: 1,
        pageSize,
      }),
      replace: true,
    });
  const setPrincipal = (principal: MainserverActingPrincipalType) =>
    void navigate({
      to: '/admin/content',
      search: (current: Record<string, unknown>) => ({
        ...current,
        type: 'jobs.job',
        principal,
        page: 1,
      }),
      replace: true,
    });
  return { filters, filter, setPrincipal };
}
