import {
  packageCategories,
  type PackageCategory,
  type PackageSearch,
} from '@sva/routing/route-search';
import { z } from 'zod';
import { modulePublicCode } from 'virtual:studio-module-publiccode';

import { getActiveLocale, t } from '../../../i18n';
import {
  studioHostModuleIamContracts,
  studioModuleIamContracts,
  studioPluginCatalog,
} from '../../../lib/plugins';
import { resolveModuleDescription, resolveModuleName } from './-module-description';
import plannedPackageData from './-planned-packages.json';

const studioPackageProvider = 'Smart Village Solutions SVS GmbH';
const localizedPreview = z.object({ name: z.string().min(1), description: z.string().min(1) });
const plannedPackages = z
  .array(
    z.object({
      id: z.string().regex(/^preview-[a-z0-9-]+$/u),
      category: z.enum(packageCategories),
      provider: z.string().trim().min(1).optional(),
      de: localizedPreview,
      en: localizedPreview,
    })
  )
  .parse(plannedPackageData);

const categories: Readonly<Record<string, PackageCategory>> = {
  search: 'content',
  news: 'content',
  events: 'content',
  poi: 'content',
  faq: 'content',
  'generic-items': 'content',
  categories: 'content',
  media: 'content',
  'static-pages': 'content',
  'cockpit-cards': 'content',
  'app-translations': 'app',
  weather: 'app',
  app: 'app',
  'waste-management': 'services',
  projects: 'services',
  vouchers: 'services',
  jobs: 'services',
  'construction-sites': 'mobility',
  tours: 'mobility',
  surveys: 'participation',
  notifications: 'participation',
  assistant: 'tools',
  'application-workspace': 'tools',
  cockpit: 'tools',
  ivcampus: 'tools',
};

export type PackageEntry = Readonly<{
  id: string;
  name: string;
  description: string;
  detail: string;
  category: PackageCategory;
  provider: string;
  planned?: boolean;
  version?: string;
  assignable?: boolean;
  features?: readonly string[];
  license?: string;
  projectUrl?: string;
}>;

export const packagesMessages = 'admin.instances.instanceModules.packages' as const;
export const packageStatuses = ['planned', 'available', 'active'] as const;
export type PackageStatus = (typeof packageStatuses)[number];

export const studioPackages = (): readonly PackageEntry[] => {
  const locale = getActiveLocale() === 'en' ? 'en' : 'de';
  const curatedOrder = new Map(Object.keys(categories).map((id, index) => [id, index]));
  const installed: PackageEntry[] = [
    ...studioPluginCatalog.map(({ pluginId, manifest }) => ({
      id: pluginId,
      version: manifest.version,
      planned: manifest.status === 'in-development',
    })),
    ...studioHostModuleIamContracts.map(({ moduleId }) => ({
      id: moduleId,
      version: undefined,
      planned: false,
    })),
  ].map(({ id, version, planned }) => {
    const contract = studioModuleIamContracts.find((module) => module.moduleId === id);
    const description = resolveModuleDescription(id, contract?.descriptionKey);
    const metadata = modulePublicCode[id];
    const localized = metadata?.description[locale];
    return {
      id,
      version,
      planned,
      provider: studioPackageProvider,
      name: resolveModuleName(id),
      category: categories[id] ?? 'tools',
      description,
      detail: localized?.longDescription || description,
      features: localized?.features,
      license: metadata?.license,
      projectUrl: metadata?.projectUrl,
      assignable: Boolean(contract),
    };
  });
  return [
    ...installed.sort(
      (a, b) =>
        (curatedOrder.get(a.id) ?? curatedOrder.size) -
          (curatedOrder.get(b.id) ?? curatedOrder.size) || a.name.localeCompare(b.name, locale)
    ),
    {
      id: 'iam',
      name: t(`${packagesMessages}.iamName`),
      category: 'tools',
      provider: studioPackageProvider,
      description: t(`${packagesMessages}.iamDescription`),
      detail: t(`${packagesMessages}.iamDescription`),
    },
    ...plannedPackages.map(({ id, category, provider, [locale]: copy }) => ({
      id,
      category,
      provider: provider ?? studioPackageProvider,
      ...copy,
      detail: copy.description,
      planned: true,
    })),
  ];
};

export const getPackageStatus = (
  entry: PackageEntry,
  assignedModules?: readonly string[]
): PackageStatus => {
  if (entry.planned) return 'planned';
  const builtIn = !entry.assignable && !entry.version;
  const assigned = entry.assignable && assignedModules?.includes(entry.id);
  return builtIn || assigned ? 'active' : 'available';
};

export const getPackageStatusFilter = (search: PackageSearch): PackageStatus | undefined => {
  if (search.scope === 'planned') return 'planned';
  if (search.activation === 'assigned') return 'active';
  if (search.activation === 'inactive') return 'available';
  return undefined;
};

export const filterPackages = (
  entries: readonly PackageEntry[],
  search: PackageSearch,
  assignedModules: readonly string[] | undefined
) => {
  const locale = getActiveLocale();
  const query = search.q?.trim().toLocaleLowerCase(locale);
  const statusFilter = getPackageStatusFilter(search);
  const matches = entries.filter((entry) => {
    const status = getPackageStatus(entry, assignedModules);
    return (
      (statusFilter ? status === statusFilter : status !== 'planned') &&
      (!search.category || entry.category === search.category) &&
      (!query || `${entry.name} ${entry.description}`.toLocaleLowerCase(locale).includes(query))
    );
  });
  return search.view === 'table'
    ? matches.sort((left, right) => left.name.localeCompare(right.name, locale))
    : matches;
};
