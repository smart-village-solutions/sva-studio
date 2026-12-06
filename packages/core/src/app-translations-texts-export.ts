/** Reviewed texts.js formats: v1 for mobile-app ca0eb0375; source SHA-256 f213f1b08a758c555931734391b0733be2ba380aeded557e1a2618972511e114.
 * v2 targets mobile-app 5.0.0 (master 608c01b5a plus the central locale controls).
 * Function signatures and key segmentation were checked against the GPL-3.0 App reference.
 */
import {
  catalogAssert,
  catalogDigest,
  validateCatalogManifest,
  type CatalogManifest,
  type CatalogRelease,
} from './app-translations.js';

import {
  manifestDigest,
  assertCompatibleV2Manifest,
  renderCatalogTrees,
} from './app-translations-texts-render.js';
import {
  CATALOG_TEXTS_EXPORT_MAX_BYTES,
  verifyTextsRelease,
} from './app-translations-texts-verify.js';
export { CATALOG_TEXTS_EXPORT_MAX_BYTES } from './app-translations-texts-verify.js';
/** Source revisions can change while the reviewed App format stays compatible. */
export const catalogTextsFormat = async (manifest: CatalogManifest): Promise<1 | 2> => {
  if ((await catalogDigest(manifest)) === manifestDigest) return 1;
  assertCompatibleV2Manifest(manifest);
  return 2;
};
/** Only immutable, fully verified municipal snapshots of the reviewed format are exportable. */
export const exportCatalogTextsJs = async (
  release: CatalogRelease,
  rawManifest: CatalogManifest
): Promise<string> => {
  const manifest = validateCatalogManifest(rawManifest);
  const version = await catalogTextsFormat(manifest);
  const locales = await verifyTextsRelease(release, manifest);
  const catalogs = renderCatalogTrees(release, manifest, locales, version);
  const source = `// Studio texts.js format ${version}; sealed revision ${release.catalogSetRevision}\nimport appJson from '../../app.json';\nexport const textsByLocale={${catalogs.join(',')}};\nexport let texts=textsByLocale.de;\nexport function setTextsLocale(locale){const selected=typeof locale==='string'&&Object.prototype.hasOwnProperty.call(textsByLocale,locale)?locale:'de';texts=textsByLocale[selected];return selected;}\n`;
  catalogAssert(new TextEncoder().encode(source).length <= CATALOG_TEXTS_EXPORT_MAX_BYTES);
  return source;
};

export const createCatalogDelivery = async (
  release: CatalogRelease,
  rawManifest: CatalogManifest
) => {
  const manifest = validateCatalogManifest(rawManifest);
  catalogAssert((await catalogTextsFormat(manifest)) === 2, 'catalog_export_incompatible');
  const locales = await verifyTextsRelease(release, manifest);
  catalogAssert(release.scope.kind === 'municipal');
  return {
    schema: 'sva-mobile-app-texts-v2',
    instanceId: release.scope.instanceId,
    organizationId: release.scope.organizationId,
    revision: release.catalogSetRevision,
    catalogs: Object.fromEntries(
      locales.map((locale) => [locale, release.catalogs[locale]!.values])
    ),
  };
};
