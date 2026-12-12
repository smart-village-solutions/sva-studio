import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { Client } from 'pg';
const state = vi.hoisted(() => ({
  load: vi.fn(),
  verify: vi.fn(),
  query: vi.fn(),
  translate: vi.fn(),
  ready: vi.fn(),
  rate: vi.fn(),
  loadById: vi.fn(),
  saveCheck: vi.fn(),
  warn: vi.fn(),
  dispatch: new Map<string, string>(),
}));
vi.mock('@sva/data-repositories/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/data-repositories/server')>()),
  loadDefaultExternalInterfaceRecord: state.load,
  loadExternalInterfaceRecordById: state.loadById,
  saveTranslationInterfaceCheck: state.saveCheck,
}));
vi.mock('@sva/server-runtime', async (importOriginal) => {
  const runtime = await importOriginal<typeof import('@sva/server-runtime')>();
  const createSdkLogger: typeof runtime.createSdkLogger = (...args) => {
    const logger = runtime.createSdkLogger(...args);
    return args[0]?.component === 'app-translation-service'
      ? { ...logger, warn: state.warn }
      : logger;
  };
  return {
    ...runtime,
    createSdkLogger,
    fetchPublicHttps: (input: string, init: RequestInit) => fetch(input, init),
  };
});
vi.mock('./iam-account-management/encryption.js', () => ({
  revealField: (ciphertext: string | undefined) =>
    ciphertext === 'ssf-cipher' ? JSON.stringify({ apiKey: 'b'.repeat(64) }) : undefined,
}));
vi.mock('./redis.js', () => ({
  getRedisClient: () => ({
    get: async (key: string) => state.dispatch.get(key) ?? null,
    set: async (key: string, value: string) => {
      if (state.dispatch.has(key)) return null;
      state.dispatch.set(key, value);
      return 'OK';
    },
  }),
}));
vi.mock('./db.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./db.js')>()),
  withIamAppDb: async (work: (client: unknown) => Promise<unknown>) => work({ query: state.query }),
}));
vi.mock('./service-token.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./service-token.js')>()),
  verifyServiceJwt: state.verify,
}));
vi.mock('./shared/rate-limit.js', () => ({ consumeRateLimit: state.rate }));
vi.mock('./app-translations-deepl.js', () => ({
  getDeepLSetupStatus: state.ready,
  translateDeepLValues: state.translate,
}));
import { appTranslationServiceHandler } from './app-translations-service.js';
import {
  checkSsfLanguages,
  translateSsfValues,
  readSsfTranslationConfig,
  verifySsfTranslationLocales,
} from './app-translations-ssf.js';
const binding = {
  issuer: 'https://identity.example/realms/test',
  clientId: 'main-server',
  subject: 'service-subject',
  audience: 'studio',
};
const payload = () => ({
  schemaVersion: 1,
  instanceId: 'de-town',
  requestId: '11111111-1111-4111-8111-111111111111',
  sourceDigest: 'a'.repeat(64),
  profileId: 'news-v1',
  sourceLocale: 'de',
  targetLocale: 'en',
  entries: [
    { key: 'title', text: 'Nachricht', format: 'plain' },
    { key: 'contentBlocks.0.body', text: '<p>Hallo</p>', format: 'html' },
  ],
});
const request = (data = payload(), auth = true) =>
  new Request('https://studio.example/api/v1/app-translations/translate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(auth ? { authorization: 'Bearer test' } : {}),
    },
    body: JSON.stringify(data),
  });
let connection: Record<string, unknown>;
let provider: Record<string, unknown>;
let ssf: Record<string, unknown> | null;
const ssfRecord = () => ({
  id: 'ssf-record',
  typeKey: 'ssf_translation',
  ownerKind: 'host',
  enabled: true,
  lastCheckStatus: 'succeeded',
  secretConfigCiphertext: 'ssf-cipher',
  publicConfig: {
    origin: 'https://ssf-tenant.example',
    revision: '1',
    credentialRevision: '1',
    verifiedCredentialRevision: '1',
    selectedLocales: ['en'],
    availableLanguages: ['en', 'pl'],
  },
});
beforeEach(() => {
  vi.resetAllMocks();
  state.dispatch.clear();
  ssf = null;
  connection = {
    id: 'connection',
    enabled: true,
    updatedAt: '1',
    publicConfig: { translationService: binding },
  };
  provider = {
    id: 'deepl',
    updatedAt: '1',
    publicConfig: {
      revision: '1',
      plan: 'free',
      credentialRevision: '1',
      verifiedCredentialRevision: '1',
      englishVariant: 'en-GB',
      selectedLocales: ['en'],
      availableLanguages: [{ code: 'en-GB', name: 'English', tagHandling: true }],
    },
  };
  state.load.mockImplementation(async (_instance, type) =>
    type === 'sva_mainserver' ? connection : type === 'ssf_translation' ? ssf : provider
  );
  state.verify.mockResolvedValue({ azp: binding.clientId, sub: binding.subject });
  state.query.mockResolvedValue({ rows: [{ generation: '1' }] });
  state.ready.mockReturnValue({ ready: true });
  state.rate.mockReturnValue(null);
  state.translate.mockResolvedValue(['News', '<p>Hello</p>']);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const configureSsfPilot = (instanceId = 'de-town') => {
  vi.stubEnv('SVA_SSF_TRANSLATION_INSTANCE_ID', instanceId);
  vi.stubEnv('SVA_SSF_TRANSLATION_ORIGIN', 'https://ssf.example');
  vi.stubEnv('SVA_SSF_TRANSLATION_API_KEY', 'a'.repeat(64));
  vi.stubEnv('SVA_SSF_TRANSLATION_LOCALES', 'en,pl,ja');
};

describe('SSF pilot configuration and discovery', () => {
  it.each([
    ['SVA_SSF_TRANSLATION_API_KEY', undefined],
    ['SVA_SSF_TRANSLATION_API_KEY', 'short'],
    ['SVA_SSF_TRANSLATION_ORIGIN', 'invalid'],
    ['SVA_SSF_TRANSLATION_ORIGIN', 'http://ssf.example'],
    ['SVA_SSF_TRANSLATION_ORIGIN', 'https://ssf.example/untrusted-path'],
    ['SVA_SSF_TRANSLATION_LOCALES', 'pl,pl'],
    ['SVA_SSF_TRANSLATION_LOCALES', 'de'],
  ])('rejects invalid configured value for %s before dispatch', (name, value) => {
    configureSsfPilot();
    vi.stubEnv(name, value);
    expect(() => readSsfTranslationConfig('de-town')).toThrow(
      'ssf_translation_configuration_invalid'
    );
  });

  it.each([
    { languages: ['de', 'en', 'pl', 'ja'], available: true },
    { languages: ['en', 'pl', 'ja'], available: false },
    { languages: ['de', 'en', 'pl'], available: false },
  ])('checks German and every configured pilot target', async ({ languages, available }) => {
    configureSsfPilot();
    const config = readSsfTranslationConfig('de-town');
    if (!config) throw new Error('expected test configuration');
    const fetchSsf = vi.fn().mockResolvedValue(Response.json({ languages }));
    vi.stubGlobal('fetch', fetchSsf);
    const discovery = verifySsfTranslationLocales(config);
    if (available) {
      await expect(discovery).resolves.toEqual(['en', 'pl', 'ja']);
      expect(fetchSsf).toHaveBeenCalledWith(
        'https://ssf.example/api/v1/languages',
        expect.objectContaining({
          method: 'GET',
          redirect: 'error',
          headers: expect.objectContaining({ 'X-API-Key': config.key }),
        })
      );
    } else {
      await expect(discovery).rejects.toThrow('ssf_translation_languages_unavailable');
    }
  });
});

describe('technical app translation', () => {
  it('checks the saved tenant credential and records only validated targets for its revision', async () => {
    state.loadById.mockResolvedValue(ssfRecord());
    const fetchSsf = vi
      .fn()
      .mockResolvedValue(
        Response.json({ languages: ['de', 'pl', 'ja', 'es', 'pt', 'pt-PT', 'zh', 'unknown'] })
      );
    vi.stubGlobal('fetch', fetchSsf);
    expect(await checkSsfLanguages('de-town', 'ssf-record')).toEqual({ ok: true });
    expect(fetchSsf).toHaveBeenCalledWith(
      'https://ssf-tenant.example/api/v1/languages',
      expect.objectContaining({
        redirect: 'error',
        headers: expect.objectContaining({ 'X-API-Key': 'b'.repeat(64) }),
      })
    );
    expect(state.saveCheck).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-town',
        typeKey: 'ssf_translation',
        expectedRevision: '1',
        languages: ['pl', 'ja', 'es', 'pt', 'zh-Hans'],
      })
    );
  });

  it('keeps generic Chinese for existing selections when refreshing capabilities', async () => {
    const record = ssfRecord();
    state.loadById.mockResolvedValue({
      ...record,
      publicConfig: { ...record.publicConfig, selectedLocales: ['zh'] },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ languages: ['de', 'zh'] })));
    expect(await checkSsfLanguages('de-town', record.id)).toEqual({ ok: true });
    expect(state.saveCheck).toHaveBeenCalledWith(expect.objectContaining({ languages: ['zh'] }));
  });

  it('prefers registered SSF and keeps a failed request from switching to DeepL', async () => {
    ssf = ssfRecord();
    const fetchSsf = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetchSsf);
    expect((await appTranslationServiceHandler(request())).status).toBe(503);
    expect(fetchSsf).toHaveBeenCalledOnce();
    expect(state.translate).not.toHaveBeenCalled();
    expect((await appTranslationServiceHandler(request())).status).toBe(503);
    expect(fetchSsf).toHaveBeenCalledTimes(2);

    ssf = {
      ...ssf,
      publicConfig: {
        ...ssfRecord().publicConfig,
        credentialRevision: '2',
        verifiedCredentialRevision: '2',
      },
    };
    expect((await appTranslationServiceHandler(request())).status).toBe(403);
    expect(fetchSsf).toHaveBeenCalledTimes(2);
    ssf = { ...ssf, enabled: false };
    expect((await appTranslationServiceHandler(request())).status).toBe(403);
    expect(state.translate).not.toHaveBeenCalled();

    expect(
      (
        await appTranslationServiceHandler(
          request({
            ...payload(),
            requestId: '22222222-2222-4222-8222-222222222222',
          })
        )
      ).status
    ).toBe(200);
    expect(state.translate).toHaveBeenCalledOnce();
  });

  it.each([
    { enabled: false },
    { lastCheckStatus: 'failed' },
    { publicConfig: { ...ssfRecord().publicConfig, selectedLocales: ['pl'] } },
  ])('uses DeepL when registered SSF is ineligible (%j)', async (patch) => {
    configureSsfPilot(); // A saved SSF record supersedes legacy pilot configuration.
    ssf = { ...ssfRecord(), ...patch };
    const fetchSsf = vi.fn();
    vi.stubGlobal('fetch', fetchSsf);
    expect((await appTranslationServiceHandler(request())).status).toBe(200);
    expect(state.translate).toHaveBeenCalledOnce();
    expect(fetchSsf).not.toHaveBeenCalled();
  });

  it('reports SSF size and marker failures with SSF error codes', async () => {
    const config = { origin: 'https://ssf.example', key: 'test-key', locales: ['en'] };
    const signal = new AbortController().signal;
    const fetchSsf = vi.fn().mockResolvedValue(
      Response.json({
        source_lang: 'de',
        target_lang: 'en',
        translations: [{ text: 'Hello' }],
      })
    );
    await expect(
      translateSsfValues(config, 'en', ['x'.repeat(5001)], signal, fetchSsf)
    ).rejects.toThrow('ssf_translation_too_large');
    expect(fetchSsf).not.toHaveBeenCalled();
    await expect(
      translateSsfValues(config, 'en', ['Hallo {{name}}'], signal, fetchSsf)
    ).rejects.toThrow('ssf_translation_invalid_response');
    expect(fetchSsf).toHaveBeenCalledOnce();
  });

  it.each([
    ['pt', 'pt', 'Olá'],
    ['zh-Hans', 'zh', '你好'],
  ])('translates the app locale %s using SSF code %s', async (locale, code, greeting) => {
    const config = { origin: 'https://ssf.example', key: 'test-key', locales: [locale] };
    const fetchSsf = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => {
      const body = JSON.parse(String(options?.body)) as { text: string[]; target_lang: string };
      expect(body.target_lang).toBe(code);
      return Response.json({
        source_lang: 'de',
        target_lang: code,
        translations: body.text.map((text) => ({ text: text.replace('Hallo', greeting) })),
      });
    });
    await expect(
      translateSsfValues(config, locale, ['Hallo {{name}}'], AbortSignal.timeout(1000), fetchSsf)
    ).resolves.toEqual([`${greeting} {{name}}`]);
  });

  it('waits for one bounded SSF retry for catalog batches', async () => {
    const config = { origin: 'https://ssf.example', key: 'test-key', locales: ['en'] };
    const fetchSsf = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '1' } }))
      .mockResolvedValueOnce(
        Response.json({
          source_lang: 'de',
          target_lang: 'en',
          translations: [{ text: 'Hello' }],
        })
      );
    await expect(
      translateSsfValues(config, 'en', ['Hallo'], AbortSignal.timeout(5000), fetchSsf, {
        waitForRateLimit: true,
      })
    ).resolves.toEqual(['Hello']);
    expect(fetchSsf).toHaveBeenCalledTimes(2);
  });

  it('dispatches the configured pilot to SSF v1 and restores its HTML markers', async () => {
    configureSsfPilot();
    const fetchSsf = vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body)) as { text: string[] };
      return Response.json({
        source_lang: 'de',
        target_lang: 'en',
        translations: body.text.map((text) => ({
          text: text.replace('Nachricht', 'News').replace('Hallo', 'Hello'),
        })),
      });
    });
    vi.stubGlobal('fetch', fetchSsf);
    const response = await appTranslationServiceHandler(request());
    expect(response.status).toBe(200);
    expect((await response.json()).entries).toEqual([
      { key: 'title', text: 'News', format: 'plain' },
      { key: 'contentBlocks.0.body', text: '<p>Hello</p>', format: 'html' },
    ]);
    expect(fetchSsf).toHaveBeenCalledOnce();
    const [url, options] = fetchSsf.mock.calls[0]!;
    expect(url).toBe('https://ssf.example/api/v1/translate');
    expect(new Headers(options.headers).get('x-api-key')).toBe('a'.repeat(64));
    expect(String(options.body)).toMatch(/SVA[0-9a-f]{32}X1ZHalloSVA[0-9a-f]{32}X2Z/);
    expect(state.translate).not.toHaveBeenCalled();
  });

  it('uses the existing provider for an instance outside the SSF pilot', async () => {
    configureSsfPilot('de-other-town');
    const fetchSsf = vi.fn();
    vi.stubGlobal('fetch', fetchSsf);
    expect((await appTranslationServiceHandler(request())).status).toBe(200);
    expect(state.translate).toHaveBeenCalledOnce();
    expect(fetchSsf).not.toHaveBeenCalled();
  });

  it('splits static content across ordered SSF batches', async () => {
    configureSsfPilot();
    const fetchSsf = vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body)) as { text: string[] };
      return Response.json({
        source_lang: 'de',
        target_lang: 'en',
        translations: body.text.map((text) => ({ text: text.replace('Absatz', 'Paragraph') })),
      });
    });
    vi.stubGlobal('fetch', fetchSsf);
    const paragraphs = Array.from({ length: 11 }, (_, index) => `<p>Absatz ${index}</p>`).join('');
    const response = await appTranslationServiceHandler(
      request({
        ...payload(),
        profileId: 'static-html-v1',
        entries: [{ key: 'content', text: paragraphs, format: 'html' }],
      })
    );
    expect(response.status).toBe(200);
    expect((await response.json()).entries[0].text).toBe(
      paragraphs.replaceAll('Absatz', 'Paragraph')
    );
    expect(
      fetchSsf.mock.calls.map(([, options]) => JSON.parse(String(options.body)).text.length)
    ).toEqual([10, 1]);
  });

  it.each([
    { upstream: 413, status: 502, retryable: false },
    { upstream: 502, status: 503, retryable: true },
    { upstream: 503, status: 503, retryable: true },
  ])(
    'preserves retry semantics for SSF status $upstream',
    async ({ upstream, status, retryable }) => {
      configureSsfPilot();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status: upstream })));
      const response = await appTranslationServiceHandler(request());
      expect(response.status).toBe(status);
      expect((await response.json()).retryable).toBe(retryable);
    }
  );

  it.each(['', ' \n\t'])(
    'rejects empty optional entries before provider work (%j)',
    async (text) => {
      for (const key of [
        'author',
        'keywords',
        'settings.onlySummaryLinkText',
        'contentBlocks.0.title',
        'contentBlocks.0.intro',
        'contentBlocks.0.body',
      ]) {
        const input = payload();
        input.entries = [
          input.entries[0]!,
          { key, text, format: key.endsWith('.body') ? 'html' : 'plain' },
        ];
        expect((await appTranslationServiceHandler(request(input))).status).toBe(400);
        expect(state.translate).not.toHaveBeenCalled();
      }
    }
  );
  it('returns the complete ordered group and correlation without role grants or persistence', async () => {
    const response = await appTranslationServiceHandler(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      requestId: payload().requestId,
      sourceDigest: payload().sourceDigest,
      targetLocale: 'en',
      entries: [
        { key: 'title', format: 'plain', text: 'News' },
        { key: 'contentBlocks.0.body', format: 'html', text: '<p>Hello</p>' },
      ],
    });
    expect(state.query.mock.calls.every(([sql]) => sql.startsWith('SELECT'))).toBe(true);
    expect(state.translate).toHaveBeenCalledTimes(1);
    expect(state.translate).toHaveBeenCalledWith(
      provider,
      'en-GB',
      payload().entries.map((entry) => entry.text),
      expect.any(AbortSignal)
    );
  });
  it.each(['fr', 'pt-PT', 'es'])(
    'translates each profile for selected locale %s',
    async (targetLocale) => {
      Object.assign(provider.publicConfig, {
        selectedLocales: [targetLocale],
        availableLanguages: [{ code: targetLocale, name: targetLocale, tagHandling: true }],
      });
      const news = await appTranslationServiceHandler(request({ ...payload(), targetLocale }));
      expect(news.status).toBe(200);
      expect(await news.json()).toMatchObject({ targetLocale });

      state.translate.mockResolvedValue(['Localized label']);
      const home = await appTranslationServiceHandler(
        request({
          ...payload(),
          targetLocale,
          profileId: 'global-settings-v1',
          requestId: crypto.randomUUID(),
          entries: [{ key: 'label', format: 'plain', text: 'Unsere Termine' }],
        })
      );
      expect(home.status).toBe(200);
      expect(await home.json()).toMatchObject({ targetLocale });
      state.translate.mockResolvedValue([['Localized text']]);
      const page = await appTranslationServiceHandler(
        request({
          ...payload(),
          targetLocale,
          profileId: 'static-html-v1',
          requestId: crypto.randomUUID(),
          entries: [{ key: 'content', format: 'html', text: '<p>Impressum</p>' }],
        })
      );
      expect(page.status).toBe(200);
      expect(await page.json()).toMatchObject({
        profileId: 'static-html-v1',
        targetLocale,
        entries: [{ key: 'content', format: 'html', text: '<p>Localized text</p>' }],
      });
      expect(state.translate.mock.calls.map(([, target]) => target)).toEqual([
        targetLocale,
        targetLocale,
        targetLocale,
      ]);
    }
  );

  it('accepts one plain settings label and rejects arbitrary paths before provider work', async () => {
    const input = {
      ...payload(),
      profileId: 'global-settings-v1',
      entries: [{ key: 'label', format: 'plain', text: 'Unsere Termine' }],
    };
    state.translate.mockResolvedValue(['Our events']);
    const result = await appTranslationServiceHandler(request(input));
    expect(result.status).toBe(200);
    expect((await result.json()).entries).toEqual([
      { key: 'label', format: 'plain', text: 'Our events' },
    ]);
    input.entries[0].key = 'settings.url';
    expect((await appTranslationServiceHandler(request(input))).status).toBe(400);
    expect(state.translate).toHaveBeenCalledTimes(1);
  });

  it('rejects unsafe, oversized or incorrectly structured static HTML before provider work', async () => {
    const content = { key: 'content', format: 'html', text: '<p>Impressum</p>' };
    const malformed = [
      [],
      [content, content],
      [{ ...content, key: 'title' }],
      [{ ...content, format: 'plain' }],
      [{ ...content, text: ' ' }],
      [{ ...content, text: '<p><strong>Impressum</strong></p>' }],
      [{ ...content, text: '<p><img src="https://example.org/pixel">Impressum</p>' }],
      [{ ...content, text: `<p>${'ä'.repeat(45000)}</p>` }],
    ];
    for (const entries of malformed) {
      const input = { ...payload(), profileId: 'static-html-v1', entries };
      expect((await appTranslationServiceHandler(request(input))).status).toBe(400);
    }
    expect(state.translate).not.toHaveBeenCalled();
  });

  it('translates only static HTML text and restores escaped paragraphs in source order', async () => {
    const segments = [
      'Impressum &lt;A&gt; &amp; B',
      ...Array<string>(136).fill('Absatz'),
      'Kontakt',
    ];
    const translations = [
      'Mentions légales <A> & B',
      ...Array<string>(136).fill('Paragraphe'),
      'Contact',
    ];
    state.translate.mockResolvedValue([translations]);
    const response = await appTranslationServiceHandler(
      request({
        ...payload(),
        profileId: 'static-html-v1',
        entries: [
          {
            key: 'content',
            format: 'html',
            text: segments.map((text) => `<p>${text}</p>`).join(''),
          },
        ],
      })
    );
    expect(state.translate.mock.calls[0]?.[2]).toEqual([
      ['Impressum <A> & B', ...segments.slice(1)],
    ]);
    expect(response.status).toBe(200);
    expect((await response.json()).entries[0].text).toBe(
      '<p>Mentions légales &lt;A&gt; &amp; B</p>' +
        '<p>Paragraphe</p>'.repeat(136) +
        '<p>Contact</p>'
    );
  });

  it.each([
    { result: [[]] },
    { result: [[' ']] },
    { result: [['One', 'Extra']] },
    { result: ['Legal notice'] },
  ])('rejects a mismatched static HTML response ($result)', async ({ result }) => {
    state.translate.mockResolvedValue(result);
    const response = await appTranslationServiceHandler(
      request({
        ...payload(),
        profileId: 'static-html-v1',
        entries: [{ key: 'content', format: 'html', text: '<p>Impressum</p>' }],
      })
    );
    expect(response.status).toBe(502);
    expect(await response.json()).not.toHaveProperty('entries');
  });

  it('translates a formatted intro and a plain article button in the same group', async () => {
    const input = payload();
    input.entries.push(
      { key: 'contentBlocks.0.intro', text: '<p><strong>Einleitung</strong></p>', format: 'html' },
      { key: 'settings.onlySummaryLinkText', text: 'Zum vollständigen Artikel', format: 'plain' }
    );
    state.translate.mockResolvedValue([
      'News',
      '<p>Hello</p>',
      '<p><strong>Intro</strong></p>',
      'Read the full article',
    ]);

    const result = await appTranslationServiceHandler(request(input));
    expect(result.status).toBe(200);
    expect((await result.json()).entries.slice(-2)).toEqual([
      { key: 'contentBlocks.0.intro', text: '<p><strong>Intro</strong></p>', format: 'html' },
      { key: 'settings.onlySummaryLinkText', text: 'Read the full article', format: 'plain' },
    ]);
  });
  it.each([
    { azp: binding.clientId, sub: 'human' },
    { azp: 'other', sub: binding.subject },
  ])('rejects a human subject or wrong client', async (identity) => {
    state.verify.mockResolvedValue(identity);
    expect((await appTranslationServiceHandler(request())).status).toBe(403);
    expect(state.translate).not.toHaveBeenCalled();
  });
  it('requires bearer authentication and an explicitly configured binding', async () => {
    expect((await appTranslationServiceHandler(request(payload(), false))).status).toBe(401);
    connection.publicConfig = {};
    expect((await appTranslationServiceHandler(request())).status).toBe(403);
    expect(state.translate).not.toHaveBeenCalled();
  });
  it('rejects an invalid issuer or audience verified by the shared verifier', async () => {
    state.verify.mockRejectedValue(new Error('invalid_token'));
    expect((await appTranslationServiceHandler(request())).status).toBe(401);
    expect(state.verify).toHaveBeenCalledWith('test', binding);
    expect(state.translate).not.toHaveBeenCalled();
  });
  it('requires an active instance and translation module', async () => {
    state.query.mockResolvedValue({ rows: [] });
    expect((await appTranslationServiceHandler(request())).status).toBe(403);
    expect(state.translate).not.toHaveBeenCalled();
  });
  it('does not return a partial or structurally changed result', async () => {
    for (const translated of [
      ['News'],
      ['News', '<p><a href="https://evil.example">Hello</a></p>'],
    ]) {
      state.translate.mockResolvedValue(translated);
      const response = await appTranslationServiceHandler(request());
      expect(response.status).toBe(502);
      expect(await response.json()).not.toHaveProperty('entries');
    }
  });
  it('rechecks connection changes after provider work', async () => {
    state.translate.mockImplementation(async () => {
      connection = { ...connection, updatedAt: '2' };
      return ['News', '<p>Hello</p>'];
    });
    expect((await appTranslationServiceHandler(request())).status).toBe(403);
  });
  it('rejects unsupported profiles, formats, duplicate keys and unsafe HTML before translation', async () => {
    const cases = [
      { ...payload(), profileId: 'anything' },
      { ...payload(), entries: [...payload().entries, payload().entries[0]] },
      {
        ...payload(),
        entries: [
          { key: 'title', text: 'Hi', format: 'plain' },
          { key: 'contentBlocks.0.body', text: '<script>bad()</script>', format: 'html' },
        ],
      },
      {
        ...payload(),
        entries: [
          ...payload().entries,
          { key: 'contentBlocks.0.intro', text: '<p onclick="bad()">Intro</p>', format: 'html' },
        ],
      },
      {
        ...payload(),
        entries: [
          ...payload().entries,
          { key: 'settings.onlySummaryLinkText', text: '<p>Read more</p>', format: 'html' },
        ],
      },
      {
        ...payload(),
        entries: [
          ...payload().entries,
          {
            key: 'contentBlocks.0.mediaContents.1.captionText',
            text: '<p>Bild</p>',
            format: 'html',
          },
        ],
      },
      {
        ...payload(),
        entries: [
          ...payload().entries,
          { key: 'contentBlocks.0.mediaContents.1.copyright', text: 'Redaktion', format: 'plain' },
        ],
      },
    ];
    for (const input of cases)
      expect(
        (await appTranslationServiceHandler(request(input as ReturnType<typeof payload>))).status
      ).toBe(400);
    expect(state.translate).not.toHaveBeenCalled();
  });
});

it('accepts a title-only news group and all agreed plain metadata fields', async () => {
  const input = payload();
  input.entries = [input.entries[0]!];
  state.translate.mockResolvedValue(['News']);
  expect((await appTranslationServiceHandler(request(input))).status).toBe(200);
  input.entries.push(
    { key: 'author', text: 'Redaktion', format: 'plain' },
    { key: 'keywords', text: 'Stadt', format: 'plain' },
    { key: 'contentBlocks.0.title', text: 'Titel', format: 'plain' },
    { key: 'contentBlocks.0.intro', text: 'Einleitung', format: 'plain' },
    { key: 'contentBlocks.0.mediaContents.1.captionText', text: 'Die Bibliothek', format: 'plain' }
  );
  state.translate.mockResolvedValue(input.entries.map(() => 'English'));
  expect((await appTranslationServiceHandler(request(input))).status).toBe(200);
});
it('rejects a different tenant binding, disabled languages and revoked access without provider calls', async () => {
  state.load.mockImplementation(async (instance, type) =>
    instance === 'de-other'
      ? null
      : type === 'sva_mainserver'
        ? connection
        : type === 'ssf_translation'
          ? ssf
          : provider
  );
  expect(
    (await appTranslationServiceHandler(request({ ...payload(), instanceId: 'de-other' }))).status
  ).toBe(403);
  provider.publicConfig = { ...(provider.publicConfig as object), selectedLocales: [] };
  expect((await appTranslationServiceHandler(request())).status).toBe(403);
  expect(state.translate).not.toHaveBeenCalled();
});
it('rejects provider failures and rate limits with safe errors and no partial entries', async () => {
  state.translate.mockRejectedValue(new Error('deepl_unavailable'));
  let response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ error: 'service_unavailable', retryable: true });
  expect(state.warn).toHaveBeenCalledWith(
    'app_translation.service_unavailable',
    expect.objectContaining({
      http_status: 503,
      route_template: '/api/v1/app-translations/translate',
      reason_code: 'translation_provider_failed',
      provider_error_code: 'deepl_unavailable',
    })
  );
  state.rate.mockReturnValue(new Response('', { status: 429 }));
  response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(429);
  expect(state.translate).toHaveBeenCalledTimes(1);
  expect(state.warn).toHaveBeenCalledTimes(1);
});

it('logs a dispatch claim conflict separately from a provider failure', async () => {
  state.rate.mockImplementationOnce(() => {
    const input = payload();
    const key = `app-translations:dispatch:${input.instanceId}:${input.requestId}`;
    state.dispatch.set(key, 'other claim');
    return null;
  });
  const response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(503);
  expect(state.warn).toHaveBeenCalledWith(
    'app_translation.service_unavailable',
    expect.objectContaining({ reason_code: 'translation_dispatch_claim_conflict' })
  );
  expect(state.translate).not.toHaveBeenCalled();
});

it('keeps unrecognized provider errors out of the 503 diagnostics', async () => {
  state.translate.mockRejectedValue(new Error('sensitive upstream message'));
  const response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(503);
  expect(state.warn).toHaveBeenCalledWith('app_translation.service_unavailable', {
    event: 'app_translation.service_unavailable',
    http_status: 503,
    route_template: '/api/v1/app-translations/translate',
    reason_code: 'translation_provider_failed',
  });
});
it('enforces the full-group source and entry limits before calling the provider', async () => {
  const input = payload();
  input.entries = [{ key: 'title', text: 'x'.repeat(90001), format: 'plain' }];
  expect((await appTranslationServiceHandler(request(input))).status).toBe(400);
  input.entries = Array.from({ length: 51 }, (_, index) => ({
    key: index ? `contentBlocks.${index}.intro` : 'title',
    text: 'Text',
    format: 'plain',
  }));
  expect((await appTranslationServiceHandler(request(input))).status).toBe(400);
  expect(state.translate).not.toHaveBeenCalled();
});

it('discards a result when the language or module is revoked during provider work', async () => {
  state.translate.mockImplementation(async () => {
    state.query.mockResolvedValue({ rows: [] });
    return ['News', '<p>Hello</p>'];
  });
  const response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(403);
  expect(await response.json()).not.toHaveProperty('entries');
});

it('rejects an oversized full response instead of sending a partial group', async () => {
  state.translate.mockResolvedValue(['x'.repeat(60000), '<p>' + 'x'.repeat(90000) + '</p>']);
  const response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(502);
  expect(await response.json()).not.toHaveProperty('entries');
});

it.each([
  ['terminal', 502, false],
  ['retryable', 503, true],
] as const)('preserves the provider %s retry classification', async (kind, status, retryable) => {
  state.translate.mockRejectedValue(
    Object.assign(new Error('deepl_unavailable'), { cause: { retry: { kind } } })
  );
  const response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ retryable });
});

it.each([' '.repeat(3), 'x'.repeat(100001), 'ä'.repeat(50001)])(
  'rejects blank or oversized UTF-8 entries accepted by neither service consumer',
  async (text) => {
    state.translate.mockResolvedValue([text, '<p>Hello</p>']);
    const response = await appTranslationServiceHandler(request());
    expect(response.status).toBe(502);
    expect(await response.json()).not.toHaveProperty('entries');
  }
);

it.each(['Basic test', 'Bearer', 'Bearer two tokens'])(
  'rejects malformed authorization %s before database or provider work',
  async (authorization) => {
    const input = new Request(request(), {
      headers: { 'content-type': 'application/json', authorization },
    });
    expect((await appTranslationServiceHandler(input)).status).toBe(401);
    expect(state.verify).not.toHaveBeenCalled();
    expect(state.load).not.toHaveBeenCalled();
    expect(state.translate).not.toHaveBeenCalled();
  }
);

it('rejects malformed JSON, invalid UTF-8, missing bodies and incorrect content types', async () => {
  for (const body of ['{', new Uint8Array([255])]) {
    const response = await appTranslationServiceHandler(new Request(request(), { body }));
    expect(response.status).toBe(400);
  }
  expect(
    (
      await appTranslationServiceHandler(
        new Request(request().url, { method: 'POST', headers: request().headers })
      )
    ).status
  ).toBe(400);
  expect(
    (
      await appTranslationServiceHandler(
        new Request(request(), {
          headers: { authorization: 'Bearer test', 'content-type': 'text/plain' },
        })
      )
    ).status
  ).toBe(415);
  expect(state.verify).not.toHaveBeenCalled();
  expect(state.translate).not.toHaveBeenCalled();
});

it('bounds a streamed body without Content-Length at 100000 bytes and cancels the reader', async () => {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(' '.repeat(100000)));
      controller.enqueue(new TextEncoder().encode('ä'));
    },
    cancel,
  });
  const input = new Request(request(), { body, duplex: 'half' } as RequestInit);
  expect(input.headers.has('content-length')).toBe(false);
  expect((await appTranslationServiceHandler(input)).status).toBe(413);
  expect(cancel).toHaveBeenCalledOnce();
  expect(state.verify).not.toHaveBeenCalled();
  expect(state.translate).not.toHaveBeenCalled();
});

it('verifies signed service tokens against the configured issuer and audience before subject authorization', async () => {
  const { verifyServiceJwt } =
    await vi.importActual<typeof import('./service-token.js')>('./service-token.js');
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = await exportJWK(publicKey);
  const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: 'pilot', alg: 'RS256', use: 'sig' }] });
  state.verify.mockImplementation((token, config) => verifyServiceJwt(token, config, keys));
  const now = Math.floor(Date.now() / 1000);
  for (const [overrides, status] of [
    [{}, 200],
    [{ sub: 'human' }, 403],
    [{ azp: 'other-client' }, 403],
    [{ audience: 'account' }, 401],
    [{ issuer: 'https://identity.example/realms/other' }, 401],
    [{ expires: now - 60 }, 401],
  ] as const) {
    const claims = {
      ...binding,
      sub: binding.subject,
      azp: binding.clientId,
      expires: now + 60,
      ...overrides,
    };
    const token = await new SignJWT({ sub: claims.sub, azp: claims.azp })
      .setProtectedHeader({ alg: 'RS256', kid: 'pilot' })
      .setIssuer(claims.issuer)
      .setAudience(claims.audience)
      .setExpirationTime(claims.expires)
      .sign(privateKey);
    state.translate.mockClear();
    const response = await appTranslationServiceHandler(
      new Request(request(), {
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      })
    );
    expect(response.status).toBe(status);
    expect(state.translate).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
  }
});

it('reports an unavailable identity provider without attempting translation', async () => {
  state.verify.mockRejectedValue(new TypeError('fetch failed'));
  const response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ error: 'service_unavailable', retryable: true });
  expect(state.warn).toHaveBeenCalledWith(
    'app_translation.service_unavailable',
    expect.objectContaining({ reason_code: 'service_identity_provider_unavailable' })
  );
  expect(state.translate).not.toHaveBeenCalled();
});

it.each([false, true])('compares database timestamp values (changed: %s)', async (changed) => {
  const timestamp = '2026-10-27T12:00:00.000Z';
  connection.updatedAt = timestamp;
  provider.updatedAt = timestamp;
  state.load.mockImplementation(async (_instance, type) => {
    const record =
      type === 'sva_mainserver' ? connection : type === 'ssf_translation' ? ssf : provider;
    return record && { ...record, updatedAt: new Date(record.updatedAt as string) };
  });
  state.translate.mockImplementation(async () => {
    if (changed) provider.updatedAt = '2026-10-27T12:00:00.001Z';
    return ['News', '<p>Hello</p>'];
  });
  const response = await appTranslationServiceHandler(request());
  expect(response.status).toBe(changed ? 403 : 200);
  if (changed) expect(await response.json()).not.toHaveProperty('entries');
});

it.each(['language', 'credential', 'generation', 'binding'])(
  'discards an in-flight result after a change to %s',
  async (change) => {
    state.translate.mockImplementation(async () => {
      if (change === 'language')
        provider.publicConfig = { ...(provider.publicConfig as object), selectedLocales: [] };
      if (change === 'credential')
        provider.publicConfig = { ...(provider.publicConfig as object), credentialRevision: '2' };
      if (change === 'generation') state.query.mockResolvedValue({ rows: [{ generation: '2' }] });
      if (change === 'binding')
        connection.publicConfig = { translationService: { ...binding, subject: 'replacement' } };
      return ['News', '<p>Hello</p>'];
    });
    const response = await appTranslationServiceHandler(request());
    expect(response.status).toBe(403);
    expect(await response.json()).not.toHaveProperty('entries');
  }
);

it.each([
  ['disconnect', 'resolve', 'translation_request_aborted'],
  ['disconnect', 'reject', 'translation_request_aborted'],
  ['deadline', 'resolve', 'translation_timeout'],
  ['deadline', 'reject', 'translation_timeout'],
])(
  'classifies a %s when the provider promise settles with %s',
  async (reason, outcome, expectedReason) => {
    const controller = new AbortController();
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal);
    state.translate.mockImplementation(async (_provider, _target, _values, signal: AbortSignal) => {
      (reason === 'disconnect' ? controller : deadline).abort();
      expect(signal.aborted).toBe(true);
      if (outcome === 'reject') throw new Error('deepl_unavailable');
      return ['News', '<p>Hello</p>'];
    });
    const response = await appTranslationServiceHandler(
      new Request(request(), { signal: controller.signal })
    );
    expect(timeout).toHaveBeenCalledWith(35000);
    timeout.mockRestore();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: 'service_unavailable', retryable: true });
    expect(state.warn).toHaveBeenCalledWith(
      'app_translation.service_unavailable',
      expect.objectContaining({ reason_code: expectedReason })
    );
  }
);

const testDatabaseUrl = process.env.APP_TRANSLATIONS_TEST_DATABASE_URL;
it.skipIf(!testDatabaseUrl)(
  'checks the real access query and tenant RLS in a disposable local database',
  async () => {
    if (!testDatabaseUrl) throw new Error('disposable_local_test_database_required');
    const url = new URL(testDatabaseUrl);
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test'))
      throw new Error('disposable_local_test_database_required');
    const client = new Client({ connectionString: testDatabaseUrl });
    try {
      await client.connect();
      await client.query('BEGIN');
      await client.query(`INSERT INTO iam.instances(id,display_name,primary_hostname,tenant_admin_client_id,auth_realm,auth_client_id)
      VALUES ('de-town','Pilot','de-town.test','tenant-admin','de-town','studio'),
             ('de-other','Other','de-other.test','tenant-admin','de-other','studio')`);
      await client.query(`INSERT INTO iam.instance_modules(instance_id,module_id)
      VALUES ('de-town','app-translations'),('de-other','app-translations')`);
      await client.query(`INSERT INTO iam.instance_plugin_lifecycle(instance_id,plugin_id)
      VALUES ('de-town','app-translations'),('de-other','app-translations')`);
      await client.query('SET LOCAL ROLE iam_app');
      state.query.mockImplementation((sql, values) => client.query(sql, values));
      expect((await appTranslationServiceHandler(request())).status).toBe(200);
      const foreign = await client.query(
        "SELECT instance_id FROM iam.instance_plugin_lifecycle WHERE instance_id='de-other'"
      );
      expect(foreign.rows).toEqual([]);
      for (const update of [
        "UPDATE iam.instances SET status='suspended' WHERE id='de-town'",
        "UPDATE iam.instances SET status='active' WHERE id='de-town'; UPDATE iam.instance_modules SET effective_active=false WHERE instance_id='de-town'",
        "UPDATE iam.instance_modules SET effective_active=true WHERE instance_id='de-town'; UPDATE iam.instance_plugin_lifecycle SET access_state='suspended' WHERE instance_id='de-town'",
      ]) {
        await client.query('RESET ROLE');
        await client.query(update);
        await client.query('SET LOCAL ROLE iam_app');
        state.translate.mockClear();
        expect((await appTranslationServiceHandler(request())).status).toBe(403);
        expect(state.translate).not.toHaveBeenCalled();
      }
      await client.query('ROLLBACK');
    } finally {
      await client.end();
    }
  }
);
