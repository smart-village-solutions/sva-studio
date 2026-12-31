import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http, studioMswServer } from 'tooling-testing/msw';
import {
  publishSessionAccessSnapshot,
  registerPluginTranslationResolver,
  resetSessionAccessSnapshot,
} from '@sva/plugin-sdk';
import type { CatalogEditorData } from '@sva/plugin-sdk/app-translations';
import manifest from '../tests/fixtures/catalog-demo.json';
import { CatalogsPage } from './catalog.page.js';
import { germanTranslations } from './descriptor.de.js';

const endpoint = '*/api/v1/iam/app-translations';
const scope = { kind: 'municipal' as const, instanceId: 'town', organizationId: 'org' };
const contractId = manifest.contractId;
const setup = { ready: true, reason: 'ready', selectedLocales: ['en'] };
const locales = ['de', 'en'];
const text = (value: string) => ({
  value,
  origin: 'default' as const,
  sourceDigest: '',
  confirmedSourceDigest: null,
});
const draft = (revision: string, supportedLocales: string[]): CatalogEditorData['draft'] => ({
  id: 'draft',
  scope,
  manifest: manifest as CatalogEditorData['draft']['manifest'],
  manifestId: 'manifest',
  draftRevision: revision,
  supportedLocales,
  valuesByLocale: {},
  baseReleaseId: null,
});
const forbidden = () => HttpResponse.json({ error: 'catalog_forbidden' }, { status: 403 });

beforeAll(() => studioMswServer.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
  publishSessionAccessSnapshot({
    isResolved: true,
    permissionActions: [
      'app-texts.catalog.read',
      'app-texts.catalog.write',
      'app-translations.catalog.read',
      'app-translations.catalog.publish',
    ],
    roles: [],
    assignedModules: ['app', 'app-translations'],
  });
  registerPluginTranslationResolver((key, variables) => {
    const value = key
      .split('.')
      .reduce<unknown>(
        (current, part) =>
          current && typeof current === 'object'
            ? (current as Record<string, unknown>)[part]
            : undefined,
        germanTranslations
      );
    return typeof value === 'string'
      ? value.replace(/{{(\w+)}}/g, (token, variable) => String(variables?.[variable] ?? token))
      : key;
  });
});
afterEach(() => {
  cleanup();
  studioMswServer.resetHandlers();
  resetSessionAccessSnapshot();
});
afterAll(() => studioMswServer.close());

describe('app texts over HTTP', () => {
  it.each(['initial read', 'after saving', 'refresh unavailable'] as const)(
    'keeps the German path independent of translation reads (%s)',
    async (failure) => {
      let acceptedWrites = 0;
      let savedText = 'Willkommen';
      const paths: string[] = [];
      studioMswServer.use(
        http.get(endpoint, ({ request }) => {
          const operation = new URL(request.url).searchParams.get('operation');
          const source = request.headers.get('X-SVA-Catalog-Mode') === 'source';
          paths.push(`${operation}:${source ? 'source' : 'translations'}`);
          if (operation === 'translationStatus') return HttpResponse.json({ data: null });
          if (operation === 'overview')
            return HttpResponse.json({
              data: {
                scope,
                catalogs: [{ contractId }],
                releases: [],
                bases: [],
                ...(source ? {} : { setup }),
              },
            });
          if (operation !== 'read') return HttpResponse.json({}, { status: 400 });
          if (
            (!source && (failure === 'initial read' || acceptedWrites > 0)) ||
            (source && failure === 'refresh unavailable' && acceptedWrites > 0)
          )
            return forbidden();
          return HttpResponse.json({
            data: {
              draft: draft(String(acceptedWrites + 1), source ? ['de'] : locales),
              values: { de: { title: text(savedText) } },
              baseCatalogs: {},
            },
          });
        }),
        http.post(endpoint, async ({ request }) => {
          const operation = (await request.json()) as {
            operation: string;
            locale: string;
            value: string;
            expectedRevision: string;
          };
          expect(request.headers.get('X-SVA-Catalog-Mode')).toBe('source');
          expect(operation).toMatchObject({
            operation: 'edit',
            locale: 'de',
            expectedRevision: '1',
          });
          acceptedWrites += 1;
          savedText = operation.value;
          return HttpResponse.json({ data: draft('2', ['de']) });
        })
      );

      render(<CatalogsPage sourceOnly={false} canReadSource />);
      const input = await screen.findByRole('textbox');
      await waitFor(() => expect(input).toHaveProperty('value', 'Willkommen'));
      if (failure === 'initial read') {
        expect(paths).toContain('read:translations');
        expect(paths).toContain('read:source');
        expect(screen.queryByRole('combobox', { name: 'Sprache der App-Texte' })).toBeNull();
      }
      fireEvent.change(input, { target: { value: 'Kontakt zum Rathaus' } });
      fireEvent.click(screen.getByRole('button', { name: 'Entwurf speichern' }));
      await screen.findByText('Entwurf in Studio gespeichert. Noch nicht an Apps ausgeliefert.');

      if (failure === 'refresh unavailable') {
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Neu laden' })).toHaveProperty('disabled', false);
      } else {
        await waitFor(() =>
          expect(screen.getByRole('textbox')).toHaveProperty('value', 'Kontakt zum Rathaus')
        );
        expect(screen.queryByRole('alert')).toBeNull();
      }
      expect(paths).toContain('read:source');
      expect(screen.queryByText(/^Ungespeicherte Eingabe\./)).toBeNull();
      expect(acceptedWrites).toBe(1);
    }
  );

  it('uses the draft setup when it is newer than the overview', async () => {
    studioMswServer.use(
      http.get(endpoint, ({ request }) => {
        const operation = new URL(request.url).searchParams.get('operation');
        if (operation === 'translationStatus') return HttpResponse.json({ data: null });
        return HttpResponse.json({
          data:
            operation === 'overview'
              ? { scope, catalogs: [{ contractId }], releases: [], bases: [], setup }
              : {
                  draft: draft('1', locales),
                  values: { de: { title: text('Willkommen') } },
                  baseCatalogs: {},
                  setup: { ...setup, ready: false, reason: 'disabled' },
                },
        });
      })
    );
    render(<CatalogsPage sourceOnly={false} canReadSource />);
    expect(await screen.findByRole('textbox')).toHaveProperty('disabled', false);
    expect(screen.queryByRole('combobox', { name: 'Sprache der App-Texte' })).toBeNull();
    expect(screen.getByText('Weitere App-Sprachen müssen erst eingerichtet werden.')).toBeTruthy();
  });

  it('fetches previews per opened language and shows which version can be released', async () => {
    const current = {
      id: 'bilingual',
      contractId,
      supportedLocales: locales,
      catalogSetRevision: '2',
      draftRevision: '1',
    };
    const previous = {
      ...current,
      id: 'german',
      supportedLocales: ['de'],
      catalogSetRevision: '1',
    };
    const requested: string[] = [];
    studioMswServer.use(
      http.get(endpoint, ({ request }) => {
        const query = new URL(request.url).searchParams;
        if (query.get('operation') === 'overview')
          return HttpResponse.json({
            data: {
              scope,
              catalogs: [],
              releases: [current, previous],
              bases: [],
              setup,
              allowedLocales: locales,
            },
          });
        const locale = query.get('previewLocale');
        if (query.get('operation') !== 'readRelease' || !locale)
          return HttpResponse.json({}, { status: 400 });
        requested.push(locale);
        const values =
          locale === 'de'
            ? {
                welcome: 'Willkommen',
                ...Object.fromEntries(
                  Array.from({ length: 100 }, (_, index) => [`key${index}`, `Text ${index}`])
                ),
              }
            : { welcome: 'Welcome' };
        return HttpResponse.json({ data: { catalogs: { [locale]: { values } } } });
      })
    );
    render(<CatalogsPage sourceOnly={false} canReadSource />);

    const summary = await screen.findByText(`Textstand ansehen ${contractId} / 2`);
    expect(requested).toEqual([]);
    fireEvent.click(summary.closest('summary')!);
    const panel = within(summary.closest('details')!);
    const preview = within(await panel.findByRole('region', { name: 'Textstand ansehen / 2' }));
    const releaseButton = panel.getByRole('button', { name: 'Für die App freigeben' });
    expect(releaseButton).toHaveProperty('disabled', true);
    expect(panel.getByText('Dieser Textstand enthält Deutsch, Englisch.')).toBeTruthy();
    expect(requested).toEqual([]);
    fireEvent.click(preview.getByText('Deutsch', { exact: true }));
    await preview.findByText('Willkommen');
    expect(requested).toEqual(['de']);
    expect(preview.getAllByRole('listitem')).toHaveLength(100);
    expect(preview.queryByText('Welcome')).toBeNull();
    expect(releaseButton).toHaveProperty('disabled', false);
    fireEvent.click(preview.getByText('Englisch', { exact: true }));
    await preview.findByText('Welcome');
    expect(requested).toEqual(['de', 'en']);
    const german = screen.getByText(`Textstand ansehen ${contractId} / 1`).closest('summary')!;
    fireEvent.click(german);
    const historical = within(german.closest('details')!);
    await historical.findByRole('region', { name: 'Textstand ansehen / 1' });
    expect(historical.queryByRole('button', { name: 'Für die App freigeben' })).toBeNull();
  });
});
