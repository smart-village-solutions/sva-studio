import { type CatalogRelease } from '@sva/plugin-sdk/app-translations';
import { requestCatalogDownload } from './catalog.api.js';
import { type CatalogPageModel, type ReleasePreview, errorCode } from './catalog.page.state.js';
export const downloadTexts = async (model: CatalogPageModel, releaseId: string) => {
  const { overview, setError, setDownloadingId, setNotice, downloadController, sourceOnly } = model;

  if (!overview) return;
  downloadController.current?.abort();
  const controller = new AbortController();
  downloadController.current = controller;
  setDownloadingId(releaseId);
  setError('');
  setNotice('');
  try {
    const blob = await requestCatalogDownload(
      releaseId,
      overview.scope,
      controller.signal,
      sourceOnly ? 'source' : 'translations'
    );
    if (controller.signal.aborted) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'texts.js';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setNotice('downloadedTexts');
  } catch (cause) {
    if (!controller.signal.aborted) setError(errorCode(cause));
  } finally {
    if (!controller.signal.aborted) setDownloadingId(null);
  }
};

export const loadPreview = async (model: CatalogPageModel, id: string, locale: string) => {
  const { overview, previews, setPreviews, catalog } = model;

  if (
    !overview ||
    previews[id]?.[locale]?.status === 'loading' ||
    previews[id]?.[locale]?.status === 'ready'
  )
    return;
  const setPreview = (preview: ReleasePreview) =>
    setPreviews((current) => ({ ...current, [id]: { ...current[id], [locale]: preview } }));
  setPreview({ status: 'loading' });

  try {
    const release = await catalog<CatalogRelease>(
      { operation: 'readRelease', releaseId: id, previewLocale: locale },
      overview.scope
    );
    const artifact = release.catalogs?.[locale];
    setPreview(artifact ? { status: 'ready', values: artifact.values } : { status: 'error' });
  } catch {
    setPreview({ status: 'error' });
  }
};

export const publishCatalog = async (model: CatalogPageModel, releaseId: string) => {
  const { overview, busy, dirty, setBusy, setError, setNotice, catalog } = model;
  if (!overview || busy || dirty) return;
  setBusy(true);
  setError('');
  setNotice('');
  try {
    await catalog({ operation: 'publish', releaseId }, overview.scope);
    setNotice('publishedToApp');
  } catch (reason) {
    setError(errorCode(reason));
  } finally {
    setBusy(false);
  }
};
