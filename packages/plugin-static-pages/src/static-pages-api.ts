import type { usePluginTranslation } from '@sva/plugin-sdk';
import { compareStaticPageVersions } from '@sva/plugin-sdk';
import { notifyStudioTableDataChanged } from '@sva/plugin-sdk/studio-table-events';

export type Variant = {
  id: string;
  name: string;
  version: string | null;
  updatedAt: string | null;
  createdAt: string | null;
  ownerDisplayName?: string | null;
  canDelete?: boolean;
};
type Principal = { type: 'account' | 'organization'; id: string };
export type Detail = Variant & {
  content: string;
  fingerprint: string;
  canUpdate: boolean;
  canCopy: boolean;
  canTransfer: boolean;
  variants: Variant[];
  owner: Principal | null;
  ownerDisplayName: string | null;
  historyId: string | null;
  scopeKey: string;
};
export type Result =
  | {
      status: 'saved';
      page: Variant & { content: string; fingerprint: string };
      reconciliationRequired?: boolean;
    }
  | { status: 'deleted' | 'transferred'; reconciliationRequired?: boolean }
  | { status: 'conflict' | 'missing' | 'unsupported' | 'unconfirmed' };
export type Translator = ReturnType<typeof usePluginTranslation>;
export type VersionFilter = 'all' | 'standard' | 'versioned';

class StaticPageHttpError extends Error {
  constructor(readonly status: number) {
    super('static_pages_request_failed');
  }
}

const confirmedRejections = new Map<number, string>([
  [400, 'invalid'],
  [401, 'denied'],
  [403, 'denied'],
  [404, 'missing'],
  [405, 'invalid'],
  [409, 'conflict'],
  [422, 'invalid'],
]);

export function writeFailureStatus(error: unknown): string {
  return error instanceof StaticPageHttpError
    ? (confirmedRejections.get(error.status) ?? 'unconfirmed')
    : 'unconfirmed';
}

export const request = async <T>(
  path = '',
  options?: { method?: string; body?: unknown; signal?: AbortSignal }
): Promise<T> => {
  const response = await fetch('/api/v1/mainserver/static-pages' + path, {
    signal: options?.signal,
    method: options?.method,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(options?.method
        ? { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
        : {}),
    },
    ...(options?.method ? { body: JSON.stringify(options.body) } : {}),
  });
  if (!response.ok) throw new StaticPageHttpError(response.status);
  const { data } = (await response.json()) as { data: T };
  if (isConfirmedMutation(options?.method, data)) {
    notifyStudioTableDataChanged('contents', options?.method === 'DELETE');
    notifyStudioTableDataChanged('static-pages', options?.method === 'DELETE');
  }
  return data;
};

function isConfirmedMutation(method: string | undefined, data: unknown): boolean {
  if (!method || !data || typeof data !== 'object' || !('status' in data)) return false;
  return data.status === 'saved' || data.status === 'deleted' || data.status === 'transferred';
}

export const list = (signal?: AbortSignal) => request<Variant[]>('', { signal });
export const byId = (id: string, signal?: AbortSignal) =>
  request<Detail>('/' + encodeURIComponent(id), { signal });
export const versionLabel = (version: string | null, pt: Translator) =>
  version ?? pt('variants.standard');

export const byNewestVersion = compareStaticPageVersions;

export const normalizeKey = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/[-_]+/g, '-')
    .replace(/^-|-$/g, '');
