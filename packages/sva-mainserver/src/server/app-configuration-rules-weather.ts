import { appConfigurationTarget, sameProjection } from '../app-configuration-register.js';
import type { ModuleRules, Rule } from './app-configuration-rules-types.js';
import { verifyWaterTemperatureChange } from './app-configuration-water-temperature.js';

/** A key stored for one address never goes to another one (weather, decision 16 and 19). */
const addressNeedsNewSecret: Rule = (effective, { current }) => {
  const url = effective.waterTemperatureUrl;
  if (!url || 'remove' in url) return [];
  if (
    sameProjection(current.waterTemperatureUrl, appConfigurationTarget('waterTemperatureUrl', url))
  )
    return [];
  if (current.waterTemperatureSecret?.state !== 'set' || effective.waterTemperatureSecret)
    return [];
  return [{ field: 'waterTemperatureSecret', code: 'addressNeedsNewSecret' }];
};

/**
 * A new key was entered for the loaded address; when another writer changed the address since,
 * the key never goes to it (weather, decision 27).
 */
const addressChanged: Rule = (effective, { current, input }) => {
  const secret = effective.waterTemperatureSecret;
  if (!secret || !('set' in secret) || effective.waterTemperatureUrl) return [];
  if (sameProjection(current.waterTemperatureUrl, input.baseline.waterTemperatureUrl)) return [];
  return [{ field: 'waterTemperatureSecret', code: 'addressChanged' }];
};

/**
 * An unreadable stored key is never written, also not removed with its address; so the address
 * stays as it is until the key is fixed in the Mainserver (weather, decision 31).
 */
const secretUnreadable: Rule = (effective, { current }) => {
  const url = effective.waterTemperatureUrl;
  if (
    !url ||
    sameProjection(current.waterTemperatureUrl, appConfigurationTarget('waterTemperatureUrl', url))
  )
    return [];
  return current.waterTemperatureSecret?.state === 'unsupported'
    ? [{ field: 'waterTemperatureSecret', code: 'secretUnreadable' }]
    : [];
};

export const weatherRules: ModuleRules = {
  // Clearing the address removes the key in the same reconciliation, also a stored "" or null
  // and a new key sent with it (weather, decisions 16 and 22).
  expand: (effective) => {
    const url = effective.waterTemperatureUrl;
    return url && 'remove' in url
      ? { ...effective, waterTemperatureSecret: { remove: true } }
      : effective;
  },
  rules: [secretUnreadable, addressNeedsNewSecret, addressChanged],
  verify: verifyWaterTemperatureChange,
};
