import { fetchPublicHttps } from '@sva/server-runtime';
import { getNodeValue } from 'jsonc-parser';

import {
  appConfigurationRegister as register,
  type AppConfigurationField,
} from '../app-configuration-register.js';
import { nodeAt } from './app-configuration-json.js';

/** Address and key of the water temperature service as stored in `raw`. Server-side only. */
export const readWaterTemperatureTarget = (raw: string) => {
  const value = (field: AppConfigurationField) => {
    const node = nodeAt(raw, register[field].path);
    const stored: unknown = node ? getNodeValue(node) : undefined;
    return typeof stored === 'string' && stored !== '' ? stored : undefined;
  };
  return { url: value('waterTemperatureUrl'), secret: value('waterTemperatureSecret') };
};

const timeoutMs = 5_000;

const reachable = async (url: string, secret: string | undefined) => {
  try {
    const response = await fetchPublicHttps(url, {
      method: 'GET',
      // Like the app: the key goes unchanged as Authorization header, and only when it is set.
      ...(secret !== undefined && { headers: { Authorization: secret } }),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    // Only the status matters; the body is discarded unread.
    await response.body?.cancel().catch(() => undefined);
    // The app accepts nothing but 200, so the check does neither.
    return response.status === 200;
  } catch {
    return false;
  }
};

/**
 * Checks the water temperature service before a write that changes its address or key while an
 * address remains set (weather, decision 16 and 22). Every failure is reported alike.
 */
export const verifyWaterTemperatureChange = async (before: string, after: string) => {
  const previous = readWaterTemperatureTarget(before);
  const next = readWaterTemperatureTarget(after);
  if (!next.url || (previous.url === next.url && previous.secret === next.secret)) return true;
  return reachable(next.url, next.secret);
};
