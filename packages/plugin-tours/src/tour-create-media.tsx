import {
  getHostMediaAssetPersistentUrl,
  listHostMediaAssets,
  readHostMediaAssetFileName,
  type usePluginTranslation,
} from '@sva/plugin-sdk';
import { Button, Input, StudioDetailCard, StudioField } from '@sva/studio-ui-react';
import { useState } from 'react';

import type { TourImage } from './tour-edit-metadata.js';

type Translate = ReturnType<typeof usePluginTranslation>;

export function TourMediaFields({
  pt,
  instanceId,
  existing,
}: {
  pt: Translate;
  instanceId?: string;
  existing?: TourImage | null;
}) {
  const initialUrl = existing?.sourceUrl?.url ?? '';
  const [image, setImage] = useState(initialUrl);
  const [clear, setClear] = useState(false);
  const unchangedImage = existing && image === initialUrl;

  return (
    <StudioDetailCard title={pt('media')}>
      {existing ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="clearTourImage"
            checked={clear}
            onChange={(event) => setClear(event.target.checked)}
          />
          {pt('clearTourImage')}
        </label>
      ) : null}
      <fieldset disabled={clear} className="space-y-3">
        <StudioField id="tour-media" label={pt('imageUrl')}>
          <Input
            id="tour-media"
            name="media"
            type={unchangedImage ? 'text' : 'url'}
            pattern={unchangedImage ? undefined : 'https://.+'}
            value={image}
            onChange={(event) => setImage(event.target.value)}
          />
        </StudioField>
        <TourImageLibrary pt={pt} instanceId={instanceId} image={image} onSelect={setImage} />
        <StudioField id="tour-caption" label={pt('caption')}>
          <Input
            id="tour-caption"
            name="caption"
            maxLength={250}
            defaultValue={existing?.captionText ?? undefined}
          />
        </StudioField>
        <StudioField id="tour-copyright" label={pt('copyright')}>
          <Input
            id="tour-copyright"
            name="copyright"
            maxLength={250}
            defaultValue={existing?.copyright ?? undefined}
          />
        </StudioField>
      </fieldset>
    </StudioDetailCard>
  );
}

function TourImageLibrary({
  pt,
  instanceId,
  image,
  onSelect,
}: {
  pt: Translate;
  instanceId?: string;
  image: string;
  onSelect: (url: string) => void;
}) {
  const [library, setLibrary] = useState<readonly { name: string; url: string }[] | null>(null);
  const [libraryState, setLibraryState] = useState<'loading' | 'error' | null>(null);
  const loadLibrary = async () => {
    setLibraryState('loading');
    try {
      const items = await listHostMediaAssets({
        fetch: globalThis.fetch.bind(globalThis),
        instanceId,
        visibility: 'public',
      });
      setLibrary(
        items.flatMap((item) => {
          const url = getHostMediaAssetPersistentUrl(item);
          return item.visibility === 'public' &&
            item.mimeType?.startsWith('image/') &&
            url?.startsWith('https://')
            ? [{ name: readHostMediaAssetFileName(item) ?? item.id, url }]
            : [];
        })
      );
      setLibraryState(null);
    } catch {
      setLibraryState('error');
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        type="button"
        disabled={libraryState === 'loading'}
        onClick={() => void loadLibrary()}
      >
        {pt('mediaLibrary')}
      </Button>
      {libraryState === 'loading' ? <p role="status">{pt('mediaLoading')}</p> : null}
      {libraryState === 'error' ? <p role="alert">{pt('mediaError')}</p> : null}
      {library?.length === 0 ? <p>{pt('mediaEmpty')}</p> : null}
      {library && library.length > 0 ? (
        <StudioField id="tour-media-library" label={pt('mediaLibrary')}>
          <select
            id="tour-media-library"
            className="min-h-9 w-full rounded-md border bg-background px-3 text-sm"
            value={library.some(({ url }) => url === image) ? image : ''}
            onChange={(event) => onSelect(event.target.value)}
          >
            <option value="">{pt('unknown')}</option>
            {library.map(({ url, name }) => (
              <option key={url} value={url}>
                {name}
              </option>
            ))}
          </select>
        </StudioField>
      ) : null}
    </>
  );
}
