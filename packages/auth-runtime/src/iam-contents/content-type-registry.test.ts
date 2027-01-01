import { describe, expect, it } from 'vitest';

import { validateContentTypePayload } from './content-type-registry.js';

describe('iam content type registry', () => {
  it('accepts RFC URL schemes case-insensitively when the protocol is HTTPS', () => {
    const result = validateContentTypePayload('news.article', {
      externalUrl: 'HTTPS://example.test/news',
      imageUrl: 'HTTPS://example.test/image.jpg',
    });

    expect(result.ok).toBe(true);
  });

  it('rejects non-HTTPS content URLs', () => {
    const result = validateContentTypePayload('news.article', {
      externalUrl: 'http://example.test/news',
    });

    expect(result).toMatchObject({
      ok: false,
      message: 'Es sind nur HTTPS-URLs erlaubt.',
    });
  });
});

it('accepts municipal location data but rejects device claims and invalid coordinates', () => {
  const type = 'measurement-stations.station';
  const site = { network: 'Pilot', description: '', latitude: 52, longitude: 12 };
  expect(validateContentTypePayload(type, site).ok).toBe(true);
  for (const invalid of [
    { latitude: 91 },
    { longitude: -181 },
    { network: ' ' },
    { map: true },
    { deviceId: 'foreign' },
  ]) {
    expect(validateContentTypePayload(type, { ...site, ...invalid }).ok).toBe(false);
  }
});
