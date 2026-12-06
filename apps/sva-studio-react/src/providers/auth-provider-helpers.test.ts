import { describe, expect, it } from 'vitest';

import { resolveReadableMainserverVisibleTypes } from './auth-provider-helpers';

describe('resolveReadableMainserverVisibleTypes', () => {
  it('returns no content types without permissions', () => {
    expect(resolveReadableMainserverVisibleTypes(undefined)).toEqual([]);
    expect(resolveReadableMainserverVisibleTypes([])).toEqual([]);
  });

  it('maps every granted Mainserver read action to its content type', () => {
    expect(
      resolveReadableMainserverVisibleTypes([
        'news.read',
        'jobs.read',
        'vouchers.read',
        'construction-sites.read',
        'static-pages.read',
        'news.update',
        'content.read',
      ])
    ).toEqual([
      'news.article',
      'construction-sites.construction-site',
      'jobs.job',
      'vouchers.voucher',
      'static-pages.page',
    ]);
  });
});
