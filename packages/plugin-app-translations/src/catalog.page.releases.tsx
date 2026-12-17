import { type CatalogOverview } from '@sva/plugin-sdk/app-translations';
import { useState } from 'react';
import { Button, StudioPagination } from '@sva/studio-ui-react';
import { haveSameCatalogLanguages, useCatalogLanguages } from './catalog.languages.js';
import { publishCatalog } from './catalog.page.snapshots.js';
import {
  type CatalogPageViewModel,
  draftDetails,
  type ReleasePreview,
} from './catalog.page.state.js';

export const CatalogRelease = ({
  model,
  release,
}: {
  model: CatalogPageViewModel;
  release: CatalogOverview['releases'][number];
}) => {
  const {
    previews,
    pt,
    languageNames,
    platform,
    canPublish,
    allowedLocales,
    busy,
    dirty,
    loadPreview,
  } = model;
  const [expanded, setExpanded] = useState(false);
  const releasePreviews = previews[release.id];
  const previewReady = release.supportedLocales.some(
    (locale) => releasePreviews?.[locale]?.status === 'ready'
  );
  const canRelease =
    expanded &&
    !platform &&
    canPublish &&
    (!allowedLocales || haveSameCatalogLanguages(allowedLocales, release.supportedLocales));
  return (
    <details
      key={release.id}
      className="rounded-lg border border-border p-4"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background">
        <span className="font-medium">
          {pt('preview')} {release.contractId} / {release.catalogSetRevision}
        </span>
        <span className="mt-1 block text-sm text-muted-foreground">
          {pt('languages')}: {languageNames(release.supportedLocales)} · {pt('draftRevision')}:{' '}
          {release.draftRevision}
        </span>
      </summary>
      <div className="mt-4 space-y-3">
        {!platform && <CatalogReleaseDownload model={model} releaseId={release.id} />}
        {expanded && (
          <section
            aria-label={`${pt('preview')} / ${release.catalogSetRevision}`}
            className="space-y-4"
          >
            {release.supportedLocales.map((locale) => (
              <CatalogReleaseLanguage
                key={locale}
                locale={locale}
                preview={releasePreviews?.[locale]}
                load={() => void loadPreview(release.id, locale)}
              />
            ))}
          </section>
        )}
        {canRelease && (
          <>
            <p>{pt('releaseLanguages', { languages: languageNames(release.supportedLocales) })}</p>
            {!previewReady && <p>{pt('previewBeforeRelease')}</p>}
            <Button
              type="button"
              variant="secondary"
              disabled={busy || dirty || !previewReady}
              onClick={() => void publishCatalog(model, release.id)}
            >
              {pt('publishToApp')}
            </Button>
          </>
        )}
        <p className="text-sm text-muted-foreground">{pt('sealedSnapshot')}</p>
      </div>
    </details>
  );
};

const CatalogReleaseDownload = ({
  model,
  releaseId,
}: {
  model: CatalogPageViewModel;
  releaseId: string;
}) => {
  const { downloadingId, pt, sourceOnly, downloadTexts } = model;
  return (
    <a
      href={`/api/v1/iam/app-translations?operation=downloadTexts&releaseId=${encodeURIComponent(releaseId)}&mode=${sourceOnly ? 'source' : 'translations'}`}
      download="texts.js"
      aria-disabled={downloadingId !== null}
      className="inline-block rounded-sm text-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-disabled:cursor-wait aria-disabled:opacity-50"
      onClick={(event) => {
        event.preventDefault();
        if (downloadingId === null) void downloadTexts(releaseId);
      }}
    >
      {pt(downloadingId === releaseId ? 'downloadingTexts' : 'downloadTexts')}
    </a>
  );
};

const CatalogReleaseLanguage = ({
  locale,
  preview,
  load,
}: {
  locale: string;
  preview?: ReleasePreview;
  load: () => void;
}) => {
  const { pt, languageName } = useCatalogLanguages();
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      onToggle={(event) => {
        const open = event.currentTarget.open;
        setExpanded(open);
        if (open) load();
      }}
    >
      <summary className="cursor-pointer font-medium">{languageName(locale)}</summary>
      {expanded && (
        <>
          {preview?.status === 'error' && (
            <>
              <p role="alert">{pt('catalog_unavailable')}</p>
              <Button type="button" variant="secondary" onClick={load}>
                {pt('reload')}
              </Button>
            </>
          )}
          {preview?.status === 'loading' && <p role="status">{pt('loading')}</p>}
          {preview?.status === 'ready' && (
            <CatalogPreviewTexts locale={locale} values={preview.values} />
          )}
        </>
      )}
    </details>
  );
};

const CatalogPreviewTexts = ({
  locale,
  values,
}: {
  locale: string;
  values: Extract<ReleasePreview, { status: 'ready' }>['values'];
}) => {
  const { pt, languageName } = useCatalogLanguages();
  const [page, setPage] = useState(1);
  const pageSize = 100;
  const entries = Object.entries(values);
  const pageCount = Math.ceil(entries.length / pageSize);
  return (
    <>
      <ul
        tabIndex={0}
        aria-label={languageName(locale)}
        className="max-h-80 divide-y divide-border overflow-y-auto"
      >
        {entries.slice((page - 1) * pageSize, page * pageSize).map(([key, value]) => (
          <li key={key} className="space-y-1 py-2">
            <div lang={locale} dir="auto" className="whitespace-pre-wrap break-words">
              {Array.isArray(value) ? (
                <ul className="list-disc ps-5">
                  {value.map((text, index) => (
                    <li key={index}>{text}</li>
                  ))}
                </ul>
              ) : value === '' ? (
                pt('emptyValue')
              ) : (
                value
              )}
            </div>
            <p className="break-all text-xs text-muted-foreground">{key}</p>
          </li>
        ))}
      </ul>
      {pageCount > 1 && (
        <StudioPagination
          page={page}
          hasNextPage={page < pageCount}
          onPageChange={setPage}
          ariaLabel={pt('keyPages')}
          pageLabel={pt('page', { page, total: pageCount })}
          previousLabel={pt('previous')}
          nextLabel={pt('next')}
        />
      )}
    </>
  );
};

export const CatalogReleases = ({ model }: { model: CatalogPageViewModel }) => {
  const { pt } = model;
  const { releases } = draftDetails(model);
  return (
    <section
      className="space-y-3 border-t border-border pt-5"
      aria-labelledby="catalog-releases-heading"
    >
      <h2 id="catalog-releases-heading" className="text-lg font-semibold">
        {pt('releases')}
      </h2>
      {releases.map((release) => (
        <CatalogRelease key={release.id} release={release} model={model} />
      ))}
      {releases.length === 0 && <p>{pt('noReleases')}</p>}
    </section>
  );
};
