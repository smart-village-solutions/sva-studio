/**
 * Pure secondary entry for the browser: field register, schemas and version ranges of the app
 * configuration, without any server code. The app imports it statically; the main entry stays
 * lazy-loaded.
 */
export {
  appConfigurationIdSchema,
  appConfigurationSaveSchema,
  appConfigurationVariantCommandSchema,
} from './app-configuration.js';
export {
  appConfigurationDerivedFields,
  appConfigurationDocumentOf,
  appConfigurationFields,
  appConfigurationFieldsOf,
  appConfigurationGroupMembers,
  appConfigurationGroupOf,
  appConfigurationRegister,
  appConfigurationTarget,
  appConfigurationWritableFields,
  sameProjection,
} from './app-configuration-register.js';
export {
  appConfigurationRestoreCandidates,
  appConfigurationRestoresGroup,
  appConfigurationRestoring,
} from './app-configuration-restore.js';
export { eventsSuggestionCheck } from './app-configuration-events.js';
export { newsDateFormats, newsSections } from './app-configuration-news.js';
export { introSlides } from './app-configuration-intro.js';
export { serviceTiles } from './app-configuration-service-tiles.js';
export { hasExactHost } from './app-configuration-kinds.js';
export {
  minAppVersionEffect,
  resolveAppVersionRanges,
  resolveFollowerVariant,
} from './app-version-ranges.js';
