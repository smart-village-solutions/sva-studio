import React from 'react';
import { getHostMediaDelivery } from '@sva/plugin-sdk';
import {
  ContentMediaPickerOverlay,
  ContentMediaUsageBlock,
  createContentMediaUsageLabels,
  useContentMediaPicker,
} from '@sva/studio-ui-react';
import type { EditorState } from './editor-state.js';
import { useStationMap } from './network.js';

function usePreview(photo: string, canRead: boolean) {
  const legacy = Boolean(photo) && !photo.includes('.');
  const { data } = useStationMap(legacy);
  const [preview, setPreview] = React.useState<{ key: string; url: string }>();
  React.useEffect(() => {
    if (!photo || legacy || !canRead) return;
    let active = true;
    void getHostMediaDelivery({ fetch, assetId: photo.split('.')[0] })
      .then((delivery) => {
        if (active && delivery.isPublicUrl && delivery.deliveryUrl?.startsWith('https://'))
          setPreview({ key: photo, url: delivery.deliveryUrl });
      })
      .catch(() => {
        if (active) setPreview(undefined);
      });
    return () => {
      active = false;
    };
  }, [photo, legacy, canRead]);
  if (legacy && data) return new URL('/img/station-' + photo + '.jpg', data.url).href;
  return canRead && preview?.key === photo ? preview.url : '';
}

export function StationPhoto({ editor }: { editor: EditorState }) {
  const { form, pt, permissionActions, writable, busy, open, guard, feedback, setForm } = editor;
  const { photo, photoAlt } = form;
  const disabled = !writable || busy || Boolean(open);
  const preview = usePreview(photo, permissionActions.includes('media.read'));
  const update = (key: string, alt: string) => {
    setForm((old) => ({ ...old, photo: key, photoAlt: alt }));
    guard.markChanged();
    feedback.markDirty();
  };
  const media = useContentMediaPicker({
    canEditContent: !disabled,
    permissionActions: permissionActions.filter(
      (action) => action === 'media.read' || action === 'media.reference.manage'
    ),
    imagesOnly: true,
    onSelect: ({ id, mimeType, metadata }) => {
      if (id && mimeType && !disabled)
        update(
          id + '.' + (mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1]),
          metadata.altText ?? ''
        );
    },
  });
  const labels = createContentMediaUsageLabels(pt);
  return (
    <>
      <ContentMediaUsageBlock
        supportedFields={{ url: false, altText: true, altTextMaxLength: 180 }}
        disabled={!media.capabilities.canSelect}
        labels={{
          ...labels,
          states: {
            ...labels.states,
            manual: photo.includes('.') ? labels.states.linked : labels.states.manual,
          },
          title: pt('photo'),
          description: pt('photoHint'),
          empty: pt('none'),
          fields: { ...labels.fields, altText: pt('photoAlt') },
        }}
        usages={
          photo
            ? [
                {
                  uiId: 'station-photo',
                  persistentUrl: preview,
                  altText: photoAlt,
                  caption: '',
                  credit: '',
                  role: 'image',
                  sortOrder: 0,
                },
              ]
            : []
        }
        onChange={([usage]) => update(usage ? photo : '', usage?.altText ?? '')}
        onOpenLibrary={media.picker.openLibrary}
        onAddManual={media.picker.openLibrary}
      />
      <ContentMediaPickerOverlay media={media} translate={pt} />
    </>
  );
}
