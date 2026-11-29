import {
  getHostMediaAsset,
  getHostMediaAssetFileName,
  getHostMediaDelivery,
  listHostMediaAssets,
  updateHostMediaAsset,
} from './media-picker-client.js';
import {
  isSupportedContentMediaUploadFile,
  readHostMediaAssetFileName,
  readHostMediaAssetTitle,
} from './content-ui-utils.js';
import { usePluginTranslation } from './plugin-translations.js';

export const contentMediaLibrary = {
  listAssets: listHostMediaAssets,
  getAsset: getHostMediaAsset,
  getDelivery: getHostMediaDelivery,
  updateAsset: updateHostMediaAsset,
  getAssetFileName: getHostMediaAssetFileName,
  readAssetFileName: readHostMediaAssetFileName,
  readAssetTitle: readHostMediaAssetTitle,
  isSupportedUploadFile: isSupportedContentMediaUploadFile,
} as const;

/** Fixed host-media namespace for shared picker UI; no general plugin SDK access. */
export const useContentMediaTranslation = () => usePluginTranslation('media');

export {
  resolveContentMediaCapabilities,
  type ContentMediaCapabilities,
} from './content-media-permissions.js';
export * from './content-media-persistence.js';
export { listHostMediaAssets, type UpdateHostMediaMetadataInput } from './media-picker-client.js';
export { waitForHostMediaUpload } from './media-upload-client.js';

export type {
  HostMediaUploadMetadata,
  HostMediaEditingUpload,
  HostMediaEditingUploadPayload,
} from './media-upload-client.js';
export { getHostMediaEditing, type HostMediaEditingData } from './media-picker-client.js';
