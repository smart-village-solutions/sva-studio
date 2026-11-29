import {
  getHostMediaAsset,
  getHostMediaAssetFileName,
  getHostMediaDelivery,
  updateHostMediaAsset,
} from './media-picker-client.js';
import { uploadHostMediaFile } from './media-upload-client.js';
import {
  isSupportedContentMediaUploadFile,
  readHostMediaAssetFileName,
  readHostMediaAssetTitle,
} from './content-ui-utils.js';
import { usePluginTranslation } from './plugin-translations.js';

/** Fixed host-media namespace for shared picker UI; no general plugin SDK access. */
export const useContentMediaTranslation = () => usePluginTranslation('media');

export {
  resolveContentMediaCapabilities,
  type ContentMediaCapabilities,
} from './content-media-permissions.js';
export * from './content-media-persistence.js';
export { listHostMediaAssets, type UpdateHostMediaMetadataInput } from './media-picker-client.js';
export { waitForHostMediaUpload } from './media-upload-client.js';

/** Host operations used by the shared content picker. */
export const contentMediaPickerLibrary = {
  getAsset: getHostMediaAsset,
  getFileName: getHostMediaAssetFileName,
  getDelivery: getHostMediaDelivery,
  updateAsset: updateHostMediaAsset,
  uploadFile: uploadHostMediaFile,
  isSupportedUploadFile: isSupportedContentMediaUploadFile,
  readFileName: readHostMediaAssetFileName,
  readTitle: readHostMediaAssetTitle,
} as const;

export type {
  HostMediaUploadCheckpoint,
  HostMediaUploadMetadata,
  HostMediaEditingUpload,
  HostMediaEditingUploadPayload,
} from './media-upload-client.js';
export { getHostMediaEditing, type HostMediaEditingData } from './media-picker-client.js';
