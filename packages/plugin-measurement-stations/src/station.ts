import {
  saveContentWithHostMediaReferences,
  requestMainserverJson,
  notifyStudioTableDataChanged,
} from '@sva/plugin-sdk';
import { z } from 'zod';
import { contentType } from './descriptor.js';

import { site } from './measurements.js';
export { site };
const response = z.object({
  data: z.object({
    id: z.string().uuid(),
    contentType: z.literal(contentType),
    title: z.string(),
    payload: site,
    currentRevisionRef: z.string().min(1),
    access: z.object({ canUpdate: z.boolean() }),
  }),
});
export type Station = z.infer<typeof response>['data'];
export const editorialDefaults = {
  usage: '',
  vegetation: '',
  guidance: '',
  photo: '',
  photoAlt: '',
  sensor: '',
  installation: '',
  maintenance: '',
  operation: '',
};
export const empty = {
  ...editorialDefaults,
  name: '',
  description: '',
  network: '',
  latitude: '',
  longitude: '',
};
export function draft(record?: Station) {
  return record
    ? {
        ...editorialDefaults,
        name: record.title,
        ...record.payload,
        latitude: String(record.payload.latitude),
        longitude: String(record.payload.longitude),
      }
    : empty;
}
export const coordinate = z
  .string()
  .trim()
  .regex(/^[+-]?\d+(?:[.,]\d+)?$/)
  .transform((v) => Number(v.replace(',', '.')));
export function parseDraft(input: typeof empty) {
  const { name, longitude, latitude, ...rest } = input;
  return {
    title: z.string().trim().min(1).max(255).parse(name),
    payload: site.parse({
      ...Object.fromEntries(
        Object.entries(rest).filter(([k, v]) => v || !(k in editorialDefaults))
      ),
      latitude: coordinate.parse(latitude),
      longitude: coordinate.parse(longitude),
    }),
  };
}
const url = '/api/v1/iam/contents';
export async function loadStation(id: string, signal: AbortSignal) {
  const record = response.parse(
    await requestMainserverJson({ url: url + '/' + z.string().uuid().parse(id), init: { signal } })
  ).data;
  if (record.id !== id) throw new Error('station_mismatch');
  return record;
}
export async function saveStation(input: typeof empty, key: string, record?: Station) {
  const data = parseDraft(input);
  const saveContent = () => persist(data, key, record);
  const photo = data.payload.photo;
  if (
    photo === record?.payload.photo ||
    (!photo?.includes('.') && !record?.payload.photo?.includes('.'))
  )
    return { status: 'complete' as const, saved: await saveContent() };
  return saveContentWithHostMediaReferences<Station>({
    fetch,
    saveContent,
    targetType: contentType,
    getTargetId: (saved) => saved.id,
    references: photo?.includes('.')
      ? [{ assetId: photo.split('.')[0], role: 'image', sortOrder: 0 }]
      : [],
  });
}
async function persist(data: ReturnType<typeof parseDraft>, key: string, record?: Station) {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  });
  if (record) headers.set('If-Match', '"' + record.currentRevisionRef + '"');
  else headers.set('Idempotency-Key', key);
  const result = response.parse(
    await requestMainserverJson({
      url: record ? url + '/' + record.id : url,
      init: {
        method: record ? 'PATCH' : 'POST',
        headers,
        body: JSON.stringify(record ? data : { ...data, contentType, status: 'draft' }),
      },
    })
  ).data;
  notifyStudioTableDataChanged('contents');
  return result;
}
