import { Button } from '@sva/studio-ui-react';
import { CatalogEditor } from './catalog.editor.js';
import { type CatalogPageViewModel, draftDetails } from './catalog.page.state.js';
import { CatalogConfigure, CatalogTranslation } from './catalog.page.translation.js';
export const CatalogDraftStatus = ({ model }: { model: CatalogPageViewModel }) => {
  const { pt, seal, sourceOnly, canSealSource, ready, data, languageNames } = model;
  const multilingual = ready && (data?.draft.supportedLocales.length ?? 0) > 1;
  const sealSource = sourceOnly || (!multilingual && canSealSource);
  const { savedDraftRelease, draftStatus, canSeal } = draftDetails(model, sealSource);
  const showGermanSeal = multilingual && canSealSource;
  const germanDraft = draftDetails(model, true);
  return (
    <section
      className={`space-y-3 rounded-lg border p-4 ${
        draftStatus === 'draftSealed'
          ? 'border-border bg-card'
          : 'border-status-warning-foreground/40 bg-status-warning text-status-warning-foreground'
      }`}
      aria-labelledby="catalog-draft-heading"
    >
      <h2 id="catalog-draft-heading" className="text-lg font-semibold">
        {pt(draftStatus === 'draftSealed' ? 'currentStateTitle' : 'draftTitle')}
      </h2>
      <p role="status" className="font-medium">
        {pt(draftStatus, { revision: savedDraftRelease?.catalogSetRevision ?? '' })}
      </p>
      <CatalogDraftMetadata model={model} />
      {showGermanSeal && (
        <Button type="button" disabled={!germanDraft.canSeal} onClick={() => void seal(true)}>
          {pt('sealGerman')}
        </Button>
      )}
      <Button type="button" disabled={!canSeal} onClick={() => void seal(sealSource)}>
        {multilingual
          ? pt('sealMultilingual', {
              languages: languageNames(data?.draft.supportedLocales ?? []),
            })
          : pt('seal')}
      </Button>
    </section>
  );
};

export const CatalogDraftMetadata = ({ model }: { model: CatalogPageViewModel }) => {
  const { data, pt, languageNames } = model;
  if (!data) return null;
  return (
    <dl className="flex flex-wrap gap-6 text-sm">
      <div>
        <dt>{pt('manifest')}</dt>
        <dd>{data.draft.manifest.manifestVersion}</dd>
      </div>
      <div>
        <dt>{pt('draftRevision')}</dt>
        <dd>{data.draft.draftRevision}</dd>
      </div>
      <div>
        <dt>{pt('basis')}</dt>
        <dd>{data.draft.baseReleaseId ?? pt('none')}</dd>
      </div>
      <div>
        <dt>{pt('languages')}</dt>
        <dd>{languageNames(data.draft.supportedLocales)}</dd>
      </div>
    </dl>
  );
};

export const CatalogSealIssues = ({ model }: { model: CatalogPageViewModel }) => {
  const { dirty, busy, sealIssues, setRequestedSelection, pt, languageName } = model;
  return (
    <>
      {sealIssues.length > 0 && (
        <div role="alert" className="space-y-2 rounded-md border border-destructive/40 p-4">
          <p>{pt('sealBlocked')}</p>
          <ul className="max-h-64 overflow-auto">
            {sealIssues.map((issue) => (
              <li key={`${issue.locale}:${issue.key}`}>
                <Button
                  type="button"
                  variant="tertiary"
                  disabled={busy || dirty}
                  onClick={() => setRequestedSelection({ locale: issue.locale, key: issue.key })}
                >
                  {languageName(issue.locale)} · {issue.key} · {pt(issue.reason)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
};

export const CatalogDraftContent = ({ model }: { model: CatalogPageViewModel }) => {
  const {
    data,
    setDirty,
    busy,
    requestedSelection,
    editorVersion,
    translationCounts,
    sourceOnly,
    canWrite,
    canReadSource,
    canWriteSource,
    ready,
    jobActive,
    translate,
    mutate,
  } = model;
  if (!data) return null;
  return (
    <>
      {ready && <CatalogConfigure model={model} />}
      {ready && <CatalogTranslation model={model} />}
      <CatalogEditor
        key={`${data.draft.id}:${editorVersion}`}
        data={data}
        requestedSelection={requestedSelection}
        busy={busy}
        canWrite={canWrite}
        canWriteSource={canWriteSource}
        preferTranslation={!canReadSource}
        showLanguages={ready}
        sourceOnly={sourceOnly}
        mutate={(operation) =>
          mutate(operation, operation.locale === 'de' ? 'source' : 'translations')
        }
        onDirtyChange={setDirty}
        translationCounts={translationCounts}
        translate={ready && !jobActive ? translate : undefined}
      />
      <CatalogDraftStatus model={model} />
      <CatalogSealIssues model={model} />
    </>
  );
};
