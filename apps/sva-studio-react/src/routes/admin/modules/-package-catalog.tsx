import type { ReactNode } from 'react';
import { Badge, Button, Input, Select, StudioPageTitle } from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import {
  normalizePackageSearch,
  packageCategories,
  type PackageSearch,
} from '@sva/routing/route-search';

import { StudioFilterSurface } from '../../../components/StudioFilterSurface';
import { StudioTableSurface } from '../../../components/StudioTableSurface';
import { Card } from '../../../components/ui/card';
import { t } from '../../../i18n';
import {
  filterPackages,
  getPackageStatus,
  getPackageStatusFilter,
  packagesMessages,
  packageStatuses,
  studioPackages,
  type PackageEntry,
  type PackageStatus,
} from './-package-model';

const copy = packagesMessages;
const statusSearch = {
  planned: { scope: 'planned', activation: undefined },
  available: { scope: undefined, activation: 'inactive' },
  active: { scope: undefined, activation: 'assigned' },
} as const satisfies Record<PackageStatus, Pick<PackageSearch, 'scope' | 'activation'>>;

type CatalogProps = Readonly<{
  search: PackageSearch;
  onSearch: (search: PackageSearch) => void;
  assignedModules?: readonly string[];
  instanceControl?: ReactNode;
}>;

const PackageLink = ({ entry, search }: { entry: PackageEntry; search: PackageSearch }) => (
  <Link
    className="break-words font-semibold text-primary underline-offset-4 hover:underline"
    to="/modules/$packageId"
    params={{ packageId: entry.id }}
    search={search}
  >
    {entry.name}
  </Link>
);

const PackageStatusBadge = ({ status }: { status: PackageStatus }) => (
  <Badge variant={status === 'planned' ? 'outline' : 'secondary'}>{t(`${copy}.${status}`)}</Badge>
);

const PackageTable = ({
  entries,
  search,
  assignedModules,
}: Pick<CatalogProps, 'search' | 'assignedModules'> & { entries: readonly PackageEntry[] }) => {
  const showVersion = entries.some((entry) => entry.version);
  const columns = ['package', 'category', 'status', ...(showVersion ? ['version'] : [])];

  return (
    <StudioTableSurface tone="background">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t(`${copy}.title`)}</caption>
        <thead className="bg-muted/30">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-2 text-left font-medium">
                {t(`${copy}.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-t border-border align-top">
              <th scope="row" className="px-3 py-2 text-left">
                <PackageLink entry={entry} search={search} />
              </th>
              <td className="px-3 py-2">{t(`${copy}.categories.${entry.category}`)}</td>
              <td className="px-3 py-2">
                <PackageStatusBadge status={getPackageStatus(entry, assignedModules)} />
              </td>
              {showVersion ? <td className="px-3 py-2">{entry.version}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </StudioTableSurface>
  );
};

export const PackageCatalog = ({
  search,
  onSearch,
  assignedModules,
  instanceControl,
}: CatalogProps) => {
  const entries = filterPackages(studioPackages(), search, assignedModules);
  const selectedStatus = getPackageStatusFilter(search);
  const update = (patch: Partial<PackageSearch>) =>
    onSearch(normalizePackageSearch({ ...search, ...patch }));
  return (
    <section className="space-y-5" aria-labelledby="packages-heading">
      <header className="space-y-2">
        <StudioPageTitle id="packages-heading" withAccessory>
          {t(`${copy}.title`)}
        </StudioPageTitle>
        <p className="max-w-3xl text-sm text-muted-foreground">{t(`${copy}.subtitle`)}</p>
      </header>
      <StudioFilterSurface className="space-y-4">
        {instanceControl}
        <div className="flex flex-wrap justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t(`${copy}.status`)}>
            {packageStatuses.map((status) => (
              <Button
                key={status}
                type="button"
                variant={selectedStatus === status ? 'primary' : 'secondary'}
                aria-pressed={selectedStatus === status}
                onClick={() =>
                  update(
                    selectedStatus === status
                      ? { scope: undefined, activation: undefined }
                      : statusSearch[status]
                  )
                }
              >
                {t(`${copy}.${status}`)}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t(`${copy}.view`)}>
            <Button
              type="button"
              variant={search.view ? 'secondary' : 'primary'}
              aria-pressed={!search.view}
              onClick={() => update({ view: undefined })}
            >
              {t(`${copy}.cards`)}
            </Button>
            <Button
              type="button"
              variant={search.view ? 'primary' : 'secondary'}
              aria-pressed={Boolean(search.view)}
              onClick={() => update({ view: 'table' })}
            >
              {t(`${copy}.table`)}
            </Button>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">
            {t(`${copy}.search`)}
            <Input
              type="search"
              value={search.q ?? ''}
              maxLength={120}
              onChange={(event) => update({ q: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            {t(`${copy}.category`)}
            <Select
              value={search.category ?? ''}
              onChange={(event) =>
                update({
                  category: packageCategories.find((category) => category === event.target.value),
                })
              }
            >
              <option value="">{t(`${copy}.allCategories`)}</option>
              {packageCategories.map((category) => (
                <option key={category} value={category}>
                  {t(`${copy}.categories.${category}`)}
                </option>
              ))}
            </Select>
          </label>
        </div>
      </StudioFilterSurface>
      <p className="text-sm text-muted-foreground" role="status">
        {t(`${copy}.count`, { count: entries.length })}
      </p>
      {entries.length === 0 ? (
        <p>{t(`${copy}.empty`)}</p>
      ) : search.view ? (
        <PackageTable entries={entries} search={search} assignedModules={assignedModules} />
      ) : (
        packageCategories.map((category) => {
          const group = entries.filter((entry) => entry.category === category);
          if (!group.length) return null;
          return (
            <section key={category} aria-labelledby={`packages-${category}`} className="space-y-3">
              <h2 id={`packages-${category}`} className="text-lg font-semibold">
                {t(`${copy}.categories.${category}`)}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.map((entry) => (
                  <li key={entry.id}>
                    <Card className="flex h-full flex-col gap-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="min-w-0">
                          <PackageLink entry={entry} search={search} />
                        </h3>
                        <PackageStatusBadge status={getPackageStatus(entry, assignedModules)} />
                      </div>
                      <p className="text-sm text-muted-foreground">{entry.description}</p>
                      <dl className="mt-auto space-y-1 border-t border-border pt-3 text-sm text-muted-foreground">
                        <div className="flex flex-wrap gap-x-2">
                          <dt>{t(`${copy}.provider`)}</dt>
                          <dd className="font-medium text-foreground">{entry.provider}</dd>
                        </div>
                        {entry.version ? (
                          <div className="flex flex-wrap gap-x-2">
                            <dt>{t(`${copy}.version`)}</dt>
                            <dd className="font-medium text-foreground">{entry.version}</dd>
                          </div>
                        ) : null}
                      </dl>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </section>
  );
};
