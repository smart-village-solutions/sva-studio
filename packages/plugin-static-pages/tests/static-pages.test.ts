import { describe, expect, it } from 'vitest';
import { byNewestVersion, normalizeKey, type Variant } from '../src/static-pages-api.js';
import { pluginStaticPages } from '../src/descriptor.js';
import { pluginViewBindings } from '../src/index.js';
import manifest from '../plugin.manifest.json';

const variant = (id: string, version: string | null): Variant => ({
  id,
  name: 'mitmachen',
  version,
  createdAt: null,
  updatedAt: null,
});

describe('static pages plugin', () => {
  it('uses the standard content actions and Studio history', () => {
    expect(manifest.pluginId).toBe(pluginStaticPages.id);
    expect(pluginViewBindings.map(({ bindingKey }) => bindingKey)).toEqual([
      'staticPagesList',
      'staticPagesDetail',
      'staticPagesCreate',
    ]);
    expect(pluginStaticPages.permissions?.map((permission) => permission.id)).toEqual([
      'static-pages.read',
      'static-pages.create',
      'static-pages.update',
      'static-pages.delete',
    ]);
    expect(pluginStaticPages).toMatchObject({
      contentHistory: { mode: 'host', coverage: 'studio_mutations' },
    });
  });

  it('selects by numeric version with the unversioned variant before unsupported labels', () => {
    const rows = [
      variant('3', '5.2'),
      variant('2', null),
      variant('4', '5.10'),
      variant('1', 'legacy'),
    ];
    expect(rows.sort(byNewestVersion).map((row) => row.id)).toEqual(['4', '3', '2', '1']);
  });

  it('normalizes a new key explicitly before submission', () => {
    expect(normalizeKey('  Grüße aus Köln / Für alle ')).toBe('gruesse-aus-koeln-fuer-alle');
  });
});
