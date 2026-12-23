import {
  Badge,
  StudioDetailTabs,
  StudioPageTitle,
  type StudioDetailTab,
} from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import type { PackageSearch, PackageTab } from '@sva/routing/route-search';

import NotFound from '../../../components/NotFound';
import { Card } from '../../../components/ui/card';
import { t } from '../../../i18n';
import { studioPlugins } from '../../../lib/plugins';
import { useEffectiveAccess, useEffectiveAuth } from '../../../providers/effective-access-provider';
import {
  activationLabel,
  packagesMessages,
  studioPackages,
  type PackageEntry,
} from './-package-model';
import { PackageVersions } from './-package-versions';
import { SearchReferencesSettings } from './-search-references-settings';

const copy = packagesMessages;
const publisherUrl = 'https://smart-village.app/smart-village-solutions/';
const searchGuide =
  'https://github.com/smart-village-solutions/sva-studio/blob/main/docs/development/runbook-sva-mainserver.md#suchplugin-einrichten';

const PackageOverview = ({ entry, activation }: { entry: PackageEntry; activation?: string }) => (
  <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <Card className="min-w-0 space-y-4 p-4">
      <section className="space-y-2" aria-labelledby="package-purpose">
        <h3 id="package-purpose" className="font-semibold">
          {t(`${copy}.purpose`)}
        </h3>
        <p className="max-w-prose break-words text-sm leading-relaxed">{entry.detail}</p>
      </section>
      {entry.features?.length ? (
        <section className="space-y-2" aria-labelledby="package-features">
          <h3 id="package-features" className="font-semibold">
            {t(`${copy}.features`)}
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {entry.features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {entry.id === 'search' ? (
        <>
          <section className="space-y-2" aria-labelledby="package-example">
            <h3 id="package-example" className="font-semibold">
              {t(`${copy}.example`)}
            </h3>
            <p className="text-sm">{t(`${copy}.searchExample`)}</p>
          </section>
          <section className="space-y-2" aria-labelledby="package-entrypoints">
            <h3 id="package-entrypoints" className="font-semibold">
              {t(`${copy}.where`)}
            </h3>
            <p className="text-sm">{t(`${copy}.searchWhere`)}</p>
            <p className="text-sm">{t(`${copy}.searchPrerequisites`)}</p>
          </section>
        </>
      ) : null}
    </Card>
    <Card className="min-w-0 space-y-3 p-4">
      <h3 className="font-semibold">{t(`${copy}.availability`)}</h3>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="font-medium">{t(`${copy}.status`)}</dt>
          <dd>{entry.planned ? t(`${copy}.planned`) : t(`${copy}.available`)}</dd>
        </div>
        {entry.development ? (
          <div>
            <dt className="font-medium">{t(`${copy}.productStatus`)}</dt>
            <dd>{t(`${copy}.development`)}</dd>
          </div>
        ) : null}
        {activation ? (
          <div>
            <dt className="font-medium">{t(`${copy}.activation`)}</dt>
            <dd>{activation}</dd>
          </div>
        ) : null}
        {entry.version ? (
          <div>
            <dt className="font-medium">{t(`${copy}.version`)}</dt>
            <dd>{entry.version}</dd>
          </div>
        ) : null}
        {entry.license ? (
          <div>
            <dt className="font-medium">{t(`${copy}.license`)}</dt>
            <dd>{entry.license}</dd>
          </div>
        ) : null}
        {entry.projectUrl ? (
          <div>
            <dt className="font-medium">{t(`${copy}.project`)}</dt>
            <dd>
              <a className="text-primary underline" href={entry.projectUrl} rel="noreferrer">
                {t(`${copy}.openProject`)}
              </a>
            </dd>
          </div>
        ) : null}
        {entry.id === 'search' ? (
          <>
            <div className="space-y-1">
              <dt className="font-medium">{t(`${copy}.publisher`)}</dt>
              <dd>
                <a className="break-words text-primary underline" href={publisherUrl}>
                  Smart Village Solutions SVS GmbH
                </a>
              </dd>
              <dd>
                <a
                  className="break-words text-primary underline"
                  href="mailto:info@smart-village.app"
                >
                  info@smart-village.app
                </a>
              </dd>
              <dd>
                <a className="text-primary underline" href="tel:+4933841639690">
                  +49 33841 639690
                </a>
              </dd>
            </div>
            <div>
              <dt className="font-medium">{t(`${copy}.documentation`)}</dt>
              <dd>
                <a className="text-primary underline" href={searchGuide}>
                  {t(`${copy}.searchGuide`)}
                </a>
              </dd>
            </div>
          </>
        ) : null}
      </dl>
    </Card>
  </div>
);

export const PackageDetail = ({
  packageId,
  search,
  tab,
  onTab,
}: {
  packageId: string;
  search: PackageSearch;
  tab: PackageTab;
  onTab: (tab: PackageTab) => void;
}) => {
  const { user } = useEffectiveAuth();
  const access = useEffectiveAccess();
  const entry = studioPackages().find((item) => item.id === packageId);
  if (!entry) return <NotFound />;

  const plugin = studioPlugins.find((plugin) => plugin.id === packageId);
  const settings = plugin?.routes.find((route) => route.id === plugin.settings?.routeId);
  const readSettings = plugin?.actions?.find(
    (action) => action.id === 'search.references.read'
  )?.accessRequirement;
  const manageSettings = plugin?.actions?.find(
    (action) => action.id === 'search.references.manage'
  )?.accessRequirement;
  const assigned = Boolean(user?.instanceId && user.assignedModules?.includes(packageId));
  const canRead = assigned && readSettings && access.decide(readSettings).status === 'allowed';
  const canManage = Boolean(
    assigned && manageSettings && access.decide(manageSettings).status === 'allowed'
  );
  const activation = activationLabel(
    entry,
    user?.instanceId ? (user.assignedModules ?? []) : undefined
  );
  const tabs: StudioDetailTab<PackageTab>[] = [
    {
      id: 'overview',
      label: t(`${copy}.overview`),
      panel: <PackageOverview entry={entry} activation={activation} />,
    },
  ];
  if (canRead) {
    tabs.push({
      id: 'settings',
      label: t(`${copy}.settings`),
      panel: <SearchReferencesSettings key={user?.instanceId} canManage={canManage} />,
    });
  } else if (
    assigned &&
    settings?.accessRequirement &&
    access.decide(settings.accessRequirement).status === 'allowed'
  ) {
    tabs.push({
      id: 'settings',
      label: t(`${copy}.settings`),
      panel: (
        <Card className="p-4">
          <a className="font-medium text-primary underline" href={settings.path}>
            {t(`${copy}.openSettings`)}
          </a>
        </Card>
      ),
    });
  }
  if (entry.version)
    tabs.push({
      id: 'versions',
      label: t(`${copy}.versions`),
      panel: (
        <Card className="p-4">
          <PackageVersions
            key={entry.id}
            pluginId={entry.id}
            name={entry.name}
            version={entry.version}
          />
        </Card>
      ),
    });

  return (
    <section className="space-y-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <StudioPageTitle withAccessory>{entry.name}</StudioPageTitle>
          {entry.planned ? <Badge variant="outline">{t(`${copy}.planned`)}</Badge> : null}
        </div>
        <p className="max-w-prose text-sm text-muted-foreground">
          {t(`${copy}.categories.${entry.category}`)}
        </p>
      </header>
      <StudioDetailTabs<PackageTab>
        ariaLabel={t(`${copy}.detailTabs`)}
        tabs={tabs}
        keepMounted
        value={tabs.some((item) => item.id === tab) ? tab : 'overview'}
        onValueChange={onTab}
      />
      <Link to="/modules" search={search} className="text-sm text-primary underline">
        {t(`${copy}.back`)}
      </Link>
    </section>
  );
};
