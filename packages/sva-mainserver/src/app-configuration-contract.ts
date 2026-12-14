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
  appConfigurationDocumentOf,
  appConfigurationDocuments,
  appConfigurationFields,
  appConfigurationFieldsOf,
  appConfigurationRegister,
} from './app-configuration-register.js';
export {
  compareGemVersions,
  minAppVersionEffect,
  resolveAppVersionRanges,
} from './app-version-ranges.js';
