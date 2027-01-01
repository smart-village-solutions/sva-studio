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
  expect(validateContentTypePayload(type, {
    ...site, photo: '789e6059-f394-486c-b378-ad1a15bc66e1.jpg', photoAlt: 'Park',
  }).ok).toBe(true);
  expect(validateContentTypePayload(type, {
    ...site, photo: 'park', photoAlt: 'Park', usage: 'RA', operation: 'service',
    maintenance: 'internal', sensor: 'S1', installation: '2026', vegetation: 'Grass', guidance: 'Demo',
  }).ok).toBe(true);
  for (const invalid of [
    { photo: 'park' },
    { photo: '../789e6059-f394-486c-b378-ad1a15bc66e1.jpg', photoAlt:'Park' },
    { photo: '789e6059-f394-486c-b378-ad1a15bc66e1.svg', photoAlt:'Park' },
    { photo: 'https://other.invalid/private', photoAlt: 'Park' },
    { usage: 'unknown' },
    { maintenance: 'x'.repeat(1001) },
    { latitude: 91 },
    { longitude: -181 },
    { network: ' ' },
    { map: true },
    { deviceId: 'foreign' },
  ]) {
    expect(validateContentTypePayload(type, { ...site, ...invalid }).ok).toBe(false);
  }
});
