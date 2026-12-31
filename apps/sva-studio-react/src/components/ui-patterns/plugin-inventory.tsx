import { Link } from '@tanstack/react-router';
import type { createTranslator } from '../../i18n';
import { patternsPath, patternsRepositoryUrl } from './catalog';

type Translate = ReturnType<typeof createTranslator>;
const linkClass =
  'rounded-sm text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

type PluginPatternSource = Readonly<{ plugin: string; file: string }>;

const pluginPatternCandidates: readonly Readonly<{
  id: string;
  sources: readonly PluginPatternSource[];
  example?: string;
}>[] = [
  {
    id: 'repeatableFields',
    example: 'repeatable-fields',
    sources: [
      { plugin: 'events', file: 'events.detail-content-repeater-sections.tsx' },
      { plugin: 'poi', file: 'poi.detail-links-tab.tsx' },
      { plugin: 'generic-items', file: 'generic-items.content-links-media.tsx' },
    ],
  },
  {
    id: 'reorderRows',
    example: 'repeatable-fields',
    sources: [
      { plugin: 'surveys', file: 'surveys.question-option-item.parts.tsx' },
      { plugin: 'tours', file: 'tour-station-rows.tsx' },
    ],
  },
  {
    id: 'openingHours',
    sources: [
      { plugin: 'poi', file: 'poi.detail-opening-hours-tab.tsx' },
      { plugin: 'generic-items', file: 'generic-items.content-schedule-openinghours.tsx' },
    ],
  },
  {
    id: 'location',
    sources: [
      { plugin: 'poi', file: 'poi.detail-location-section.tsx' },
      { plugin: 'events', file: 'events.detail-content-location-sections.tsx' },
      { plugin: 'generic-items', file: 'generic-items.geo-location-fields.tsx' },
    ],
  },
  {
    id: 'fileImport',
    sources: [
      { plugin: 'tours', file: 'tour-route-fields.tsx' },
      { plugin: 'waste-management', file: 'waste-management.tools.import-section.tsx' },
    ],
  },
];

const pluginDomainReferences = [
  { plugin: 'search', file: 'search-results.tsx' },
  { plugin: 'app-translations', file: 'catalog.page.releases.tsx' },
] as const;

const pluginPatternSourceUrl = ({ plugin, file }: PluginPatternSource) =>
  `${patternsRepositoryUrl}/blob/main/packages/plugin-${plugin}/src/${file}`;

export function PluginInventory({ t }: Readonly<{ t: Translate }>) {
  return (
    <section
      id="plugin-inventur"
      tabIndex={-1}
      className="scroll-mt-24 space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5"
      aria-labelledby="plugin-inventory-heading"
    >
      <div>
        <h2 id="plugin-inventory-heading" className="text-xl font-semibold">
          {t('uiPatterns.pluginInventory.title')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('uiPatterns.pluginInventory.description')}
        </p>
      </div>
      <ol className="divide-y divide-border border-y border-border">
        {pluginPatternCandidates.map(({ id, sources, example }) => (
          <li
            key={id}
            className="grid items-start gap-2 py-4 @min-[800px]:grid-cols-[minmax(10rem,1fr)_minmax(0,2fr)_minmax(0,1.25fr)] @min-[800px]:gap-5"
          >
            <div>
              <h3 className="font-semibold">{t(`uiPatterns.pluginInventory.candidates.${id}.title`)}</h3>
              {example ? (
                <Link
                  to={patternsPath}
                  search={{ example }}
                  className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
                >
                  {t('uiPatterns.pluginInventory.openExample')}
                </Link>
              ) : null}
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              {t(`uiPatterns.pluginInventory.candidates.${id}.description`)}
            </p>
            <ul className="flex flex-wrap gap-x-4" aria-label={t('uiPatterns.pluginInventory.sources')}>
              {sources.map((source) => (
                <li key={source.plugin}>
                  <a
                    href={pluginPatternSourceUrl(source)}
                    className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
                  >
                    {t(`uiPatterns.pluginInventory.plugins.${source.plugin}`)}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <div className="grid gap-4 @min-[640px]:grid-cols-2">
        <div>
          <h3 className="font-semibold">{t('uiPatterns.pluginInventory.domainExamples')}</h3>
          <ul>
            {pluginDomainReferences.map((source) => (
              <li key={source.plugin}>
                <a
                  href={pluginPatternSourceUrl(source)}
                  className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
                >
                  {t(`uiPatterns.pluginInventory.references.${source.plugin}`)}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">{t('uiPatterns.pluginInventory.availableExamples')}</h3>
          <ul>
            {['media', 'history'].map((id) => (
              <li key={id}>
                <Link
                  to={patternsPath}
                  search={{ example: id }}
                  className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
                >
                  {t(`uiPatterns.examples.${id}.title`)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
