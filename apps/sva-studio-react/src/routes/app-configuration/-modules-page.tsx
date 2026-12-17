import { Link } from '@tanstack/react-router';
import { IconCalendarMonth, IconCloud, IconMapPin, IconNews, IconTicket } from '@tabler/icons-react';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  StudioNotice,
  StudioPageHeader,
} from '@sva/studio-ui-react';
import {
  appConfigurationFields,
  appConfigurationRegister,
} from '@sva/sva-mainserver/app-configuration';
import { useEffectiveAccess } from '../../providers/effective-access-provider';
import {
  appConfigurationFieldAccess,
  appModuleAccess,
} from '../../lib/app-configuration-access';
import { useAppVersion } from './-app-versions';
import { AppVersionHeader, text, useAccessSettled } from './-module-page';

/** Groups of the overview in their fixed order (weather, decision 3). Empty groups are hidden. */
const groups = ['content', 'service', 'participation', 'information'] as const;

/** App modules with a detail page. Modules without one get no tile. */
const appModuleTiles = [
  { moduleId: 'news', group: 'content', icon: IconNews, to: '/app-configuration/modules/news' },
  { moduleId: 'poi', group: 'content', icon: IconMapPin, to: '/app-configuration/modules/places' },
  { moduleId: 'events', group: 'content', icon: IconCalendarMonth, to: '/app-configuration/modules/events' },
  // „Alltag und Service“, after ÖPNV und Mobilität and before Wetter (Carsten, #2580).
  { moduleId: 'vouchers', group: 'service', icon: IconTicket, to: '/app-configuration/modules/vouchers' },
  { moduleId: 'weather', group: 'service', icon: IconCloud, to: '/app-configuration/modules/weather' },
] as const satisfies readonly {
  moduleId: string;
  group: (typeof groups)[number];
  icon: typeof IconCloud;
  to: string;
}[];

const globalSettingsFields = appConfigurationFields.filter(
  (field) => appConfigurationRegister[field].document === 'globalSettings'
);

export function AppModulesPage() {
  return useAccessSettled() ? <ModulesOverview /> : <p role="status">{text('common.loading')}</p>;
}

function ModulesOverview() {
  const access = useEffectiveAccess();
  const allowed = (requirement: Parameters<typeof access.decide>[0]) =>
    access.decide(requirement).status === 'allowed';
  const tiles = appModuleTiles.filter((tile) => allowed(appModuleAccess(tile.moduleId).read));
  // The selector shows only with a readable field of globalSettings (module contract, decision 4).
  const showVersions = globalSettingsFields.some((field) =>
    allowed(appConfigurationFieldAccess(field).read)
  );
  const canWrite = globalSettingsFields.some((field) =>
    allowed(appConfigurationFieldAccess(field).update)
  );
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <StudioPageHeader
          withTitleAccessory
          title={text('modules.title')}
          description={text('modules.description')}
        />
        {showVersions && <OverviewVersions canWrite={canWrite} />}
      </div>
      {tiles.length === 0 && (
        <StudioNotice tone="info" role="status" title={text('modules.emptyTitle')}>
          {text('modules.emptyText')}
        </StudioNotice>
      )}
      <div className="space-y-8">
        {groups.map((group) => {
          const members = tiles.filter((tile) => tile.group === group);
          if (members.length === 0) return null;
          return (
            <section key={group} aria-labelledby={`app-modules-${group}`} className="space-y-3">
              <div className="space-y-1">
                <h2 id={`app-modules-${group}`} className="text-base font-semibold text-foreground">
                  {text('modules.groupTitle', {
                    group: text(`modules.groups.${group}.title`),
                    count: members.length,
                  })}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {text(`modules.groups.${group}.description`)}
                </p>
              </div>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {members.map(({ moduleId, icon: Icon, to }) => (
                  <li key={moduleId}>
                    {/* Card Density=Compact like the Studio start page (weather, decision 3). */}
                    <Card className="h-full transition-colors hover:border-primary/40">
                      <Link
                        to={to}
                        className="block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        <CardHeader className="h-full min-h-[170px] gap-4 space-y-0 p-4 sm:p-4">
                          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-status-info text-status-info-foreground">
                            <Icon aria-hidden="true" className="h-6 w-6" />
                          </span>
                          <div className="space-y-2">
                            <CardTitle>{text(`modules.${moduleId}.title`)}</CardTitle>
                            <CardDescription>{text(`modules.${moduleId}.description`)}</CardDescription>
                          </div>
                        </CardHeader>
                      </Link>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

function OverviewVersions({ canWrite }: { canWrite: boolean }) {
  const version = useAppVersion('globalSettings');
  return <AppVersionHeader name="globalSettings" version={version} locked={false} canWrite={canWrite} />;
}
