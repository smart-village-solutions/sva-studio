import { describe, expect, it } from 'vitest';
import {
  contentMediaUsagesToMainserver,
  mainserverContentMediaToUsages,
  mainserverGalleryRowToUsage,
  mainserverGalleryValidationPath,
  toPersistableGalleryRow,
} from './mainserver-content-media-adapter.js';

describe('mainserver content media adapter', () => {
  it('preserves dimensions and unknown fields across a roundtrip', () => {
    const source = [
      {
        captionText: 'Bild',
        copyright: 'Stadt',
        contentType: 'image',
        width: 640,
        height: '480',
        custom: { retained: true },
        sourceUrl: {
          url: 'https://cdn.example.test/image.jpg',
          description: 'Alt',
          customSource: 'kept',
        },
      },
    ];
    const result = contentMediaUsagesToMainserver(mainserverContentMediaToUsages(source));
    expect(result).toEqual(source);
  });

  it.each([{ x: 0.2, y: 0.8 }, null])(
    'passes focus metadata without changing the image URL or other payload values: %j',
    (focusPoint) => {
      const [usage] = mainserverContentMediaToUsages([
        { payload: { retained: true }, sourceUrl: { url: 'https://cdn.example.test/image.jpg' } },
      ]);
      expect(contentMediaUsagesToMainserver([{ ...usage!, focusPoint }])[0]).toMatchObject({
        payload: { retained: true, focusPoint },
        sourceUrl: { url: 'https://cdn.example.test/image.jpg' },
      });
    }
  );

  it('aligns the gallery role and asset id by order', () => {
    const [usage] = mainserverContentMediaToUsages(
      [{ sourceUrl: { url: 'https://cdn.example.test/image.jpg' } }],
      [{ assetId: 'asset-1', status: 'synced' }]
    );
    expect(usage).toMatchObject({
      assetId: 'asset-1',
      role: 'gallery_item',
      sortOrder: 0,
      referenceStatus: 'synced',
    });
  });

  it('uses safe defaults for sparse media and preserves supported scalar dimensions only', () => {
    const [usage] = mainserverContentMediaToUsages([{}], [{ status: 'missing' }], 'hero');
    expect(usage).toMatchObject({
      persistentUrl: '',
      altText: '',
      caption: '',
      credit: '',
      role: 'hero',
      referenceStatus: 'missing',
    });
    expect(
      contentMediaUsagesToMainserver([
        {
          ...usage!,
          additionalData: { original: null, contentType: 12, width: null, height: false },
        },
      ])
    ).toEqual([
      {
        captionText: '',
        copyright: '',
        contentType: undefined,
        width: undefined,
        height: undefined,
        sourceUrl: { url: '', description: '' },
      },
    ]);
  });

  it('keeps linked and local media pending while leaving external URLs synced', () => {
    const localDraft = {
      id: 'draft-1',
      file: new File(['image'], 'gallery.jpg', { type: 'image/jpeg' }),
    };
    const linked = {
      hostMediaAssetId: 'asset-1',
      sourceUrl: { url: 'https://cdn.example.test/image.jpg', description: 'Alt' },
      captionText: 'Bild',
      copyright: 'Stadt',
    };
    const external = { sourceUrl: { url: 'https://cdn.example.test/external.jpg' } };
    const pending = { sourceUrl: { url: '' }, localDraft, previewUrl: 'blob:gallery-preview' };

    expect(mainserverGalleryRowToUsage(linked, 'linked', 0)).toMatchObject({
      assetId: 'asset-1',
      altText: 'Alt',
      caption: 'Bild',
      credit: 'Stadt',
      referenceStatus: 'pending',
    });
    expect(mainserverGalleryRowToUsage(external, 'external', 1)).toMatchObject({
      altText: '',
      caption: '',
      credit: '',
      persistentUrl: external.sourceUrl.url,
      referenceStatus: 'synced',
      sortOrder: 1,
    });
    expect(mainserverGalleryRowToUsage(pending, 'pending', 2)).toMatchObject({
      localDraft,
      previewUrl: pending.previewUrl,
      referenceStatus: 'pending',
    });
    expect(toPersistableGalleryRow({ ...linked, ...pending })).toEqual({
      ...linked,
      sourceUrl: pending.sourceUrl,
    });
  });

  it('maps server gallery errors across local drafts while keeping unrelated fields intact', () => {
    const media = [{ localDraft: { id: 'draft-1', file: new File([], 'gallery.jpg') } }, {}];
    expect(mainserverGalleryValidationPath(['mediaContents', 0, 'sourceUrl', 'url'], media)).toBe(
      'mediaContents.1.sourceUrl.url'
    );
    expect(mainserverGalleryValidationPath(['mediaContents', 2, 'copyright'], media)).toBe(
      'mediaContents.2.copyright'
    );
    expect(mainserverGalleryValidationPath(['mediaContents', 'sourceUrl'], media)).toBe(
      'mediaContents.sourceUrl'
    );
    expect(mainserverGalleryValidationPath(['title'], media)).toBe('title');
  });
});

it.each([
  [
    { x: 0.2, y: 1 },
    { x: 0.2, y: 1 },
  ],
  [null, null],
  [{ x: 2, y: 0 }, undefined],
  [{ x: '0', y: 0 }, undefined],
])('restores only valid focus metadata from an existing media usage', (focusPoint, expected) => {
  const [usage] = mainserverContentMediaToUsages([{ payload: { focusPoint } }]);
  expect(usage?.focusPoint).toEqual(expected);
});
