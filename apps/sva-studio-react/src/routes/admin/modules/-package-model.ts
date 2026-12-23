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

const localizedPreview = z.object({ name: z.string().min(1), description: z.string().min(1) });
const plannedPackages = z
  .array(
    z.object({
      id: z.string().regex(/^preview-[a-z0-9-]+$/u),
      category: z.enum(packageCategories),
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
  planned?: true;
  development?: boolean;
  version?: string;
  assignable?: boolean;
  features?: readonly string[];
  license?: string;
  projectUrl?: string;
}>;

export const packagesMessages = 'admin.instances.instanceModules.packages' as const;

export const studioPackages = (): readonly PackageEntry[] => {
  const locale = getActiveLocale() === 'en' ? 'en' : 'de';
  const segmenter =
    typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter(locale, { granularity: 'sentence' })
      : undefined;
  const curatedOrder = new Map(Object.keys(categories).map((id, index) => [id, index]));
  const installed: PackageEntry[] = [
    ...studioPluginCatalog.map(({ pluginId, manifest }) => ({
      id: pluginId,
      version: manifest.version,
      development: manifest.status === 'in-development',
    })),
    ...studioHostModuleIamContracts.map(({ moduleId }) => ({
      id: moduleId,
      version: undefined,
      development: undefined,
    })),
  ].map(({ id, version, development }) => {
    const contract = studioModuleIamContracts.find((module) => module.moduleId === id);
    const description = resolveModuleDescription(id, contract?.descriptionKey);
    const metadata = modulePublicCode[id];
    const localized = metadata?.description[locale];
    return {
      id,
      version,
      development,
      name: resolveModuleName(id),
      category: categories[id] ?? 'tools',
      description:
        id === 'search'
          ? t(`${packagesMessages}.searchSummary`)
          : segmenter && localized?.longDescription?.startsWith(description)
            ? [...segmenter.segment(localized.longDescription)]
                .slice(0, 2)
                .map(({ segment }) => segment)
                .join('')
                .trim()
            : description,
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
      description: t(`${packagesMessages}.iamDescription`),
      detail: t(`${packagesMessages}.iamDescription`),
    },
    ...plannedPackages.map(({ id, category, [locale]: copy }) => ({
      id,
      category,
      ...copy,
      detail: copy.description,
      planned: true as const,
    })),
  ];
};

export const filterPackages = (
  entries: readonly PackageEntry[],
  search: PackageSearch,
  assignedModules: readonly string[] | undefined
) => {
  const locale = getActiveLocale();
  const query = search.q?.trim().toLocaleLowerCase(locale);
  const assigned = new Set(assignedModules);
  const matches = entries.filter(
    (entry) =>
      Boolean(entry.planned) === (search.scope === 'planned') &&
      (!search.category || entry.category === search.category) &&
      (!query || `${entry.name} ${entry.description}`.toLocaleLowerCase(locale).includes(query)) &&
      (!search.activation ||
        (assignedModules &&
          entry.assignable &&
          assigned.has(entry.id) === (search.activation === 'assigned')))
  );
  return search.view === 'table'
    ? matches.sort((left, right) => left.name.localeCompare(right.name, locale))
    : matches;
};

export const activationLabel = (entry: PackageEntry, assignedModules?: readonly string[]) => {
  if (entry.planned) return undefined;
  if (!entry.assignable) return entry.version ? undefined : t(`${packagesMessages}.builtIn`);
  if (!assignedModules) return undefined;
  return t(`${packagesMessages}.${assignedModules.includes(entry.id) ? 'assigned' : 'inactive'}`);
};
