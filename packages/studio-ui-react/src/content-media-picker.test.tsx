import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentMediaPickerOverlay, useContentMediaPicker } from './content-media-picker.js';

const host = vi.hoisted(() => ({
  listAssets: vi.fn(),
  getAsset: vi.fn(),
  getDelivery: vi.fn(),
  updateAsset: vi.fn(),
  uploadFile: vi.fn(),
}));

vi.mock('@sva/plugin-sdk/content-media', async (load) => {
  const actual = await load<typeof import('@sva/plugin-sdk/content-media')>();
  return {
    ...actual,
    listHostMediaAssets: host.listAssets,
    useContentMediaTranslation: () => (key: string) => key,
    contentMediaPickerLibrary: {
      ...actual.contentMediaPickerLibrary,
      getAsset: host.getAsset,
      getDelivery: host.getDelivery,
      updateAsset: host.updateAsset,
      uploadFile: host.uploadFile,
    },
  };
});

const baseOptions = {
  canEditContent: true,
  permissionActions: ['media.read', 'media.reference.manage', 'media.create', 'media.update'],
};
const image = {
  id: 'image-1',
  instanceId: 'test',
  mimeType: 'image/png',
  storageKey: 'test/hero.png',
  fileName: 'hero.png',
  title: 'Hero photo',
  visibility: 'public',
  previewUrl: 'https://example.test/preview.png',
  metadata: {
    title: 'Hero photo',
    altText: 'Studio',
    description: 'A photo',
    copyright: 'Photographer',
    license: 'CC BY',
    tags: ['test'],
  },
} as const;
const audio = {
  ...image,
  id: 'audio-1',
  mimeType: 'audio/mpeg',
  fileName: 'audio.mp3',
  metadata: { title: 'Audio recording' },
} as const;
const delivery = { isPublicUrl: true, deliveryUrl: 'https://example.test/delivery.png' };

beforeEach(() => {
  vi.resetAllMocks();
  host.listAssets.mockResolvedValue([image, audio]);
  host.getAsset.mockResolvedValue(image);
  host.getDelivery.mockResolvedValue(delivery);
});
afterEach(cleanup);

describe('shared content media picker', () => {
  it('shows images for an image-only editor and opens the selected library item', async () => {
    const onSelect = vi.fn();
    function Example() {
      const media = useContentMediaPicker({ ...baseOptions, imagesOnly: true, onSelect });
      return (
        <>
          <button type="button" onClick={media.picker.openLibrary}>
            Open library
          </button>
          <ContentMediaPickerOverlay media={media} translate={(key) => key} onAddManual={vi.fn()} />
        </>
      );
    }

    render(<Example />);
    fireEvent.click(screen.getByRole('button', { name: 'Open library' }));
    fireEvent.click(await screen.findByRole('button', { name: 'actions.uploadMedia' }));
    fireEvent.click(screen.getByRole('button', { name: 'messages.mediaPickerLibraryAction' }));
    const asset = await screen.findByRole('button', { name: 'actions.selectImage' });
    expect(screen.getByText('Hero photo')).toBeTruthy();
    expect(screen.queryByText('Audio recording')).toBeNull();
    fireEvent.click(asset);
    await waitFor(() =>
      expect(host.getAsset).toHaveBeenCalledWith(
        expect.objectContaining({
          assetId: image.id,
        })
      )
    );
    fireEvent.click(await screen.findByRole('button', { name: 'messages.mediaPickerUseMedia' }));
    await waitFor(() =>
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ id: image.id, persistentUrl: delivery.deliveryUrl })
      )
    );
  });

  it('keeps the previous library after a failed refresh and reloads metadata after saving', async () => {
    const { result } = renderHook(() =>
      useContentMediaPicker({ ...baseOptions, onSelect: vi.fn() })
    );
    await act(async () => result.current.libraryStatus.onRetry());
    host.listAssets.mockRejectedValueOnce(new Error('network'));
    await act(async () => result.current.libraryStatus.onRetry());
    expect(result.current.libraryStatus).toMatchObject({ error: true, loading: false });
    expect(result.current.assets).toEqual([image, audio]);

    await act(async () => result.current.picker.selectAsset(image));
    await act(async () => {
      expect(await result.current.picker.saveCentralMetadata({ altText: 'New text' })).toBe(true);
    });
    expect(host.updateAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        assetId: image.id,
        metadata: { altText: 'New text' },
      })
    );
    expect(host.getDelivery).toHaveBeenCalledTimes(2);
    expect(result.current.libraryStatus.error).toBe(false);
  });

  it.each([
    ['private asset', { ...image, visibility: 'private' }, delivery],
    ['private delivery', image, { isPublicUrl: false, deliveryUrl: delivery.deliveryUrl }],
    ['audio in an image-only picker', audio, delivery],
    [
      'expiring delivery',
      image,
      { ...delivery, deliveryUrl: 'https://example.test/file?X-Amz-Signature=expired' },
    ],
  ])('rejects %s', async (_reason, asset, assetDelivery) => {
    host.getAsset.mockResolvedValue(asset);
    host.getDelivery.mockResolvedValue(assetDelivery);
    const onSelect = vi.fn();
    const { result } = renderHook(() =>
      useContentMediaPicker({ ...baseOptions, imagesOnly: true, onSelect })
    );
    await act(async () => result.current.picker.selectAsset(asset));
    expect(result.current.picker.canConfirmSelection).toBe(false);
    await act(async () => result.current.picker.confirmSelection());
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('uses the saved checkpoint if delivery is unavailable after the upload', async () => {
    const checkpoint = { assetId: image.id };
    const onSelect = vi.fn();
    host.uploadFile
      .mockImplementationOnce(async (input) => {
        input.onCheckpoint(checkpoint);
        return { assetId: image.id };
      })
      .mockResolvedValueOnce({ assetId: image.id });
    host.getDelivery.mockResolvedValueOnce({ isPublicUrl: false });
    const { result } = renderHook(() => useContentMediaPicker({ ...baseOptions, onSelect }));
    const file = new File(['image'], 'hero.png', { type: 'image/png' });
    await act(async () => result.current.picker.uploadFile(file));
    expect(host.uploadFile).not.toHaveBeenCalled();

    await act(async () => result.current.picker.confirmSelection(['photo']));
    expect(result.current.isUploadInitialized).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
    await act(async () => result.current.picker.confirmSelection(['photo']));

    expect(host.uploadFile).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        file,
        checkpoint,
        metadata: expect.objectContaining({ tags: ['photo'] }),
      })
    );
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        id: image.id,
        persistentUrl: delivery.deliveryUrl,
      })
    );
  });
});
