import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchPublicHttps = vi.hoisted(() => vi.fn());
vi.mock('@sva/server-runtime', () => ({ fetchPublicHttps }));

import { verifyWaterTemperatureChange } from './app-configuration-water-temperature.js';

const config = (url?: string, secret?: string) =>
  JSON.stringify({
    settings: {
      weather: { showAlerts: true },
      waterTemperature: { ...(url && { serverUrl: url }), ...(secret && { authSecret: secret }) },
    },
  });
const before = config('https://water.example/api', 'old-key');

describe('verifyWaterTemperatureChange', () => {
  beforeEach(() => {
    fetchPublicHttps.mockReset();
  });

  it('does not call the service when address and key are unchanged', async () => {
    const alertsOnly = before.replace('"showAlerts":true', '"showAlerts":false');
    await expect(verifyWaterTemperatureChange(before, alertsOnly)).resolves.toBe(true);
    expect(fetchPublicHttps).not.toHaveBeenCalled();
  });

  it('does not call the service once the address is removed', async () => {
    await expect(verifyWaterTemperatureChange(before, config())).resolves.toBe(true);
    expect(fetchPublicHttps).not.toHaveBeenCalled();
  });

  it('sends the new key as Authorization header without following redirects', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    fetchPublicHttps.mockResolvedValue({ ok: true, status: 200, body: { cancel } });
    const after = config('https://water.example/v2', 'new-key');
    await expect(verifyWaterTemperatureChange(before, after)).resolves.toBe(true);
    expect(fetchPublicHttps).toHaveBeenCalledWith('https://water.example/v2', {
      method: 'GET',
      headers: { Authorization: 'new-key' },
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });
    expect(cancel).toHaveBeenCalled();
  });

  it.each([
    ['an unauthorized answer', { ok: false, status: 401, body: null }],
    ['a forbidden answer', { ok: false, status: 403, body: null }],
    ['a successful answer other than 200', { ok: true, status: 204, body: null }],
    ['a rejected target', new Error('public_https_target_rejected')],
    ['a redirect', new TypeError('fetch failed: redirect')],
    ['a timeout', new DOMException('timeout', 'TimeoutError')],
  ])('reports %s as a failed check', async (_case, answer) => {
    if (answer instanceof Error) fetchPublicHttps.mockRejectedValue(answer);
    else fetchPublicHttps.mockResolvedValue(answer);
    await expect(
      verifyWaterTemperatureChange(before, config('https://water.example/api', 'new-key'))
    ).resolves.toBe(false);
  });

  it('checks an address without a key without Authorization header', async () => {
    fetchPublicHttps.mockResolvedValue({ ok: true, status: 200, body: null });
    await expect(
      verifyWaterTemperatureChange(config(), config('https://water.example/api'))
    ).resolves.toBe(true);
    expect(fetchPublicHttps).toHaveBeenCalledWith('https://water.example/api', {
      method: 'GET',
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });
  });

  it('checks the remaining address without key once the key is removed', async () => {
    fetchPublicHttps.mockResolvedValue({ ok: true, status: 200, body: null });
    await expect(
      verifyWaterTemperatureChange(before, config('https://water.example/api'))
    ).resolves.toBe(true);
    expect(fetchPublicHttps.mock.calls[0]?.[1]).not.toHaveProperty('headers');
  });
});
