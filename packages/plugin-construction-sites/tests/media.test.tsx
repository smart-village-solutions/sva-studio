import React from 'react';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createConstructionSiteDefaults } from '../src/contract.js';
const host = vi.hoisted(() => ({
  assets: vi.fn(),
  asset: vi.fn(),
  delivery: vi.fn(),
  upload: vi.fn(),
  update: vi.fn(),
  usage: null as unknown,
}));
vi.mock('@sva/plugin-sdk', async (original) => ({
  ...(await original<object>()),
  usePluginTranslation: () => (key: string) => key,
}));
vi.mock('@sva/plugin-sdk/content-media', async (original) => {
  const actual = await original<typeof import('@sva/plugin-sdk/content-media')>();
  return {
    ...actual,
    useContentMediaTranslation: () => (key: string) => key,
    listHostMediaAssets: host.assets,
    contentMediaPickerLibrary: {
      ...actual.contentMediaPickerLibrary,
      getAsset: host.asset,
      getDelivery: host.delivery,
      uploadFile: host.upload,
      updateAsset: host.update,
    },
  };
});
vi.mock('../src/construction-sites.access.js', () => ({
  useConstructionSiteAccess: () => ({
    permissionActions: ['media.read', 'media.reference.manage', 'media.create', 'media.update'],
  }),
}));
vi.mock('@sva/studio-ui-react', async (original) => ({
  ...(await original<object>()),
  ContentMediaUsageBlock: (props: unknown) => {
    host.usage = props;
    return null;
  },
}));
import {
  useConstructionSiteMediaPicker,
  ConstructionSiteMediaOverlay,
} from '../src/construction-sites.media.js';
import { ConstructionSiteMediaFields } from '../src/construction-sites.form-media.js';
const libraryAsset = { id: 'asset-1', fileName: 'image.png', title: 'Image' };
beforeEach(() => {
  vi.clearAllMocks();
  host.assets.mockResolvedValue([]);
  host.asset.mockResolvedValue({
    id: 'asset-1',
    instanceId: 'tenant',
    storageKey: 'assets/image.png',
    mimeType: 'image/png',
    visibility: 'public',
    metadata: { title: 'Image', altText: 'Alt', description: 'Caption', copyright: 'Credit' },
  });
  host.delivery.mockResolvedValue({ isPublicUrl: true, deliveryUrl: 'https://cdn.test/image.png' });
});
afterEach(cleanup);
describe('construction site media integration', () => {
  it.each([
    ['image/png', 'image'],
    ['audio/mpeg', 'audio'],
    ['video/mp4', 'video'],
    ['application/pdf', 'attachement'],
  ])('keeps the selected %s file kind and metadata', async (mimeType, contentType) => {
    const select = vi.fn();
    host.asset.mockResolvedValueOnce({
      id: 'asset-1',
      storageKey: 'assets/file',
      mimeType,
      visibility: 'public',
      metadata: { altText: 'Alt', description: 'Caption', copyright: 'Credit' },
    });
    const { result } = renderHook(() => useConstructionSiteMediaPicker(select));
    await act(async () => result.current.picker.selectAsset(libraryAsset));
    expect(result.current.picker.canConfirmSelection).toBe(true);
    await act(async () => result.current.picker.confirmSelection());
    expect(host.upload).not.toHaveBeenCalled();
    expect(select).toHaveBeenCalledWith(
      expect.objectContaining({
        hostMediaAssetId: 'asset-1',
        contentType,
        sourceUrl: { url: 'https://cdn.test/image.png', description: 'Alt' },
        captionText: 'Caption',
        copyright: 'Credit',
      })
    );
  });
  it('loads current delivery and refreshes the library after saving central metadata', async () => {
    const { result } = renderHook(() => useConstructionSiteMediaPicker(vi.fn()));
    await act(async () => result.current.picker.selectAsset(libraryAsset));
    expect(result.current.picker.reviewAsset?.persistentUrl).toBe('https://cdn.test/image.png');
    await act(async () => {
      expect(await result.current.picker.saveCentralMetadata({ altText: 'Corrected' })).toBe(true);
    });
    expect(host.update).toHaveBeenCalledWith(
      expect.objectContaining({ assetId: 'asset-1', metadata: { altText: 'Corrected' } })
    );
    expect(host.assets).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'public' }));
    expect(host.asset).toHaveBeenCalledTimes(2);

    host.assets.mockRejectedValueOnce(new Error('network'));
    await act(async () => result.current.libraryStatus.onRetry());
    expect(result.current.libraryStatus.error).toBe(true);
    await act(async () => result.current.libraryStatus.onRetry());
    expect(result.current.libraryStatus.error).toBe(false);
  });

  it('retains the upload checkpoint when public delivery is unavailable and retries selection', async () => {
    const uploadCheckpoint = { assetId: 'asset-1' };
    host.upload
      .mockImplementationOnce(async (input) => {
        input.onCheckpoint(uploadCheckpoint);
        return { assetId: 'asset-1' };
      })
      .mockResolvedValueOnce({ assetId: 'asset-1' });
    host.delivery.mockResolvedValueOnce({ isPublicUrl: false });
    const select = vi.fn();
    const { result } = renderHook(() => useConstructionSiteMediaPicker(select));
    const file = new File(['image'], 'image.png', { type: 'image/png' });
    await act(async () => result.current.picker.uploadFile(file));
    expect(host.upload).not.toHaveBeenCalled();
    act(() => result.current.picker.updateMetadataField('altText', 'Draft alt text'));
    await act(async () => result.current.picker.confirmSelection());

    expect(select).not.toHaveBeenCalled();
    expect(result.current.picker.errorCode).toBe('metadata_save_failed');
    expect(result.current.isUploadInitialized).toBe(true);

    await act(async () => result.current.picker.confirmSelection());
    expect(host.upload).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        visibility: 'public',
        mediaType: 'image',
        checkpoint: uploadCheckpoint,
        metadata: expect.objectContaining({ altText: 'Draft alt text' }),
      })
    );
    expect(select).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        hostMediaAssetId: 'asset-1',
        sourceUrl: { url: 'https://cdn.test/image.png', description: 'Draft alt text' },
      })
    );
  });
  it('keeps source indices and file order when usage rows change or are removed', () => {
    const draft = {
      ...createConstructionSiteDefaults('2026-11-01'),
      mediaContents: [
        {
          sourceIndex: 2,
          contentType: 'image' as const,
          hostMediaAssetId: 'asset-1',
          sourceUrl: { url: 'https://cdn.test/image.png', description: 'Alt' },
          captionText: 'Caption',
          copyright: 'Credit',
        },
      ],
    };
    const change = vi.fn();
    render(
      <ConstructionSiteMediaFields
        draft={draft}
        change={change}
        errors={[]}
        categories={[]}
        canPublish={false}
        disabled={false}
      />
    );
    const usage = host.usage as {
      usages: { uiId: string; persistentUrl: string }[];
      onChange: (next: unknown[]) => void;
      onAddManual: () => string;
    };
    act(() =>
      usage.onChange([
        {
          ...usage.usages[0],
          assetId: 'asset-1',
          persistentUrl: 'https://cdn.test/image.png',
          altText: 'Corrected',
          caption: 'Caption',
          credit: 'Credit',
        },
      ])
    );
    expect(change).toHaveBeenCalledWith('mediaContents', [
      expect.objectContaining({
        sourceIndex: 2,
        hostMediaAssetId: 'asset-1',
        sourceUrl: { url: 'https://cdn.test/image.png', description: 'Corrected' },
      }),
    ]);
    act(() => usage.onAddManual());
    expect(change).toHaveBeenLastCalledWith(
      'mediaContents',
      expect.arrayContaining([
        expect.objectContaining({ contentType: 'image', sourceUrl: { url: '', description: '' } }),
      ])
    );
    act(() => usage.onChange([]));
    expect(change).toHaveBeenLastCalledWith('mediaContents', []);
  });
  it('opens the shared library overlay with the plugin labels', async () => {
    function Example() {
      const media = useConstructionSiteMediaPicker(vi.fn());
      return (
        <>
          <button type="button" onClick={media.picker.openLibrary}>
            Open library
          </button>
          <ConstructionSiteMediaOverlay media={media} onAddManual={() => 'manual'} />
        </>
      );
    }
    render(<Example />);
    await act(async () => screen.getByRole('button', { name: 'Open library' }).click());
    expect(screen.getByRole('dialog', { name: 'messages.mediaPickerTitle' })).toBeTruthy();
    expect(host.assets).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'public' }));
  });

  it('handles empty optional metadata and permits only public persistent selections', async () => {
    const asset = {
      id: 'asset-1',
      storageKey: 'assets/empty',
      mimeType: 'application/pdf',
      visibility: 'public',
      metadata: {},
    };
    host.asset.mockResolvedValue(asset);
    const select = vi.fn();
    const { result } = renderHook(() => useConstructionSiteMediaPicker(select));
    host.asset.mockResolvedValueOnce({ ...asset, visibility: 'private' });
    await act(async () => result.current.picker.selectAsset(libraryAsset));
    expect(result.current.picker.canConfirmSelection).toBe(false);
    host.delivery.mockResolvedValueOnce({ isPublicUrl: false });
    await act(async () => result.current.picker.selectAsset(libraryAsset));
    expect(result.current.picker.canConfirmSelection).toBe(false);

    await act(async () => result.current.picker.selectAsset(libraryAsset));
    expect(result.current.picker.reviewAsset).toMatchObject({
      title: '',
      previewUrl: null,
      metadata: { title: '', altText: '', description: '', copyright: '', license: '' },
    });
    expect(result.current.picker.canConfirmSelection).toBe(true);
    await act(async () => result.current.picker.confirmSelection());
    expect(select).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: 'attachement',
        captionText: '',
        copyright: '',
        sourceUrl: { url: 'https://cdn.test/image.png', description: '' },
      })
    );
  });

  it('disables media selection, upload and central metadata controls for read-only content', async () => {
    const select = vi.fn();
    const { result } = renderHook(() => useConstructionSiteMediaPicker(select, false));
    act(() => result.current.picker.openLibrary());
    expect(host.assets).not.toHaveBeenCalled();
    expect(result.current.capabilities).toEqual({
      canSelect: false,
      canUpload: false,
      canEditAssetMetadata: false,
    });
    await act(async () => result.current.picker.selectAsset(libraryAsset));
    expect(result.current.picker.canConfirmSelection).toBe(false);
    await act(async () => result.current.picker.confirmSelection());
    expect(select).not.toHaveBeenCalled();
  });
  it('keeps manual URL entries unlinked and reports invalid persistent URLs', () => {
    const draft = {
      ...createConstructionSiteDefaults('2026-11-01'),
      mediaContents: [
        {
          contentType: 'image' as const,
          sourceUrl: { url: '', description: '' },
          captionText: '',
          copyright: '',
        },
      ],
    };
    const change = vi.fn();
    render(
      <ConstructionSiteMediaFields
        draft={draft}
        change={change}
        errors={['mediaContents.0.sourceUrl.url']}
        categories={[]}
        canPublish={false}
        disabled
      />
    );
    const props = host.usage as {
      usages: { uiId: string }[];
      errors: Record<string, string>;
      disabled: boolean;
      onChange: (rows: unknown[]) => void;
    };
    expect(props.disabled).toBe(true);
    expect(Object.values(props.errors)).toContain('messages.mediaUrlInvalid');
    act(() =>
      props.onChange([
        {
          uiId: 'new-manual',
          persistentUrl: 'https://cdn.test/manual.png',
          altText: '',
          caption: '',
          credit: '',
        },
      ])
    );
    expect(change).toHaveBeenCalledWith('mediaContents', [
      expect.objectContaining({
        contentType: 'image',
        hostMediaAssetId: undefined,
        sourceUrl: { url: 'https://cdn.test/manual.png', description: '' },
      }),
    ]);
  });
});
