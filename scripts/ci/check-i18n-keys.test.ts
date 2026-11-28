import { describe, expect, it } from 'vitest';
import catalog from '../../apps/sva-studio-react/plugin-catalog.json';

import {
  collectAvailableKeys,
  collectTranslationKeysFromSource,
  loadWorkspaceDescriptors,
  resolveTranslationSources,
} from './check-i18n-keys.ts';

describe('check-i18n-keys', () => {
  it('scans app and plugin ui source roots', () => {
    const roots = resolveTranslationSources(catalog).map(({ relativeRoot }) => relativeRoot);
    expect(roots).toContain('apps/sva-studio-react/src');
    expect(roots).toContain('packages/plugin-search/src');
    expect(roots).toContain('packages/plugin-generic-items/src');
    expect(roots).toContain('packages/plugin-cockpit-cards/src');
    expect(roots).toContain('packages/plugin-surveys/src');
    expect(roots).toContain('packages/plugin-waste-management/src');
  });

  it('reads plugin translation keys from Node-safe source descriptors', async () => {
    const keys = collectAvailableKeys(await loadWorkspaceDescriptors());

    expect(keys.has('news.navigation.title')).toBe(true);
    expect(keys.has('search.title')).toBe(true);
    expect(keys.has('events.navigation.title')).toBe(true);
    expect(keys.has('genericItems.editor.createTitle')).toBe(true);
    expect(keys.has('cockpit-cards.editor.createTitle')).toBe(true);
    expect(keys.has('poi.navigation.title')).toBe(true);
    expect(keys.has('surveys.pages.createTitle')).toBe(true);
    expect(keys.has('vouchers.editor.create')).toBe(true);
    expect(keys.has('vouchers.editor.edit')).toBe(true);
    expect(keys.has('wasteManagement.page.title')).toBe(true);
  });

  it('derives new Workspace paths and retains legacy namespaces without scanning installed packages', () => {
    const sources = resolveTranslationSources([
      {
        pluginId: 'new-plugin',
        sourceType: 'workspace',
        sourceRef: 'packages/plugin-new',
        enabled: true,
      },
      {
        pluginId: 'calendar',
        sourceType: 'installed-distribution',
        sourceRef: 'calendar',
        distribution: 'studio',
        enabled: true,
      },
      ...catalog,
    ]);

    expect(
      sources.find(({ relativeRoot }) => relativeRoot === 'packages/plugin-new/src')
    ).toMatchObject({ namespace: 'new-plugin' });
    expect(sources).not.toContainEqual(expect.objectContaining({ relativeRoot: 'calendar/src' }));
    for (const namespace of ['appTranslations.ui', 'genericItems', 'wasteManagement']) {
      expect(sources).toContainEqual(expect.objectContaining({ namespace }));
    }
  });

  it('detects collisions between plugin resources and between plugin and host resources', () => {
    const sample = {
      id: 'sample-plugin',
      displayName: 'Sample',
      translations: { de: { sample: { title: 'Probe' } } },
    };

    expect(() => collectAvailableKeys([sample, sample])).toThrow(
      'duplicate_plugin_translation_key:de:sample.title'
    );
    const collision = { ...sample, translations: { de: { shared: { select: { options: 'Probe' } } } } };
    expect(() => collectAvailableKeys([collision])).toThrow(
      'duplicate_i18n_key:de:shared.select.options'
    );
  });

  it('checks voucher-relative t() calls and skips concatenated and template-generated keys', () => {
    const options = { namespace: 'vouchers', relativeT: true };
    const keys = collectTranslationKeysFromSource(
      "state.t('messages.saved'); pt('fields.media', values); pt('states.' + status); pt(`errors.${code}`);",
      options
    );
    expect([...keys]).toEqual(['vouchers.messages.saved', 'vouchers.fields.media']);
    expect(collectAvailableKeys([]).has('vouchers.messages.saved')).toBe(false);
  });

  it('extracts keys from both t(...) and pt(...) usage', () => {
    const keys = collectTranslationKeysFromSource(`
      const title = t('navigation.dashboard');
      const pluginTitle = pt('page.title');
      const duplicate = pt("page.title");
    `);

    expect([...keys]).toEqual(['navigation.dashboard', 'page.title']);
  });

  it('prefixes pt(...) keys with the plugin namespace and ignores dynamic template keys', () => {
    const keys = collectTranslationKeysFromSource(
      `
        const pluginTitle = pt('page.title');
        const validation = pt(\`validation.\${error.message}\`);
        const appTitle = t('navigation.dashboard');
      `,
      { namespace: 'news' }
    );

    expect([...keys]).toEqual(['news.page.title', 'navigation.dashboard']);
  });
});
