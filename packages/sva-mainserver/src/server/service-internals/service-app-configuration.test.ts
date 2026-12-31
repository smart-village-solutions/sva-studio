import { describe, expect, it, vi } from 'vitest';

const fetchPublicHttps = vi.hoisted(() => vi.fn());
const logCalls = vi.hoisted(() => [] as unknown[][]);
vi.mock('@sva/server-runtime', () => ({
  fetchPublicHttps,
  createSdkLogger: () => {
    const record = (...args: unknown[]) => logCalls.push(args);
    return { debug: record, info: record, warn: record, error: record };
  },
}));

import { readAppConfigurationFields } from '../app-configuration-reconciliation.js';
import { createAppConfigurationService } from './service-app-configuration.js';

const raw = '{"appDesignSystem":{"serviceTiles":{"numberOfLines":2}},"foreign":9007199254740993}';
const updated = raw.replace('numberOfLines":2', 'numberOfLines":4');
const record = {
  id: '2',
  name: 'globalSettings',
  version: null,
  updatedAt: '2026-11-23',
  content: raw,
  revision: 'r1',
};
const command = {
  id: record.id,
  baselineRevision: 'r1',
  baseline: {
    alternativeLocation: { state: 'missing' },
    tileTitleLines: { state: 'value', value: 2 },
  } as const,
  changes: { tileTitleLines: { set: 4 } },
};
const connection = { instanceId: 'sandbox', keycloakSubject: 'user' };
const access = { allFiles: false, documents: ['globalSettings'] };

const setup = () => {
  const execute = vi.fn();
  const service = createAppConfigurationService({
    executeGraphqlWithConfig: execute,
    loadValidatedInstanceConfig: vi.fn().mockResolvedValue({}),
  });
  return { execute, service };
};

describe('App configuration Mainserver transport', () => {
  it('reads, sends a revision-guarded content-only update and independently verifies the raw result', async () => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: record })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: record.id } })
      .mockResolvedValueOnce({ staticContent: { ...record, revision: 'r2', content: updated } });
    const result = await service.saveAppConfiguration(connection, command, access);
    expect(result).toMatchObject({
      status: 'saved',
      document: { revision: 'r2', name: 'globalSettings' },
    });
    expect(result.status === 'saved' && result.document).not.toHaveProperty('content');
    expect(execute.mock.calls.map(([operation]) => operation.operationName)).toEqual([
      'SvaMainserverStaticJsonById',
      'SvaMainserverUpdateStaticJson',
      'SvaMainserverStaticJsonById',
    ]);
    expect(execute.mock.calls[1]?.[0]).toMatchObject({
      ...connection,
      allowRetry: false,
      variables: { id: '2', content: updated, revision: 'r1' },
    });
    expect(execute.mock.calls[1]?.[0].variables).not.toHaveProperty('name');
    expect(execute.mock.calls[1]?.[0].variables).not.toHaveProperty('version');
  });

  it('reports an unconfirmed write if the independent readback does not match', async () => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: record })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: record.id } })
      .mockResolvedValueOnce({ staticContent: record });
    expect(await service.saveAppConfiguration(connection, command, access)).toEqual({
      status: 'unconfirmed',
    });
    expect(execute).toHaveBeenCalledTimes(3);
  });

  it('returns conflicts without sending a mutation', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValueOnce({
      staticContent: {
        ...record,
        content: raw.replace('numberOfLines":2', 'numberOfLines":3'),
        revision: 'r2',
      },
    });
    expect(await service.saveAppConfiguration(connection, command, access)).toMatchObject({
      status: 'review',
      conflicts: ['tileTitleLines'],
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('refreshes the comparison when the mutation rejects a racing revision', async () => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: record })
      .mockImplementationOnce(({ mapErrorCode }) => {
        throw mapErrorCode('REVISION_CONFLICT');
      })
      .mockResolvedValueOnce({
        staticContent: {
          ...record,
          content: raw.replace('numberOfLines":2', 'numberOfLines":3'),
          revision: 'r2',
        },
      });
    expect(await service.saveAppConfiguration(connection, command, access)).toMatchObject({
      status: 'review',
      conflicts: ['tileTitleLines'],
      document: { revision: 'r2' },
    });
    expect(execute).toHaveBeenCalledTimes(3);
  });

  it('reports a transport failure as unconfirmed and does not retry the mutation', async () => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: record })
      .mockRejectedValueOnce(new Error('timeout'));
    expect(await service.saveAppConfiguration(connection, command, access)).toEqual({
      status: 'unconfirmed',
    });
    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe('App configuration secrets', () => {
  const secret = 'water-secret-value';
  const withSecret = {
    ...record,
    content: `{"settings":{"waterTemperature":{"serverUrl":"https://water.example","authSecret":"${secret}"}}}`,
  };
  const replace = {
    id: record.id,
    baselineRevision: 'r1',
    baseline: {
      waterTemperatureUrl: { state: 'value', value: 'https://water.example' },
      waterTemperatureSecret: { state: 'set' },
    } as const,
    changes: { waterTemperatureSecret: { set: 'replacement-secret' } },
  };

  it('never returns the secret value when reading', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValueOnce({ staticContent: withSecret });
    const document = await service.getAppConfiguration(connection, record.id, access);
    expect(document?.fields?.waterTemperatureSecret).toEqual({ state: 'set' });
    expect(JSON.stringify(document)).not.toContain(secret);
  });

  it('never returns the secret value after saving or on conflicts', async () => {
    const { execute, service } = setup();
    const after = withSecret.content.replace(secret, 'replacement-secret');
    fetchPublicHttps.mockResolvedValueOnce({ ok: true, status: 200, body: null });
    execute
      .mockResolvedValueOnce({ staticContent: withSecret })
      .mockResolvedValueOnce({ staticContents: [withSecret] })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: record.id } })
      .mockResolvedValueOnce({ staticContent: { ...withSecret, revision: 'r2', content: after } });
    const saved = await service.saveAppConfiguration(connection, replace, access);
    expect(saved.status).toBe('saved');
    expect(JSON.stringify(saved)).not.toContain('replacement-secret');

    execute
      .mockResolvedValueOnce({ staticContent: { ...withSecret, revision: 'r3' } })
      .mockResolvedValueOnce({ staticContents: [withSecret] });
    const review = await service.saveAppConfiguration(connection, replace, access);
    expect(review).toMatchObject({ status: 'review', conflicts: ['waterTemperatureSecret'] });
    expect(JSON.stringify(review)).not.toContain(secret);
  });

  it('keeps the secret out of results and logs when the check throws or the write fails', async () => {
    const { execute, service } = setup();
    fetchPublicHttps.mockRejectedValueOnce(new Error(`connect failed replacement-secret`));
    execute
      .mockResolvedValueOnce({ staticContent: withSecret })
      .mockResolvedValueOnce({ staticContents: [withSecret] });
    const checked = await service.saveAppConfiguration(connection, replace, access);
    expect(checked).toEqual({ status: 'rejected', reason: 'checkFailed' });

    fetchPublicHttps.mockResolvedValueOnce({ ok: true, status: 200, body: null });
    execute
      .mockResolvedValueOnce({ staticContent: withSecret })
      .mockResolvedValueOnce({ staticContents: [withSecret] })
      .mockRejectedValueOnce(new Error('write failed'))
      .mockRejectedValueOnce(new Error('read failed'));
    const written = await service.saveAppConfiguration(connection, replace, access);
    expect(written).toEqual({ status: 'unconfirmed' });
    for (const output of [checked, written, ...logCalls])
      expect(JSON.stringify(output)).not.toMatch(/replacement-secret|water-secret-value/u);
  });

  it('does not write when the water temperature service check fails', async () => {
    const { execute, service } = setup();
    fetchPublicHttps.mockResolvedValueOnce({ ok: false, status: 401, body: null });
    execute
      .mockResolvedValueOnce({ staticContent: withSecret })
      .mockResolvedValueOnce({ staticContents: [withSecret] });
    const result = await service.saveAppConfiguration(connection, replace, access);
    expect(result).toEqual({ status: 'rejected', reason: 'checkFailed' });
    expect(JSON.stringify(result)).not.toContain('replacement-secret');
    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe('App configuration variant transport', () => {
  const source = { ...record, name: 'globalsettings' };
  const create = {
    operation: 'create',
    id: source.id,
    revision: source.revision,
    version: '2.1.0',
  } as const;
  const remove = { operation: 'delete', id: source.id, revision: source.revision } as const;

  it('copies full raw JSON to a newly created ID and independently checks the result', async () => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: source })
      .mockResolvedValueOnce({ staticContents: [source] })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: '3' } })
      .mockResolvedValueOnce({ staticContent: { ...source, id: '3', version: '2.1.0' } });

    const result = await service.changeAppConfigurationVariant(connection, create, access);
    expect(result).toMatchObject({ status: 'created', document: { id: '3', version: '2.1.0' } });
    expect(result.status === 'created' && result.document).not.toHaveProperty('content');
    expect(execute.mock.calls[2]?.[0]).toMatchObject({
      allowRetry: false,
      operationName: 'SvaMainserverCopyStaticJson',
      variables: { name: source.name, content: raw, version: '2.1.0' },
    });
    expect(execute.mock.calls[2]?.[0].variables).not.toHaveProperty('id');
    expect(execute.mock.calls[3]?.[0]).toMatchObject({
      operationName: 'SvaMainserverStaticJsonById',
      variables: { id: '3' },
    });
  });

  it('checks the target again before allowing a manual retry after a timeout', async () => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: source })
      .mockResolvedValueOnce({ staticContents: [source] })
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce({ staticContent: source })
      .mockResolvedValueOnce({
        staticContents: [source, { ...source, id: '3', version: create.version }],
      });
    expect(await service.changeAppConfigurationVariant(connection, create, access)).toEqual({
      status: 'unconfirmed',
    });
    expect(await service.changeAppConfigurationVariant(connection, create, access)).toEqual({
      status: 'exists',
    });
    expect(execute.mock.calls.filter(([request]) => request.allowRetry === false)).toHaveLength(1);
  });

  it('does not write if the Mainserver would change the file name', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValueOnce({ staticContent: record });
    expect(await service.changeAppConfigurationVariant(connection, create, access)).toEqual({
      status: 'unsupported',
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['2.1', '2.1.0'],
    [null, null],
  ])('does not create over existing target %s', async (existing, requested) => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: { ...source, version: '1.0' } })
      .mockResolvedValueOnce({
        staticContents: [{ ...source, id: '3', name: 'globalSettings', version: existing }],
      });
    expect(
      await service.changeAppConfigurationVariant(connection, { ...create, version: requested }, access)
    ).toEqual({ status: 'exists' });
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it.each([create, remove])(
    'does not mutate if the selected revision is stale ($operation)',
    async (command) => {
      const { execute, service } = setup();
      execute.mockResolvedValueOnce({ staticContent: { ...source, revision: 'r2' } });
      expect(await service.changeAppConfigurationVariant(connection, command, access)).toEqual({
        status: 'stale',
      });
      expect(execute).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    [null, 'deleted'],
    [source, 'unconfirmed'],
  ])('only confirms deletion after the exact ID disappears', async (after, status) => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: source })
      .mockResolvedValueOnce({ destroyRecord: { id: Number(source.id), statusCode: 200 } })
      .mockResolvedValueOnce({ staticContent: after });
    expect(await service.changeAppConfigurationVariant(connection, remove, access)).toEqual({ status });
    expect(execute.mock.calls[1]?.[0]).toMatchObject({
      allowRetry: false,
      operationName: 'SvaMainserverDeleteStaticJson',
      variables: { id: source.id },
    });
    expect(execute.mock.calls[1]?.[0].document).toContain('recordType: "StaticContent"');
    expect(execute.mock.calls[2]?.[0]).toMatchObject({
      operationName: 'SvaMainserverStaticJsonById',
      variables: { id: source.id },
    });
  });
});

describe('App configuration module contract', () => {
  const voucher = { ...record, id: '9', name: 'voucherHome' };
  const weather = {
    ...record,
    content: '{"settings":{"weather":{"showAlerts":false}}}',
  };
  const alerts = {
    id: record.id,
    baselineRevision: 'r1',
    baseline: { weatherAlerts: { state: 'value', value: false } } as const,
    changes: { weatherAlerts: { set: true } },
  };

  it('lists only files of readable document types, ignoring the case of their names', async () => {
    const { execute, service } = setup();
    const lower = { ...record, id: '4', name: 'globalsettings' };
    execute.mockResolvedValueOnce({ staticContents: [record, lower, voucher] });
    expect(
      (await service.listAppConfiguration(connection, access)).map(({ id }) => id)
    ).toEqual(['2', '4']);
  });

  it('lists and opens every file with the App-Konfiguration right, but saves fields only to their own file', async () => {
    const { execute, service } = setup();
    const all = { ...access, allFiles: true };
    execute.mockResolvedValueOnce({ staticContents: [record, voucher] });
    expect((await service.listAppConfiguration(connection, all)).map(({ id }) => id)).toEqual([
      record.id,
      voucher.id,
    ]);
    execute.mockResolvedValue({ staticContent: voucher });
    expect(await service.getAppConfiguration(connection, voucher.id, all)).toMatchObject({
      id: voucher.id,
      name: voucher.name,
      fields: null,
    });
    expect(
      await service.saveAppConfiguration(connection, { ...alerts, id: voucher.id }, all)
    ).toEqual({ status: 'rejected', reason: 'foreignDocument' });
  });

  it('rejects reading, saving or copying a file of another document type', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValue({ staticContent: voucher });
    const foreign = { status: 'rejected', reason: 'foreignDocument' };
    expect(await service.getAppConfiguration(connection, voucher.id, access)).toEqual(foreign);
    expect(
      await service.saveAppConfiguration(connection, { ...command, id: voucher.id }, access)
    ).toEqual(foreign);
    expect(
      await service.changeAppConfigurationVariant(
        connection,
        { operation: 'delete', id: voucher.id, revision: 'r1' },
        access
      )
    ).toEqual(foreign);
    expect(execute.mock.calls.every(([request]) => request.allowRetry !== false)).toBe(true);
  });

  it('rejects a file the caller may not read at all', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValueOnce({ staticContent: record });
    expect(await service.getAppConfiguration(connection, record.id, { allFiles: false, documents: [] })).toEqual({
      status: 'rejected',
      reason: 'foreignDocument',
    });
  });

  it('answers an invalid changed value without reading or writing', async () => {
    const { execute, service } = setup();
    expect(
      await service.saveAppConfiguration(
        connection,
        { ...command, changes: { tileTitleLines: { set: 0 } } },
        access
      )
    ).toEqual({ status: 'invalid', errors: [{ field: 'tileTitleLines', code: 'invalidValue' }] });
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects a change below the minimum app version of the selected variant', async () => {
    const { execute, service } = setup();
    const older = { ...weather, version: '3.0.0' };
    execute
      .mockResolvedValueOnce({ staticContent: older })
      .mockResolvedValueOnce({ staticContents: [older, { ...older, id: '5', version: '4.0.0' }] });
    expect(await service.saveAppConfiguration(connection, alerts, access)).toEqual({
      status: 'rejected',
      reason: 'belowMinAppVersion',
    });
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('applies the places minimum versions in a variant from 4.0.0 to before 5.0.0 (#2190)', async () => {
    const { execute, service } = setup();
    const older = { ...record, version: '4.0.0', content: '{"settings":{}}' };
    const variants = { staticContents: [older, { ...older, id: '5', version: '5.0.0' }] };
    const places = (changes: object) => ({
      id: record.id,
      baselineRevision: 'r1',
      baseline: {
        placesOpenStatus: { state: 'missing' },
        placesGroupOpeningTimes: { state: 'missing' },
      } as const,
      changes,
    });
    execute.mockResolvedValueOnce({ staticContent: older }).mockResolvedValueOnce(variants);
    expect(
      await service.saveAppConfiguration(
        connection,
        places({ placesGroupOpeningTimes: { set: false } }),
        access
      )
    ).toEqual({ status: 'rejected', reason: 'belowMinAppVersion' });
    // The status takes effect from 4.0.1, so only partly: it is written.
    let written = '';
    execute
      .mockResolvedValueOnce({ staticContent: older })
      .mockResolvedValueOnce(variants)
      .mockImplementationOnce(async ({ variables }: { variables: { content: string } }) => {
        written = variables.content;
        return { createOrUpdateStaticContent: { id: record.id } };
      })
      .mockImplementationOnce(async () => ({
        staticContent: { ...older, revision: 'r2', content: written },
      }));
    expect(
      await service.saveAppConfiguration(connection, places({ placesOpenStatus: { set: false } }), access)
    ).toMatchObject({ status: 'saved' });
    expect(JSON.parse(written)).toEqual({ settings: { showOpeningTimes: false } });
  });

  it('writes a field that takes effect only partly in the selected variant', async () => {
    const { execute, service } = setup();
    const newest = { ...weather, version: '4.0.0' };
    const after = newest.content.replace('false', 'true');
    execute
      .mockResolvedValueOnce({ staticContent: newest })
      .mockResolvedValueOnce({ staticContents: [newest] })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: record.id } })
      .mockResolvedValueOnce({ staticContent: { ...newest, revision: 'r2', content: after } });
    expect(await service.saveAppConfiguration(connection, alerts, access)).toMatchObject({
      status: 'saved',
    });
  });

  it('rejects changes when the version numbers of the file are unreadable', async () => {
    const { execute, service } = setup();
    execute
      .mockResolvedValueOnce({ staticContent: weather })
      .mockResolvedValueOnce({ staticContents: [weather, { ...weather, id: '5', version: 'v3' }] });
    expect(await service.saveAppConfiguration(connection, alerts, access)).toEqual({
      status: 'rejected',
      reason: 'belowMinAppVersion',
    });
  });
});

describe('„Meine Änderung“ on the location group in an older variant (contract, decision 24)', () => {
  const settings = (locationService: unknown) => JSON.stringify({ settings: { locationService } });
  // From app 2.3.0 to before 4.1.0: „Alternative Standortwahl“ (4.1.0) does not work there yet.
  const variant = (content: string) => ({ ...record, version: '2.3.0', revision: 'r2', content });
  const variants = (current: ReturnType<typeof variant>) => ({
    staticContents: [current, { ...current, id: '5', version: '4.1.0' }],
  });
  const keepMine = (loaded: string, changes: object, choices: object) => ({
    id: record.id,
    baselineRevision: 'r1',
    reviewedRevision: 'r2',
    baseline: readAppConfigurationFields(loaded, 'globalSettings') ?? {},
    changes,
    choices,
  });

  it('saves a switch-off: the subfields below it are not restored, so they do not count', async () => {
    const { execute, service } = setup();
    const current = variant(settings({ showAlternativeLocationButton: true }));
    let written = '';
    execute
      .mockResolvedValueOnce({ staticContent: current })
      .mockResolvedValueOnce(variants(current))
      .mockImplementationOnce(async ({ variables }: { variables: { content: string } }) => {
        written = variables.content;
        return { createOrUpdateStaticContent: { id: record.id } };
      })
      .mockImplementationOnce(async () => ({
        staticContent: { ...current, revision: 'r3', content: written },
      }));
    expect(
      await service.saveAppConfiguration(
        connection,
        keepMine(
          settings({ showAlternativeLocationButton: false }),
          { locationService: { set: false } },
          { locationService: 'studio', alternativeLocation: 'studio' }
        ),
        access
      )
    ).toMatchObject({ status: 'saved' });
    expect(JSON.parse(written)).toEqual({ settings: { locationService: false } });
  });

  it('refuses a field that is restored below its minimum, reading the variants only once', async () => {
    const { execute, service } = setup();
    const current = variant(settings(false));
    execute
      .mockResolvedValueOnce({ staticContent: current })
      .mockResolvedValueOnce(variants(current));
    expect(
      await service.saveAppConfiguration(
        connection,
        keepMine(
          settings({ showAlternativeLocationButton: false }),
          { locationDefaultPosition: { set: { lat: 53, lng: 13 } } },
          {
            locationService: 'studio',
            alternativeLocation: 'studio',
            locationDefaultPosition: 'studio',
          }
        ),
        access
      )
    ).toEqual({ status: 'rejected', reason: 'belowMinAppVersion' });
    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe('App configuration events', () => {
  const content = JSON.stringify({
    sections: {
      showEvents: false,
      eventListIntro: {
        buttonType: 'bottom-floating',
        buttonTitle: 'Melden',
        formIntroText: '<p><a href="https://a.de">Link</a></p>',
      },
    },
  });
  const events = { ...record, content, version: '3.2.0' };
  const newer = { ...events, id: '5', version: '4.0.0' };
  const loaded = {
    eventsIntroText: { state: 'missing' },
    eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
    eventsSuggestionFormIntro: {
      state: 'value',
      value: '<p><a href="https://a.de">Link</a></p>',
      html: true,
    },
  } as const;
  const save = (changes: object, choices?: object) => ({
    id: events.id,
    baselineRevision: 'r1',
    baseline: loaded,
    changes,
    ...(choices ? { choices } : {}),
  });

  it('replaces HTML stock with replaceHtml through the whole save path', async () => {
    const { execute, service } = setup();
    const latest = { ...events, version: null };
    execute
      .mockResolvedValueOnce({ staticContent: latest })
      .mockResolvedValueOnce({ staticContents: [latest] })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: record.id } })
      .mockImplementationOnce(async () => ({
        staticContent: { ...latest, revision: 'r2', content: execute.mock.calls[2]?.[0].variables.content },
      }));
    const result = await service.saveAppConfiguration(
      connection,
      save({ eventsSuggestionFormIntro: { set: 'Neu', replaceHtml: true } }),
      access
    );
    expect(result).toMatchObject({
      status: 'saved',
      document: { fields: { eventsSuggestionFormIntro: { state: 'value', value: 'Neu', html: false } } },
    });
    expect(execute.mock.calls[2]?.[0].variables.content).toContain('"formIntroText":"<p>Neu</p>"');
  });

  it('saves the hint text but refuses the button in a variant before 4.0.3', async () => {
    const { execute, service } = setup();
    const after = content.replace('"eventListIntro":{', '"eventListIntro":{"introText":"Hinweis",');
    execute
      .mockResolvedValueOnce({ staticContent: events })
      .mockResolvedValueOnce({ staticContents: [events, newer] })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: record.id } })
      .mockImplementationOnce(async () => ({
        staticContent: { ...events, revision: 'r2', content: execute.mock.calls[2]?.[0].variables.content },
      }));
    expect(
      await service.saveAppConfiguration(connection, save({ eventsIntroText: { set: 'Hinweis' } }), access)
    ).toMatchObject({ status: 'saved' });
    expect(JSON.parse(execute.mock.calls[2]?.[0].variables.content)).toEqual(JSON.parse(after));

    const refused = setup();
    refused.execute
      .mockResolvedValueOnce({ staticContent: events })
      .mockResolvedValueOnce({ staticContents: [events, newer] });
    expect(
      await refused.service.saveAppConfiguration(
        connection,
        save({ eventsSuggestionButton: { remove: true } }),
        access
      )
    ).toEqual({ status: 'rejected', reason: 'belowMinAppVersion' });
  });

  it('rejects split choices inside the group without writing', async () => {
    const { execute, service } = setup();
    const latest = { ...events, version: null };
    execute
      .mockResolvedValueOnce({ staticContent: latest })
      .mockResolvedValueOnce({ staticContents: [latest] });
    expect(
      await service.saveAppConfiguration(
        connection,
        save(
          { eventsIntroText: { set: 'Hinweis' } },
          { eventsIntroText: 'studio', eventsSuggestionButton: 'mainserver' }
        ),
        access
      )
    ).toEqual({ status: 'rejected', reason: 'groupChoiceMismatch' });
    expect(execute.mock.calls.map(([request]) => request.operationName)).not.toContain(
      'SvaMainserverUpdateStaticJson'
    );
  });

  it('reports the derived home-section state with the document', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValueOnce({ staticContent: events });
    expect(await service.getAppConfiguration(connection, events.id, access)).toMatchObject({
      derived: { eventsHomeSectionHidden: true },
    });
  });
});

describe('App configuration vouchers (#2191)', () => {
  const tiles = [
    {
      tile: 'https://bilder.example/alle.png',
      accessibilityLabel: 'Alle',
      routeName: 'VoucherIndex',
      params: { query: 'vouchers', title: 'Alle Gutscheine' },
    },
  ];
  const content = JSON.stringify(tiles, null, 2);
  const voucher = { ...record, id: '9', name: 'voucherHome', version: '4.0.0', content };
  const newer = { ...voucher, id: '10', version: '5.0.0' };
  const vouchers = { allFiles: false, documents: ['voucherHome'] };
  const loaded = async (service: ReturnType<typeof setup>['service'], execute: ReturnType<typeof setup>['execute'], entry = voucher) => {
    execute.mockResolvedValueOnce({ staticContent: entry });
    const document = await service.getAppConfiguration(connection, entry.id, vouchers);
    if (!document || 'status' in document || !document.fields) throw new Error('not readable');
    return document.fields;
  };
  const request = (baseline: object, changes: object, choices?: object) => ({
    id: voucher.id,
    baselineRevision: 'r1',
    baseline,
    changes,
    ...(choices ? { choices } : {}),
  });
  const retitle = { voucherTiles: { tiles: [{ origin: 0, changes: { title: { set: 'Neu' } } }] } };

  it('reads and writes voucherHome with the voucher right only, and confirms the content', async () => {
    const { execute, service } = setup();
    const baseline = await loaded(service, execute);
    const written = JSON.stringify(
      [{ ...tiles[0], params: { query: 'vouchers', title: 'Neu' } }],
      null,
      2
    );
    execute
      .mockResolvedValueOnce({ staticContent: voucher })
      .mockResolvedValueOnce({ staticContents: [voucher, newer] })
      .mockResolvedValueOnce({ createOrUpdateStaticContent: { id: voucher.id } })
      .mockResolvedValueOnce({ staticContent: { ...voucher, revision: 'r2', content: written } });
    expect(await service.saveAppConfiguration(connection, request(baseline, retitle), vouchers)).toMatchObject({
      status: 'saved',
      document: { revision: 'r2' },
    });
    expect(execute.mock.calls[3]?.[0].variables).toEqual({ id: '9', revision: 'r1', content: written });
  });

  it('refuses a globalSettings ID and a field of another document with voucher rights', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValue({ staticContent: record });
    const foreign = { status: 'rejected', reason: 'foreignDocument' };
    expect(await service.getAppConfiguration(connection, record.id, vouchers)).toEqual(foreign);
    expect(
      await service.saveAppConfiguration(connection, { ...request({}, retitle), id: record.id }, vouchers)
    ).toEqual(foreign);
    execute.mockResolvedValue({ staticContent: voucher });
    expect(await service.saveAppConfiguration(connection, { ...command, id: voucher.id }, vouchers)).toEqual(foreign);
  });

  it('rejects a change in a variant before app 4.0.0', async () => {
    const { execute, service } = setup();
    const older = { ...voucher, id: '8', version: '3.0.0' };
    const baseline = await loaded(service, execute, older);
    execute
      .mockResolvedValueOnce({ staticContent: older })
      .mockResolvedValueOnce({ staticContents: [older, voucher] });
    expect(
      await service.saveAppConfiguration(connection, { ...request(baseline, retitle), id: older.id }, vouchers)
    ).toEqual({ status: 'rejected', reason: 'belowMinAppVersion' });
    expect(execute).toHaveBeenCalledTimes(3);
  });

  it('writes nothing for a missing file or an empty list', async () => {
    const { execute, service } = setup();
    execute.mockResolvedValueOnce({ staticContent: null });
    expect(
      await service.saveAppConfiguration(connection, request({ voucherTiles: { state: 'value', value: [] } }, retitle), vouchers)
    ).toEqual({ status: 'missing' });
    const empty = { ...voucher, content: '[]' };
    const baseline = await loaded(service, execute, empty);
    expect(baseline).toEqual({ voucherTiles: { state: 'value', value: [] } });
    execute
      .mockResolvedValueOnce({ staticContent: empty })
      .mockResolvedValueOnce({ staticContents: [empty, newer] });
    expect(await service.saveAppConfiguration(connection, request(baseline, retitle), vouchers)).toEqual({
      status: 'rejected',
      reason: 'invalidOrigin',
    });
    expect(execute.mock.calls.some(([call]) => call.operationName === 'SvaMainserverUpdateStaticJson')).toBe(false);
  });

  it('accepts a decision for one tile key and answers a conflict without writing', async () => {
    const { execute, service } = setup();
    const baseline = await loaded(service, execute);
    const foreign = {
      ...voucher,
      revision: 'r2',
      content: JSON.stringify([{ ...tiles[0], params: { query: 'vouchers', title: 'Fremd' } }]),
    };
    execute
      .mockResolvedValueOnce({ staticContent: foreign })
      .mockResolvedValueOnce({ staticContents: [voucher, newer] });
    const result = await service.saveAppConfiguration(connection, request(baseline, retitle), vouchers);
    expect(result).toMatchObject({ status: 'review', conflicts: ['voucherTiles[0].title'] });
    execute
      .mockResolvedValueOnce({ staticContent: foreign })
      .mockResolvedValueOnce({ staticContents: [voucher, newer] });
    expect(
      await service.saveAppConfiguration(
        connection,
        { ...request(baseline, retitle, { 'voucherTiles[0].title': 'mainserver' }), reviewedRevision: 'r2' },
        vouchers
      )
    ).toMatchObject({ status: 'saved' });
    expect(execute.mock.calls.some(([call]) => call.operationName === 'SvaMainserverUpdateStaticJson')).toBe(false);
  });
});

describe('App configuration news (#2188)', () => {
  const section = { categoryTitle: 'A', categoryTitleDetail: 'B', categoryId: 1 };
  const content = JSON.stringify({ sections: { categoriesNews: [section] } });
  const newest = { ...record, id: '12', version: '5.0.0', content };
  const older = { ...record, id: '11', version: '2.1.0', content };
  const middle = { ...record, id: '13', version: '3.0.0', content };
  const save = async (entry: typeof older, changes: (loaded: object) => object) => {
    const { execute, service } = setup();
    execute.mockResolvedValueOnce({ staticContent: entry });
    const document = await service.getAppConfiguration(connection, entry.id, access);
    if (!document || 'status' in document || !document.fields) throw new Error('not readable');
    const list = document.fields.newsSections;
    const [loaded] = list?.state === 'value' ? list.value : [];
    const { fingerprint: _fingerprint, ...values } = loaded ?? { fingerprint: '' };
    let written: string | undefined;
    execute.mockImplementation((call: { operationName: string; variables: { content: string } }) => {
      if (call.operationName === 'SvaMainserverStaticJsonOverview')
        return Promise.resolve({ staticContents: [older, middle, newest] });
      if (call.operationName === 'SvaMainserverUpdateStaticJson') {
        written = call.variables.content;
        return Promise.resolve({ createOrUpdateStaticContent: { id: entry.id } });
      }
      return Promise.resolve({ staticContent: { ...entry, content: written ?? entry.content } });
    });
    const result = await service.saveAppConfiguration(
      connection,
      {
        id: entry.id,
        baselineRevision: 'r1',
        baseline: { newsSections: list, newsListDateFormat: { state: 'missing' } },
        changes: changes(values),
      } as Parameters<typeof service.saveAppConfiguration>[1],
      access
    );
    return { result, written };
  };
  const belowMinimum = { status: 'rejected', reason: 'belowMinAppVersion' };

  it('rejects a date format before app 5.0.0', async () => {
    const { result, written } = await save(middle, () => ({ newsListDateFormat: { set: 'DD.MM.YYYY' } }));
    expect(result).toEqual(belowMinimum);
    expect(written).toBeUndefined();
  });

  it('rejects changed further categories before app 3.0.0, but saves the other keys there', async () => {
    const further = (loaded: object) => ({
      newsSections: { set: [{ ...loaded, indexCategoryIds: [2] }] },
    });
    expect(await save(older, further)).toEqual({ result: belowMinimum, written: undefined });
    expect((await save(middle, further)).result).toMatchObject({ status: 'saved' });
    const { result, written } = await save(older, (loaded) => ({
      newsSections: { set: [{ ...loaded, title: 'Neu' }] },
    }));
    expect(result).toMatchObject({ status: 'saved' });
    expect(JSON.parse(written ?? '')).toEqual({
      sections: { categoriesNews: [{ ...section, categoryTitle: 'Neu' }] },
    });
  });
});
