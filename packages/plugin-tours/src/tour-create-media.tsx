import {
  getHostMediaAssetPersistentUrl,
  listHostMediaAssets,
  readHostMediaAssetFileName,
  type usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  Input,
  SearchableSelect,
  StudioDetailCard,
  StudioField,
} from '@sva/studio-ui-react';
import { useState } from 'react';

import type { TourImage } from './tour-edit-metadata.js';

type Translate = ReturnType<typeof usePluginTranslation>;

export function TourMediaFields({
  pt,
  instanceId,
  existing,
  fieldPrefix = '',
  disabled,
  onChange,
}: {
  pt: Translate;
  instanceId?: string;
  existing?: TourImage | null;
  fieldPrefix?: string;
  disabled?: boolean;
  onChange?: () => void;
}) {
  const initialUrl = existing?.sourceUrl?.url ?? '';
  const [image, setImage] = useState(initialUrl);
  const [clear, setClear] = useState(false);
  const unchangedImage = existing && image === initialUrl;

  return (
    <StudioDetailCard title={pt(fieldPrefix ? 'stopImage' : 'media')}>
      {existing ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name={`${fieldPrefix}clearTourImage`}
            checked={clear}
            onChange={(event) => setClear(event.target.checked)}
          />
          {pt(fieldPrefix ? 'clearStopImage' : 'clearTourImage')}
        </label>
      ) : null}
      <fieldset disabled={clear} className="space-y-3">
        <StudioField id={`${fieldPrefix}tour-media`} label={pt('imageUrl')}>
          <Input
            id={`${fieldPrefix}tour-media`}
            name={`${fieldPrefix}media`}
            type={unchangedImage ? 'text' : 'url'}
            pattern={unchangedImage ? undefined : 'https://.+'}
            value={image}
            onChange={(event) => setImage(event.target.value)}
          />
        </StudioField>
        <TourImageLibrary
          pt={pt}
          instanceId={instanceId}
          fieldId={`${fieldPrefix}tour-media-library`}
          image={image}
          disabled={disabled || clear}
          onSelect={(url) => {
            setImage(url);
            onChange?.();
          }}
        />
        <StudioField id={`${fieldPrefix}tour-caption`} label={pt('caption')}>
          <Input
            id={`${fieldPrefix}tour-caption`}
            name={`${fieldPrefix}caption`}
            maxLength={250}
            defaultValue={existing?.captionText ?? undefined}
          />
        </StudioField>
        <StudioField id={`${fieldPrefix}tour-copyright`} label={pt('copyright')}>
          <Input
            id={`${fieldPrefix}tour-copyright`}
            name={`${fieldPrefix}copyright`}
            maxLength={250}
            defaultValue={existing?.copyright ?? undefined}
          />
        </StudioField>
      </fieldset>
    </StudioDetailCard>
  );
}

const publicLibraryImages = (items: Awaited<ReturnType<typeof listHostMediaAssets>>) =>
  items.flatMap((item) => {
    const url = getHostMediaAssetPersistentUrl(item);
    return item.visibility === 'public' &&
      item.mimeType?.startsWith('image/') &&
      url?.startsWith('https://')
      ? [{ name: readHostMediaAssetFileName(item) ?? item.id, url }]
      : [];
  });

function TourImageLibrary({
  pt,
  instanceId,
  fieldId,
  image,
  disabled,
  onSelect,
}: {
  pt: Translate;
  instanceId?: string;
  fieldId: string;
  image: string;
  disabled: boolean;
  onSelect: (url: string) => void;
}) {
  const [library, setLibrary] = useState<readonly { name: string; url: string }[] | null>(null);
  const [libraryState, setLibraryState] = useState<'loading' | 'error' | null>(null);
  const selectedImage = library?.find(({ url }) => url === image);
  const loadLibrary = async () => {
    setLibraryState('loading');
    try {
      const items = await listHostMediaAssets({
        fetch: globalThis.fetch.bind(globalThis),
        instanceId,
        visibility: 'public',
      });
      setLibrary(publicLibraryImages(items));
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
        disabled={disabled || libraryState === 'loading'}
        onClick={() => void loadLibrary()}
      >
        {pt('mediaLibrary')}
      </Button>
      {libraryState === 'loading' ? <p role="status">{pt('mediaLoading')}</p> : null}
      {libraryState === 'error' ? <p role="alert">{pt('mediaError')}</p> : null}
      {library?.length === 0 ? <p>{pt('mediaEmpty')}</p> : null}
      {library && library.length > 0 ? (
        <SearchableSelect
          id={fieldId}
          label={pt('chooseLibraryImage')}
          value={selectedImage?.url ?? ''}
          disabled={disabled}
          placeholder={pt('chooseLibraryImage')}
          searchPlaceholder={pt('searchLibraryImages')}
          emptyText={pt('noLibraryImagesFound')}
          clearLabel={selectedImage ? pt('clearLibraryImage') : undefined}
          describedBy={selectedImage ? `${fieldId}-selection` : undefined}
          options={library.map(({ url, name }) => ({ value: url, label: name }))}
          onValueChange={onSelect}
        />
      ) : null}
      {selectedImage ? (
        <span id={`${fieldId}-selection`} className="sr-only">
          {selectedImage.name}
        </span>
      ) : null}
    </>
  );
}
