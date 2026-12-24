import { Link, useSearch } from '@tanstack/react-router';
import type { routePaths } from '@sva/routing';
import type { UiPatternsSearch } from '@sva/routing/route-search';
import {
  Button,
  Input,
  StudioLoadingState,
  StudioNotice,
  StudioPageHeader,
} from '@sva/studio-ui-react';
import { IconArrowUpRight, IconSearch } from '@tabler/icons-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';

import pluginCatalog from '../../../plugin-catalog.json';
import { createTranslator } from '../../i18n';
import { useLocale } from '../../providers/locale-provider';
import {
  groups,
  matchesPattern,
  patternHostSource,
  patterns,
  patternsDocumentationUrl,
  patternsFigmaUrl,
  patternsPath,
  pluginDomainReferences,
  pluginPatternCandidates,
  pluginPatternSourceUrl,
  pluginReferenceUrl,
  statesFor,
} from './catalog';

const mediaHref: typeof routePaths.ui.media = '/media';
const demos = {
  primitive: lazy(() => import('./primitive-examples')),
  layout: lazy(() => import('./layout-examples')),
  specialized: lazy(() => import('./specialized-examples')),
  news: lazy(() => import('./news-example')),
};
const linkClass =
  'rounded-sm text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
type Translate = ReturnType<typeof createTranslator>;
type Pattern = (typeof patterns)[number];

const titleFor = (t: Translate, id: string) => t(`uiPatterns.examples.${id}.title`);
const german = createTranslator('de');
const english = createTranslator('en');

function PluginInventory({ t }: Readonly<{ t: Translate }>) {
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
                  {titleFor(t, id)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function CatalogueOverview({
  unknown,
  ready,
  t,
}: Readonly<{
  unknown: boolean;
  ready: boolean;
  t: Translate;
}>) {
  const [query, setQuery] = useState('');
  const searching = query.trim().length > 0;
  const filtered = searching
    ? patterns.filter((pattern) =>
        matchesPattern(
          pattern,
          query,
          `${titleFor(german, pattern.id)} ${titleFor(english, pattern.id)}`
        )
      )
    : patterns;

  return (
    <div className="min-w-0 space-y-5">
      {unknown ? <StudioNotice tone="warning" title={t('uiPatterns.unknownExample')} /> : null}
      <section
        className="space-y-3 rounded-lg border border-border bg-card p-4"
        aria-labelledby="ui-patterns-catalog"
      >
        <h2 id="ui-patterns-catalog" className="font-semibold">
          {t('uiPatterns.catalog')}
        </h2>
        <label className="sr-only" htmlFor="ui-patterns-search">
          {t('uiPatterns.search')}
        </label>
        <div className="relative max-w-lg">
          <IconSearch
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="ui-patterns-search"
            className="ps-9"
            type="search"
            placeholder={t('uiPatterns.fixture.search')}
            disabled={!ready}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {filtered.length
            ? t(filtered.length === 1 ? 'uiPatterns.singleResult' : 'uiPatterns.results', {
                count: filtered.length,
              })
            : t('uiPatterns.noMatch')}
        </p>
        {searching && filtered.length > 0 ? (
          <ul className="grid gap-x-4 @min-[640px]:grid-cols-2">
            {filtered.map(({ id }) => (
              <li key={id}>
                <Link
                  to={patternsPath}
                  search={{ example: id }}
                  className={`${linkClass} inline-flex min-h-11 items-center`}
                >
                  {titleFor(t, id)}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section
        className="rounded-lg border border-border bg-card p-5 sm:p-7"
        aria-labelledby="ui-patterns-workflow"
      >
        <p className="mb-2 text-sm font-medium text-primary">{t('uiPatterns.groups.workflows')}</p>
        <h2 id="ui-patterns-workflow" className="text-2xl font-semibold">
          {titleFor(t, 'news-draft')}
        </h2>
        <p className="mt-2 max-w-prose text-muted-foreground">{t('uiPatterns.workflowIntro')}</p>
        <Button asChild className="mt-5">
          <Link to={patternsPath} search={{ example: 'news-draft' }}>
            {t('uiPatterns.tryWorkflow')}
          </Link>
        </Button>
      </section>
      <div className="grid gap-3 @min-[640px]:grid-cols-2">
        {groups.map((group) => {
          const examples = patterns.filter((pattern) => pattern.group === group);
          return (
            <section key={group} className="min-w-0 rounded-lg border border-border bg-card p-4">
              <h3 className="font-semibold">{t(`uiPatterns.groups.${group}`)}</h3>
              <p className="text-sm text-muted-foreground">
                {t(examples.length === 1 ? 'uiPatterns.singleResult' : 'uiPatterns.results', {
                  count: examples.length,
                })}
              </p>
              <Link
                to={patternsPath}
                search={{ example: examples[0]?.id }}
                className={`${linkClass} mt-2 inline-flex min-h-11 items-center`}
              >
                {titleFor(t, examples[0].id)}
              </Link>
            </section>
          );
        })}
      </div>
      <PluginInventory t={t} />
      <details className="rounded-lg border border-border bg-card p-4">
        <summary className="min-h-11 cursor-pointer rounded-sm py-3 font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          {t('uiPatterns.pluginReferences')}
        </summary>
        <p className="mb-2 text-sm text-muted-foreground">{t('uiPatterns.pluginReferencesHint')}</p>
        <ul className="grid gap-x-3 @min-[640px]:grid-cols-2">
          <li>
            <a href={mediaHref} className={`${linkClass} inline-flex min-h-11 items-center`}>
              {t('uiPatterns.fixture.pluginMedia')}
            </a>
          </li>
          {pluginCatalog.map((plugin) => (
            <li key={plugin.pluginId}>
              <a
                className={`${linkClass} inline-flex min-h-11 items-center`}
                href={pluginReferenceUrl(plugin)}
              >
                {plugin.pluginId}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function PatternDetails({ pattern, t }: Readonly<{ pattern: Pattern; t: Translate }>) {
  const [copyState, setCopyState] = useState<'copied' | 'copyFailed'>();
  const statement = pattern.shared?.length
    ? `import {\n  ${pattern.shared.join(',\n  ')},\n} from '@sva/studio-ui-react';`
    : undefined;

  const copy = async () => {
    try {
      if (statement) await navigator.clipboard.writeText(statement);
      setCopyState('copied');
    } catch {
      setCopyState('copyFailed');
    }
  };

  return (
    <section
      className="space-y-3 rounded-lg border border-border bg-card p-4 sm:p-5"
      aria-labelledby="ui-patterns-usage"
    >
      <h3 id="ui-patterns-usage" className="font-semibold">
        {t('uiPatterns.usage')}
      </h3>
      <p className="max-w-prose text-sm text-muted-foreground">
        {t(`uiPatterns.examples.${pattern.id}.usage`)}
      </p>
      {statement ? (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
            {t('uiPatterns.import')}
          </summary>
          <pre
            className="overflow-x-auto rounded-md border border-border bg-muted p-3 text-sm"
            tabIndex={0}
          >
            <code>{statement}</code>
          </pre>
          <Button variant="secondary" className="mt-2" onClick={() => void copy()}>
            {t('uiPatterns.copyImport')}
          </Button>
          {copyState ? (
            <p className="mt-2 text-sm" role="status">
              {t(`uiPatterns.${copyState}`)}
            </p>
          ) : null}
        </details>
      ) : null}
      {pattern.host?.length ? (
        <div className="space-y-1">
          <p className="text-sm">{t('uiPatterns.host')}</p>
          <ul className="flex flex-wrap gap-x-4">
            {pattern.host.map((name) => (
              <li key={name}>
                <a
                  className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
                  href={patternHostSource(name)}
                >
                  <code>{name}</code>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {pattern.figma ? (
        <a href={`${patternsFigmaUrl}?node-id=${pattern.figma}`} className={linkClass}>
          {t('uiPatterns.figma')}
        </a>
      ) : null}
      {pattern.related?.length ? (
        <div className="space-y-1">
          <p className="text-sm font-medium">{t('uiPatterns.related')}</p>
          <ul className="flex flex-wrap gap-x-4">
            {pattern.related.map((id) => (
              <li key={id}>
                <Link
                  to={patternsPath}
                  search={{ example: id }}
                  className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
                >
                  {titleFor(t, id)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function UiPatternsPage() {
  const { locale } = useLocale();
  const t = createTranslator(locale);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const search: UiPatternsSearch = useSearch({ strict: false });
  const selected = patterns.find(({ id }) => id === search.example);
  const states = selected ? statesFor(selected) : [];
  const state = states.find((value) => value === search.state) ?? 'default';
  const [revision, setRevision] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(search.example);

  useEffect(() => {
    if (previous.current !== search.example) heading.current?.focus();
    previous.current = search.example;
  }, [search.example]);

  const Demo = selected ? demos[selected.family] : undefined;
  const pending = <StudioLoadingState>{t('uiPatterns.fixture.loading')}</StudioLoadingState>;

  return (
    <div className="@container space-y-5">
      <StudioPageHeader
        title={t('uiPatterns.title')}
        description={t('uiPatterns.description')}
        actions={
          <div className="flex flex-wrap gap-2">
            {!selected ? (
              <Button asChild variant="tertiary">
                <a href="#plugin-inventur">{t('uiPatterns.pluginInventory.title')}</a>
              </Button>
            ) : null}
            <Button asChild variant="secondary">
              <a href={`${patternsFigmaUrl}?node-id=119-581`}>
                {t('uiPatterns.figmaOverview')} <IconArrowUpRight size={16} aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="tertiary">
              <a href={patternsDocumentationUrl}>{t('uiPatterns.standards')}</a>
            </Button>
          </div>
        }
      />
      {selected && Demo ? (
        <article className="min-w-0 space-y-4" aria-labelledby="ui-patterns-example">
          <div className="rounded-lg border border-border bg-card">
            <div className="flex flex-wrap justify-between gap-4 border-b border-border p-4 sm:p-5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-primary">
                  {t(`uiPatterns.groups.${selected.group}`)}
                </p>
                <h2
                  ref={heading}
                  id="ui-patterns-example"
                  tabIndex={-1}
                  className="text-xl font-semibold focus:outline-none"
                >
                  {titleFor(t, selected.id)}
                </h2>
              </div>
              <Button
                variant="secondary"
                disabled={!ready}
                onClick={() => setRevision((value) => value + 1)}
              >
                {t('uiPatterns.reset')}
              </Button>
              {states.length > 1 ? (
                <nav className="flex w-full flex-wrap gap-1" aria-label={t('uiPatterns.state')}>
                  {states.map((value) => (
                    <Button
                      asChild
                      key={value}
                      variant={value === state ? 'secondary' : 'tertiary'}
                    >
                      <Link
                        to={patternsPath}
                        search={{
                          example: selected.id,
                          state: value === 'default' ? undefined : value,
                        }}
                        activeOptions={{ exact: true, explicitUndefined: true }}
                        aria-current={value === state ? 'page' : undefined}
                      >
                        {t(`uiPatterns.states.${value}`)}
                      </Link>
                    </Button>
                  ))}
                </nav>
              ) : null}
            </div>
            <div
              className="min-w-0 rounded-b-lg bg-background p-3 sm:p-5"
              aria-label={t('uiPatterns.preview')}
            >
              <Suspense fallback={pending}>
                {ready ? (
                  <Demo
                    key={`${selected.id}-${state}-${revision}`}
                    id={selected.id}
                    state={state}
                  />
                ) : (
                  pending
                )}
              </Suspense>
            </div>
          </div>
          <PatternDetails key={selected.id} pattern={selected} t={t} />
        </article>
      ) : (
        <CatalogueOverview unknown={Boolean(search.example)} ready={ready} t={t} />
      )}
    </div>
  );
}
