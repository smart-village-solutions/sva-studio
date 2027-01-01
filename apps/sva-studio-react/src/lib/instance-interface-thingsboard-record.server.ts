import type { ExternalInterfaceRecord } from '@sva/core';
import { thingsBoardDraftSchema } from './instance-interface-thingsboard.js';
import { buildSecretCiphertext } from './instance-interface-record-helpers.server.js';
export const protectedDemo = 'https://wasserkarte.smartspeechflow.de';

export function teststadtWaterMap(instance: string) {
  return process.env.SVA_DEPLOYMENT_ENVIRONMENT === 'development' &&
    process.env.SVA_PUBLIC_BASE_URL === 'https://studio-dev.smart-village.app' &&
    instance === 'de-teststadt-dev'
    ? protectedDemo
    : undefined;
}

export function isAllowedThingsBoardOrigin(origin: string, instance: string) {
  if (origin === protectedDemo && process.env.NODE_ENV !== 'development') {
    return origin === teststadtWaterMap(instance);
  }
  if (
    process.env.NODE_ENV === 'development' &&
    ['http://127.0.0.1:18080', 'http://127.0.0.1:18081'].includes(origin)
  )
    return true;
  return origin.startsWith('https://') && origin === process.env.SVA_THINGSBOARD_ORIGIN;
}
export function mapOrigin(instance: string) {
  const pilot = teststadtWaterMap(instance);
  if (pilot) return pilot;
  if (instance !== process.env.SVA_WATER_MAP_INSTANCE_ID) return undefined;
  return process.env.SVA_WATER_MAP_ORIGIN;
}
export function isDemoWriter(instance: string, origin: string) {
  if (!origin || origin !== mapOrigin(instance)) return false;
  if (process.env.NODE_ENV !== 'development') return origin === teststadtWaterMap(instance);
  return (
    origin === 'http://127.0.0.1:18081' ||
    (origin === protectedDemo && process.env.SVA_THINGSBOARD_ORIGIN === origin)
  );
}

export function buildThingsBoardRecord(input: {
  instanceId: string;
  interfaceId: string;
  existing?: ExternalInterfaceRecord | null;
  draft: unknown;
  previousSecrets: Record<string, string>;
  hasDefaultRecord: boolean;
}): ExternalInterfaceRecord {
  const { interfaceId, existing, previousSecrets } = input;
  const { config, enabled, name } = thingsBoardDraftSchema.parse(input.draft);
  const origin = new URL(config.origin).origin;
  if (config.origin !== origin || !isAllowedThingsBoardOrigin(origin, input.instanceId))
    throw new Error('thingsboard_invalid_origin');
  if (input.hasDefaultRecord && !existing) throw new Error('interface_conflict');
  const apiKey =
    config.apiKey || (existing?.baseUrl === origin ? previousSecrets.apiKey : undefined);
  if (!apiKey) throw new Error('thingsboard_key_required');
  const secretConfigCiphertext = buildSecretCiphertext({ interfaceId, secretConfig: { apiKey } });
  if (!secretConfigCiphertext) throw new Error('thingsboard_key_required');
  return {
    id: interfaceId,
    instanceId: input.instanceId,
    typeKey: 'thingsboard',
    ownerKind: 'host',
    ownerId: 'host',
    alias: 'thingsboard',
    displayName: name,
    category: 'api',
    enabled,
    isDefault: true,
    baseUrl: origin,
    publicConfig: { origin },
    secretConfigCiphertext,
    statusCheckKind: 'thingsboard',
    visibleStatus: enabled ? 'unknown' : 'disabled',
  };
}
