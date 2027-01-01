import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  listExternalInterfaceRecords: vi.fn(),
  loadExternalInterfaceRecordById: vi.fn(),
  loadDefaultExternalInterfaceRecord: vi.fn(),
  saveExternalInterfaceRecord: vi.fn(),
  saveTranslationInterfaceRecord: vi.fn(),
  deleteExternalInterfaceRecord: vi.fn(),
  checkStudioSearchConnection: vi.fn(),
  loadSvaMainserverSettings: vi.fn(),
  protectField: vi.fn((value: string | undefined, aad: string) =>
    value ? `${aad}:${value}` : null
  ),
  revealField: vi.fn((value: string | null | undefined, aad: string) =>
    value && value.startsWith(`${aad}:`) ? value.slice(aad.length + 1) : undefined
  ),
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@sva/sva-mainserver/server', () => ({
  loadSvaMainserverSettings: state.loadSvaMainserverSettings,
}));
vi.mock('./plugin-server-runtime.server.js', () => ({
  checkStudioSearchConnection: state.checkStudioSearchConnection,
}));

vi.mock('@sva/data-repositories/server', () => ({
  ensureManagedMapGeocodingInterface: vi.fn(async () => undefined),
  listExternalInterfaceRecords: state.listExternalInterfaceRecords,
  loadExternalInterfaceRecordById: state.loadExternalInterfaceRecordById,
  loadDefaultExternalInterfaceRecord: state.loadDefaultExternalInterfaceRecord,
  saveExternalInterfaceRecord: state.saveExternalInterfaceRecord,
  saveTranslationInterfaceRecord: state.saveTranslationInterfaceRecord,
  deleteExternalInterfaceRecord: state.deleteExternalInterfaceRecord,
}));

vi.mock('@sva/auth-runtime/server', () => ({
  protectField: state.protectField,
  revealField: state.revealField,
}));

vi.mock('@sva/server-runtime', () => ({
  fetchPublicHttps: vi.fn(),
  buildExternalInterfaceSecretConfigAad: (interfaceId: string) =>
    `iam.instance_external_interfaces.secret_config:${interfaceId}`,
  createSdkLogger: () => state.logger,
}));

const createMapGeocodingDraft = () => ({
  type: 'mapGeocoding' as const,
  name: 'Geoapify-Karte',
  enabled: true,
  config: {
    provider: 'geoapify' as const,
    styleUrl: 'https://tiles.example/styles/poi',
    autocompleteEnabled: true,
    geocodeEnabled: true,
    reverseGeocodeEnabled: true,
    suggestEndpoint: '',
    geocodeEndpoint: '',
    reverseGeocodeEndpoint: '',
    requestTimeoutMs: '3000',
    rateLimitPerMinute: '60',
    killSwitchEnabled: false,
    apiKey: 'geoapify-key',
  },
});

describe('instance-interfaces-server', () => {
  it('binds ThingsBoard credentials to the approved origin and never returns them', async () => {
    const origin = 'https://thingsboard.example';
    vi.stubEnv('SVA_THINGSBOARD_ORIGIN', origin);
    try {
      const { upsertStoredInterface } = await import('./instance-interfaces-server');
      const draft = {
        type: 'thingsboard' as const,
        name: 'ThingsBoard',
        enabled: true,
        config: { origin, apiKey: 'example-private-test-key' },
      };
      state.loadDefaultExternalInterfaceRecord.mockResolvedValueOnce(null);
      state.saveExternalInterfaceRecord.mockImplementationOnce(async (record) => {
        state.loadExternalInterfaceRecordById
          .mockResolvedValueOnce(record)
          .mockResolvedValueOnce(record);
      });
      const entry = await upsertStoredInterface('pilot', draft);
      expect(entry).toMatchObject({
        type: 'thingsboard',
        config: { origin },
        apiKeyConfigured: true,
      });
      expect(JSON.stringify(entry)).not.toContain(draft.config.apiKey);
      expect(state.protectField).toHaveBeenCalledWith(
        JSON.stringify({ apiKey: draft.config.apiKey }),
        expect.stringContaining(entry.id)
      );
      vi.stubEnv('SVA_THINGSBOARD_ORIGIN', 'https://replacement.example');
      await expect(
        upsertStoredInterface(
          'pilot',
          { ...draft, config: { origin: 'https://replacement.example', apiKey: '' } },
          entry.id
        )
      ).rejects.toThrow('thingsboard_key_required');
      await expect(upsertStoredInterface('pilot', draft)).rejects.toThrow(
        'thingsboard_invalid_origin'
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps the stored SSF key private and requires a replacement when the origin changes', async () => {
    const apiKey = 'example-ssf-credential';
    const draft = {
      type: 'ssf_translation' as const,
      name: 'Smart Speech Flow',
      enabled: true,
      config: {
        origin: 'https://ssf.example',
        apiKey,
        revision: '0',
        selectedLocales: [],
      },
    };
    const { upsertStoredInterface } = await import('./instance-interfaces-server');
    state.loadDefaultExternalInterfaceRecord.mockResolvedValueOnce(null);
    let saved: unknown;
    state.saveTranslationInterfaceRecord.mockImplementationOnce(async (record) => {
      saved = record;
      state.loadExternalInterfaceRecordById.mockResolvedValueOnce(record);
    });
    const result = await upsertStoredInterface('tenant-a', draft);
    if (result.type !== 'ssf_translation') throw new Error('fixture');
    expect(state.protectField).toHaveBeenCalledWith(
      JSON.stringify({ apiKey }),
      expect.stringContaining(result.id)
    );
    expect(JSON.stringify(result)).not.toContain(apiKey);
    expect(result).toMatchObject({
      apiKeyConfigured: true,
      config: { origin: 'https://ssf.example' },
    });

    state.loadExternalInterfaceRecordById.mockResolvedValueOnce(saved);
    await expect(
      upsertStoredInterface(
        'tenant-a',
        {
          ...draft,
          config: {
            ...draft.config,
            origin: 'https://other-ssf.example',
            apiKey: '',
            revision: result.config.revision,
          },
        },
        result.id
      )
    ).rejects.toThrow('ssf_translation_origin_key_required');
    expect(state.saveTranslationInterfaceRecord).toHaveBeenCalledTimes(1);
  });

  it('verifies the search indices before storing a tenant-bound and encrypted Meilisearch connection', async () => {
    const graphqlBaseUrl = 'https://mainserver.example/graphql';
    const origin = 'https://search.example';
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);
    state.loadSvaMainserverSettings.mockResolvedValue({ enabled: true, graphqlBaseUrl });
    state.checkStudioSearchConnection.mockResolvedValue(undefined);
    state.saveExternalInterfaceRecord.mockImplementationOnce(async (record) => {
      state.loadExternalInterfaceRecordById.mockResolvedValueOnce(record);
    });
    const { upsertStoredInterface } = await import('./instance-interfaces-server');
    const result = await upsertStoredInterface('tenant-a', {
      type: 'meilisearch',
      enabled: true,
      name: 'Meilisearch',
      config: {
        origin,
        environment: 'production',
        municipalityIds: '1',
        apiKey: 'example-write-only-key',
      },
    });
    expect(state.checkStudioSearchConnection).toHaveBeenCalledWith(
      {
        url: origin,
        environment: 'production',
        municipalityIds: [1],
        key: 'example-write-only-key',
      },
      expect.anything()
    );
    expect(state.protectField).toHaveBeenCalledWith(
      JSON.stringify({ apiKey: 'example-write-only-key' }),
      expect.stringContaining(result.id)
    );
    expect(state.saveExternalInterfaceRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        typeKey: 'meilisearch',
        instanceId: 'tenant-a',
        visibleStatus: 'ok',
        publicConfig: { origin, environment: 'production', municipalityIds: '1', graphqlBaseUrl },
      })
    );
    expect(result).toMatchObject({
      type: 'meilisearch',
      apiKeyConfigured: true,
      config: { origin },
    });
    expect(JSON.stringify(result)).not.toContain('example-write-only-key');
  });
  beforeEach(() => {
    vi.resetModules();
    state.listExternalInterfaceRecords.mockReset();
    state.loadExternalInterfaceRecordById.mockReset();
    state.loadDefaultExternalInterfaceRecord.mockReset();
    state.saveExternalInterfaceRecord.mockReset();
    state.saveTranslationInterfaceRecord.mockReset();
    state.deleteExternalInterfaceRecord.mockReset();
    state.protectField.mockClear();
    state.revealField.mockClear();
    state.logger.info.mockReset();
    state.logger.warn.mockReset();
    state.logger.error.mockReset();
  });

  it('keeps both Meilisearch keys encrypted and carries the reference key only within its index binding', async () => {
    state.loadSvaMainserverSettings.mockResolvedValue({ enabled: true, graphqlBaseUrl: 'https://mainserver.example/graphql' });
    const origin = 'https://tenant-a-search.example';
    const draft = {
      type: 'meilisearch' as const, name: 'Meilisearch', enabled: true,
      config: {
        origin, environment: 'production' as const, municipalityIds: '1',
        apiKey: 'ordinary-test-key', referenceApiKey: 'references-test-key',
      },
    };
    const { buildRecordFromDraft } = await import('./instance-interface-draft-record.server');
    const { mapRecordToStoredEntry, parseSecretConfig } = await import('./instance-interface-record-mapping.server');
    const record = await buildRecordFromDraft({ instanceId: 'tenant-a', draft });
    const dto = mapRecordToStoredEntry(record);
    expect(dto).toMatchObject({ apiKeyConfigured: true, referenceApiKeyConfigured: true });
    expect(JSON.stringify(dto)).not.toContain('references-test-key');
    expect(parseSecretConfig(record.secretConfigCiphertext, record.id)).toEqual({
      apiKey: 'ordinary-test-key', referenceApiKey: 'references-test-key',
    });
    state.loadExternalInterfaceRecordById.mockResolvedValue(record);
    const savedWithoutChanges = await buildRecordFromDraft({
      instanceId: 'tenant-a', existingId: record.id,
      draft: { ...draft, config: { ...draft.config, apiKey: '', referenceApiKey: '' } },
    });
    expect(parseSecretConfig(savedWithoutChanges.secretConfigCiphertext, record.id).referenceApiKey)
      .toBe('references-test-key');

    const moved = await buildRecordFromDraft({
      instanceId: 'tenant-a', existingId: record.id,
      draft: { ...draft, config: { ...draft.config, environment: 'staging', referenceApiKey: '' } },
    });
    expect(parseSecretConfig(moved.secretConfigCiphertext, record.id)).toEqual({ apiKey: 'ordinary-test-key' });
    expect(moved.publicConfig.referenceApiKeyConfigured).toBeUndefined();
  });

  it('retains the encrypted DeepL key, validates language evidence and invalidates it on rotation or reactivation', async () => {
    const { buildRecordFromDraft } = await import('./instance-interface-draft-record.server');
    const { mapRecordToStoredEntry } = await import('./instance-interface-record-mapping.server');
    const { createEmptyInstanceInterfaceDraft, deepLInterfaceDraftSchema } =
      await import('./instance-interfaces');
    const draft = createEmptyInstanceInterfaceDraft('deepl');
    if (draft.type !== 'deepl') throw new Error('fixture');
    draft.config.apiKey = 'private-key';
    const record = await buildRecordFromDraft({ instanceId: 'de-test', draft });
    expect(record.baseUrl).toBe('https://api.deepl.com');
    expect(record.secretConfigCiphertext).toContain('private-key');
    expect(JSON.stringify(mapRecordToStoredEntry(record))).not.toMatch(
      /private-key|secretConfigCiphertext/
    );
    const verified = {
      ...record,
      lastCheckStatus: 'succeeded' as const,
      visibleStatus: 'ok' as const,
      publicConfig: {
        ...record.publicConfig,
        availableLanguages: [{ code: 'en-GB', name: 'English', tagHandling: true }],
        verifiedCredentialRevision: record.publicConfig.credentialRevision,
      },
    };
    state.loadExternalInterfaceRecordById.mockResolvedValue(verified);
    draft.config = {
      ...draft.config,
      apiKey: '',
      revision: String(record.publicConfig.revision),
      selectedLocales: ['en'],
    };
    const saved = await buildRecordFromDraft({
      instanceId: 'de-test',
      draft,
      existingId: record.id,
    });
    expect(saved.secretConfigCiphertext).toBe(record.secretConfigCiphertext);
    expect(saved.publicConfig.verifiedCredentialRevision).toBe(
      verified.publicConfig.verifiedCredentialRevision
    );
    expect(saved.publicConfig.selectedLocales).toEqual(['en']);
    const expanded = {
      ...verified,
      publicConfig: {
        ...verified.publicConfig,
        availableLanguages: [
          { code: 'ar', name: 'Arabic', tagHandling: true },
          { code: 'fr-CA', name: 'French (Canadian)', tagHandling: true },
          { code: 'pt-PT', name: 'Portuguese (Portugal)', tagHandling: true },
          { code: 'pt-BR', name: 'Portuguese (Brazil)', tagHandling: true },
          { code: 'zh-Hant', name: 'Chinese (Traditional)', tagHandling: true },
        ],
      },
    };
    state.loadExternalInterfaceRecordById.mockResolvedValue(expanded);
    const additional = await buildRecordFromDraft({
      instanceId: 'de-test',
      draft: {
        ...draft,
        config: { ...draft.config, selectedLocales: ['ar', 'fr-CA', 'pt-BR', 'zh-Hant'] },
      },
      existingId: record.id,
    });
    expect(additional.publicConfig.selectedLocales).toEqual(['ar', 'fr-CA', 'pt-BR', 'zh-Hant']);
    for (const locale of ['not_a_locale', ''])
      expect(
        deepLInterfaceDraftSchema.safeParse({
          ...draft,
          config: { ...draft.config, selectedLocales: [locale] },
        }).success
      ).toBe(false);
    for (const selectedLocales of [['pt-PT', 'pt-BR'], ['xx'], ['de-CH'], ['not_a_locale'], ['']])
      await expect(
        buildRecordFromDraft({
          instanceId: 'de-test',
          draft: { ...draft, config: { ...draft.config, selectedLocales } },
          existingId: record.id,
        })
      ).rejects.toThrow('invalid_config');
    state.loadExternalInterfaceRecordById.mockResolvedValue(verified);

    await expect(
      buildRecordFromDraft({
        instanceId: 'de-test',
        draft: { ...draft, config: { ...draft.config, selectedLocales: ['uk'] } },
        existingId: record.id,
      })
    ).rejects.toThrow('invalid_config');
    await expect(
      buildRecordFromDraft({
        instanceId: 'de-test',
        draft: { ...draft, config: { ...draft.config, revision: 'stale' } },
        existingId: record.id,
      })
    ).rejects.toThrow('interface_conflict');
    const selectedVerified = {
      ...verified,
      publicConfig: { ...verified.publicConfig, selectedLocales: ['en'] },
    };
    state.loadExternalInterfaceRecordById.mockResolvedValue(selectedVerified);
    const rotated = await buildRecordFromDraft({
      instanceId: 'de-test',
      draft: { ...draft, config: { ...draft.config, apiKey: 'rotated' } },
      existingId: record.id,
    });
    expect(rotated.publicConfig.verifiedCredentialRevision).toBeNull();
    expect(rotated.lastCheckStatus).toBeUndefined();
    expect(rotated.publicConfig.availableLanguages).toEqual([]);
    state.loadExternalInterfaceRecordById.mockResolvedValue({
      ...selectedVerified,
      enabled: false,
    });
    const reactivated = await buildRecordFromDraft({
      instanceId: 'de-test',
      draft,
      existingId: record.id,
    });
    expect(reactivated.lastCheckStatus).toBeUndefined();
    state.loadExternalInterfaceRecordById.mockResolvedValue({
      ...selectedVerified,
      secretConfigCiphertext: 'unreadable',
    });
    state.revealField.mockImplementationOnce(() => {
      throw new Error('unreadable');
    });
    await expect(
      buildRecordFromDraft({ instanceId: 'de-test', draft, existingId: record.id })
    ).rejects.toThrow();
    const replaced = await buildRecordFromDraft({
      instanceId: 'de-test',
      draft: { ...draft, config: { ...draft.config, apiKey: 'replacement' } },
      existingId: record.id,
    });
    expect(replaced.secretConfigCiphertext).toContain('replacement');
    state.protectField.mockReturnValueOnce(null as unknown as string);
    await expect(
      buildRecordFromDraft({
        instanceId: 'de-test',
        draft: { ...draft, config: { ...draft.config, apiKey: 'replacement' } },
        existingId: record.id,
      })
    ).rejects.toThrow('deepl_secret_unavailable');
  });
  it('reports custom interface storage as available and projects persisted registry rows', async () => {
    state.listExternalInterfaceRecords.mockResolvedValue([
      {
        id: 's3-1',
        instanceId: 'de-test',
        typeKey: 's3',
        ownerKind: 'host',
        ownerId: 'host',
        displayName: 'Uploads',
        alias: 'default',
        enabled: true,
        isDefault: true,
        category: 'object_storage',
        baseUrl: 'https://s3.example',
        authMode: 'access_key',
        publicConfig: {
          endpoint: 'https://s3.example',
          region: 'eu-central-1',
          bucket: 'uploads',
          accessKeyId: 'key-1',
          forcePathStyle: false,
        },
        secretConfigCiphertext: 'cipher',
        statusCheckKind: 's3',
        visibleStatus: 'ok',
        lastCheckedAt: '2026-05-12T08:00:00.000Z',
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      },
    ]);
    state.loadExternalInterfaceRecordById.mockResolvedValue(null);
    state.deleteExternalInterfaceRecord.mockResolvedValue(false);

    const {
      checkStoredInterfaceHealth,
      deleteStoredInterface,
      getStoredInterface,
      isCustomInterfaceStorageAvailable,
      listStoredInterfaces,
    } = await import('./instance-interfaces-server');

    expect(isCustomInterfaceStorageAvailable()).toBe(true);
    await expect(listStoredInterfaces('de-test')).resolves.toEqual([
      expect.objectContaining({
        id: 's3-1',
        type: 's3',
        name: 'Uploads',
        secretAccessKeyConfigured: true,
        config: expect.objectContaining({
          endpoint: 'https://s3.example',
          bucket: 'uploads',
          accessKeyId: 'key-1',
        }),
      }),
    ]);
    const [entry] = await listStoredInterfaces('de-test');
    expect(entry).not.toHaveProperty('secretConfigCiphertext');
    expect(entry?.config).not.toHaveProperty('secretAccessKey');
    await expect(getStoredInterface('de-test', 'missing')).resolves.toBeNull();
    await expect(deleteStoredInterface('de-test', 'missing')).resolves.toBe(false);

    expect(checkStoredInterfaceHealth(entry!)).toEqual(
      expect.objectContaining({
        status: 'connected',
        checkedAt: '2026-05-12T08:00:00.000Z',
      })
    );
  });

  it('hides plugin-managed interfaces and rejects general mutations fail-closed', async () => {
    const managedRecord = {
      id: 'waste-managed',
      instanceId: 'de-test',
      typeKey: 'postgresql',
      ownerKind: 'plugin' as const,
      ownerId: 'waste-management',
      displayName: 'Waste PostgreSQL',
      alias: 'waste-management',
      enabled: true,
      isDefault: true,
      category: 'database' as const,
      authMode: 'database_credentials',
      publicConfig: { schemaName: 'public' },
      secretConfigCiphertext: 'ciphertext',
      statusCheckKind: 'postgresql' as const,
      visibleStatus: 'ok' as const,
      createdAt: '2026-08-02T08:00:00.000Z',
      updatedAt: '2026-08-02T08:00:00.000Z',
    };
    state.listExternalInterfaceRecords.mockResolvedValue([managedRecord]);
    state.loadExternalInterfaceRecordById.mockResolvedValue(managedRecord);

    const {
      deleteStoredInterface,
      getStoredInterface,
      listStoredInterfaces,
      upsertStoredInterface,
    } = await import('./instance-interfaces-server');

    await expect(listStoredInterfaces('de-test')).resolves.toEqual([]);
    await expect(getStoredInterface('de-test', 'waste-managed')).resolves.toBeNull();
    await expect(deleteStoredInterface('de-test', 'waste-managed')).rejects.toThrow(
      'plugin_managed_interface_read_only'
    );
    await expect(
      upsertStoredInterface(
        'de-test',
        {
          type: 'postgresql',
          name: 'Manipuliert',
          enabled: false,
          config: { schemaName: 'public', databaseUrl: '' },
        },
        'waste-managed'
      )
    ).rejects.toThrow('plugin_managed_interface_read_only');
    expect(state.saveExternalInterfaceRecord).not.toHaveBeenCalled();
    expect(state.deleteExternalInterfaceRecord).not.toHaveBeenCalled();
  });

  it('persists new s3 interfaces through the registry and encrypts secret JSON with stable AAD', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);
    let savedRecord: Record<string, unknown> | null = null;
    state.saveExternalInterfaceRecord.mockImplementation(
      async (record: Record<string, unknown>) => {
        savedRecord = record;
      }
    );
    state.loadExternalInterfaceRecordById.mockImplementation(async () => {
      if (!savedRecord) {
        return null;
      }

      return {
        ...savedRecord,
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      };
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface('de-test', {
        type: 's3',
        name: 'S3 Uploads',
        enabled: true,
        config: {
          endpoint: 'https://s3.example',
          region: 'eu-central-1',
          bucket: 'uploads',
          accessKeyId: 'key-1',
          secretAccessKey: 'secret-1',
          forcePathStyle: true,
        },
      })
    ).resolves.toEqual(
      expect.objectContaining({
        type: 's3',
      })
    );

    const persisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0];
    expect(state.saveExternalInterfaceRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        typeKey: 's3',
        isDefault: true,
        publicConfig: expect.objectContaining({
          endpoint: 'https://s3.example',
          bucket: 'uploads',
        }),
        secretConfigCiphertext: expect.any(String),
      })
    );
    expect(persisted?.secretConfigCiphertext).toBe(
      `iam.instance_external_interfaces.secret_config:${persisted?.id}:{"secretAccessKey":"secret-1"}`
    );
    expect(persisted?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
  });

  it('persists PostgreSQL interfaces without Supabase-specific fields', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);
    let savedRecord: Record<string, unknown> | null = null;
    state.saveExternalInterfaceRecord.mockImplementation(
      async (record: Record<string, unknown>) => {
        savedRecord = record;
      }
    );
    state.loadExternalInterfaceRecordById.mockImplementation(async () =>
      savedRecord
        ? {
            ...savedRecord,
            createdAt: '2026-08-01T08:00:00.000Z',
            updatedAt: '2026-08-01T08:00:00.000Z',
          }
        : null
    );

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'postgresql',
        name: 'Waste PostgreSQL',
        enabled: true,
        config: {
          schemaName: 'waste',
          databaseUrl: 'postgresql://sva_waste_app:secret@postgres:5432/sva_waste',
        },
      })
    ).resolves.toEqual(
      expect.objectContaining({
        type: 'postgresql',
        config: { schemaName: 'waste', databaseUrl: '' },
      })
    );

    const persisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0];
    expect(persisted).toEqual(
      expect.objectContaining({
        typeKey: 'postgresql',
        category: 'database',
        statusCheckKind: 'postgresql',
        publicConfig: { schemaName: 'waste' },
        secretConfigCiphertext: expect.stringContaining(
          '{"databaseUrl":"postgresql://sva_waste_app:secret@postgres:5432/sva_waste"}'
        ),
      })
    );
    expect(JSON.stringify(persisted)).not.toContain('projectUrl');
    expect(JSON.stringify(persisted)).not.toContain('serviceRoleKey');
  });

  it('reuses persisted interface ids instead of generating a new uuid on updates', async () => {
    state.loadExternalInterfaceRecordById.mockResolvedValue({
      id: 'existing-interface-id',
      instanceId: 'de-test',
      typeKey: 's3',
      ownerKind: 'host',
      ownerId: 'host',
      displayName: 'Existing S3',
      alias: 'existing-s3',
      enabled: true,
      isDefault: true,
      category: 'object_storage',
      baseUrl: 'https://s3.example',
      authMode: 'access_key',
      publicConfig: {
        endpoint: 'https://s3.example',
        region: 'eu-central-1',
        bucket: 'uploads',
        accessKeyId: 'key-1',
        forcePathStyle: false,
      },
      secretConfigCiphertext:
        'iam.instance_external_interfaces.secret_config:existing-interface-id:{"secretAccessKey":"secret-old"}',
      statusCheckKind: 's3',
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface(
        'de-test',
        {
          type: 's3',
          name: 'Updated S3',
          enabled: true,
          config: {
            endpoint: 'https://s3.example',
            region: 'eu-central-1',
            bucket: 'uploads',
            accessKeyId: 'key-1',
            secretAccessKey: '',
            forcePathStyle: false,
          },
        },
        'existing-interface-id'
      )
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'existing-interface-id',
        type: 's3',
      })
    );

    const persisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0];
    expect(persisted?.id).toBe('existing-interface-id');
    expect(persisted?.secretConfigCiphertext).toBe(
      'iam.instance_external_interfaces.secret_config:existing-interface-id:{"secretAccessKey":"secret-old"}'
    );
  });

  it('persists mail transport passwords in encrypted interface secrets and preserves them on blank updates', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);
    let savedRecord: Record<string, unknown> | null = null;
    state.saveExternalInterfaceRecord.mockImplementation(
      async (record: Record<string, unknown>) => {
        savedRecord = record;
      }
    );
    state.loadExternalInterfaceRecordById.mockImplementation(
      async (_instanceId: string, interfaceId: string) => {
        if (interfaceId === 'existing-mail-id') {
          return {
            id: 'existing-mail-id',
            instanceId: 'de-test',
            typeKey: 'mail_transport',
            ownerKind: 'host',
            ownerId: 'host',
            displayName: 'Bestehender Mail-Transport',
            alias: 'mail-1',
            enabled: true,
            isDefault: true,
            category: 'api',
            baseUrl: 'smtp.example.org',
            authMode: 'basic',
            publicConfig: {
              transportId: 'mail-1',
              transportType: 'smtp',
              securityMode: 'starttls',
              authMode: 'basic',
              host: 'smtp.example.org',
              port: 587,
              username: 'mailer',
            },
            secretConfigCiphertext:
              'iam.instance_external_interfaces.secret_config:existing-mail-id:{"password":"secret-old"}',
            statusCheckKind: 'mail_transport',
            visibleStatus: 'unknown',
            createdAt: '2026-05-12T08:00:00.000Z',
            updatedAt: '2026-05-12T08:00:00.000Z',
          };
        }
        if (!savedRecord) {
          return null;
        }
        return {
          ...savedRecord,
          createdAt: '2026-05-12T08:00:00.000Z',
          updatedAt: '2026-05-12T08:00:00.000Z',
        };
      }
    );

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await upsertStoredInterface('de-test', {
      type: 'mailTransport',
      name: 'Mail-Transport',
      enabled: true,
      config: {
        transportId: 'mail-1',
        host: 'smtp.example.org',
        port: '587',
        securityMode: 'starttls',
        authMode: 'basic',
        username: 'mailer',
        password: 'secret-new',
        defaultFromEmail: 'noreply@example.org',
        defaultFromName: 'Abfallservice',
        defaultReplyToEmail: 'service@example.org',
        maxBatchSize: '25',
        rateLimitPerMinute: '60',
      },
    });

    expect(state.saveExternalInterfaceRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        typeKey: 'mail_transport',
        publicConfig: expect.not.objectContaining({
          password: expect.anything(),
        }),
        secretConfigCiphertext: expect.any(String),
      })
    );
    const createdPersisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0];
    expect(createdPersisted?.secretConfigCiphertext).toBe(
      `iam.instance_external_interfaces.secret_config:${createdPersisted?.id}:{"password":"secret-new"}`
    );

    state.saveExternalInterfaceRecord.mockClear();
    await upsertStoredInterface(
      'de-test',
      {
        type: 'mailTransport',
        name: 'Mail-Transport',
        enabled: true,
        config: {
          transportId: 'mail-1',
          host: 'smtp.example.org',
          port: '587',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          password: '',
          defaultFromEmail: 'noreply@example.org',
          defaultFromName: 'Abfallservice',
          defaultReplyToEmail: 'service@example.org',
          maxBatchSize: '25',
          rateLimitPerMinute: '60',
        },
      },
      'existing-mail-id'
    );

    const updatedPersisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0];
    expect(updatedPersisted?.secretConfigCiphertext).toBe(
      'iam.instance_external_interfaces.secret_config:existing-mail-id:{"password":"secret-old"}'
    );
  });

  it('persists map geocoding interfaces with public runtime config and encrypted api keys', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);
    let savedRecord: Record<string, unknown> | null = null;
    state.saveExternalInterfaceRecord.mockImplementation(
      async (record: Record<string, unknown>) => {
        savedRecord = record;
      }
    );
    state.loadExternalInterfaceRecordById.mockImplementation(async () => {
      if (!savedRecord) {
        return null;
      }

      return {
        ...savedRecord,
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      };
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mapGeocoding',
        name: 'POI-Karte',
        enabled: true,
        config: {
          provider: 'geoapify',
          styleUrl: 'https://tiles.example/styles/poi',
          autocompleteEnabled: true,
          geocodeEnabled: true,
          reverseGeocodeEnabled: true,
          suggestEndpoint: 'https://host.example/suggest',
          geocodeEndpoint: 'https://host.example/geocode',
          reverseGeocodeEndpoint: 'https://host.example/reverse',
          requestTimeoutMs: '2500',
          rateLimitPerMinute: '90',
          killSwitchEnabled: false,
          apiKey: 'geoapify-key',
        },
      })
    ).resolves.toEqual(
      expect.objectContaining({
        type: 'mapGeocoding',
        apiKeyConfigured: true,
      })
    );

    expect(state.saveExternalInterfaceRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        typeKey: 'map_geocoding',
        category: 'api',
        authMode: 'api_key',
        statusCheckKind: 'map_geocoding',
        publicConfig: expect.objectContaining({
          provider: 'geoapify',
          styleUrl: 'https://tiles.example/styles/poi',
          suggestEndpoint: 'https://host.example/suggest',
          geocodeEndpoint: 'https://host.example/geocode',
          reverseGeocodeEndpoint: 'https://host.example/reverse',
          requestTimeoutMs: 2500,
          rateLimitPerMinute: 90,
          killSwitchEnabled: false,
        }),
        secretConfigCiphertext: expect.any(String),
      })
    );

    const persisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0];
    expect(persisted?.secretConfigCiphertext).toBe(
      `iam.instance_external_interfaces.secret_config:${persisted?.id}:{"apiKey":"geoapify-key"}`
    );
  });

  it('rejects incomplete runtime-usable map geocoding drafts before persistence', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mapGeocoding',
        name: 'Custom-Geocoding',
        enabled: true,
        config: {
          provider: 'custom',
          styleUrl: 'https://tiles.example/styles/poi',
          autocompleteEnabled: true,
          geocodeEnabled: false,
          reverseGeocodeEnabled: false,
          suggestEndpoint: '',
          geocodeEndpoint: '',
          reverseGeocodeEndpoint: '',
          requestTimeoutMs: '',
          rateLimitPerMinute: '',
          killSwitchEnabled: false,
          apiKey: '',
        },
      })
    ).rejects.toThrow('invalid_config');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mapGeocoding',
        name: 'Ungueltige Style-URL',
        enabled: true,
        config: {
          provider: 'geoapify',
          styleUrl: 'not-a-url',
          autocompleteEnabled: true,
          geocodeEnabled: true,
          reverseGeocodeEnabled: true,
          suggestEndpoint: '',
          geocodeEndpoint: '',
          reverseGeocodeEndpoint: '',
          requestTimeoutMs: '',
          rateLimitPerMinute: '',
          killSwitchEnabled: false,
          apiKey: 'geoapify-key',
        },
      })
    ).rejects.toThrow('invalid_config');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mapGeocoding',
        name: 'Geoapify-Geocoding',
        enabled: true,
        config: {
          provider: 'geoapify',
          styleUrl: 'https://tiles.example/styles/poi',
          autocompleteEnabled: true,
          geocodeEnabled: true,
          reverseGeocodeEnabled: true,
          suggestEndpoint: '',
          geocodeEndpoint: '',
          reverseGeocodeEndpoint: '',
          requestTimeoutMs: '',
          rateLimitPerMinute: '',
          killSwitchEnabled: false,
          apiKey: '',
        },
      })
    ).rejects.toThrow('invalid_config');

    expect(state.saveExternalInterfaceRecord).not.toHaveBeenCalled();
  });

  it('reports a missing map geocoding type registration with a stable error code', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);
    state.saveExternalInterfaceRecord.mockRejectedValue({
      code: '23503',
      constraint: 'instance_external_interfaces_type_key_fkey',
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(upsertStoredInterface('de-test', createMapGeocodingDraft())).rejects.toThrow(
      'interface_type_not_registered'
    );
  });

  it('clears stale optional map geocoding fields when they are removed during updates', async () => {
    let savedRecord: Record<string, unknown> | null = null;
    state.saveExternalInterfaceRecord.mockImplementation(
      async (record: Record<string, unknown>) => {
        savedRecord = record;
      }
    );
    state.loadExternalInterfaceRecordById.mockImplementation(async () => {
      if (savedRecord) {
        return {
          ...savedRecord,
          createdAt: '2026-05-12T08:00:00.000Z',
          updatedAt: '2026-05-12T08:00:00.000Z',
        };
      }

      return {
        id: 'existing-map-id',
        instanceId: 'de-test',
        typeKey: 'map_geocoding',
        ownerKind: 'host',
        ownerId: 'host',
        displayName: 'Bestehendes Karten-Geocoding',
        alias: 'existing-map-id',
        enabled: true,
        isDefault: true,
        category: 'api',
        baseUrl: 'https://host.example/suggest',
        authMode: 'api_key',
        publicConfig: {
          provider: 'custom',
          styleUrl: 'https://tiles.example/styles/poi',
          autocompleteEnabled: true,
          geocodeEnabled: true,
          reverseGeocodeEnabled: false,
          suggestEndpoint: 'https://host.example/suggest',
          geocodeEndpoint: 'https://host.example/geocode',
          reverseGeocodeEndpoint: 'https://host.example/reverse',
          requestTimeoutMs: 2500,
          rateLimitPerMinute: 90,
          killSwitchEnabled: false,
        },
        secretConfigCiphertext:
          'iam.instance_external_interfaces.secret_config:existing-map-id:{\"apiKey\":\"geoapify-key\"}',
        statusCheckKind: 'map_geocoding',
        visibleStatus: 'ok',
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      };
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await upsertStoredInterface(
      'de-test',
      {
        type: 'mapGeocoding',
        name: 'Geoapify-Karte',
        enabled: true,
        config: {
          provider: 'geoapify',
          styleUrl: 'https://tiles.example/styles/poi',
          autocompleteEnabled: true,
          geocodeEnabled: true,
          reverseGeocodeEnabled: true,
          suggestEndpoint: '',
          geocodeEndpoint: '',
          reverseGeocodeEndpoint: '',
          requestTimeoutMs: '',
          rateLimitPerMinute: '',
          killSwitchEnabled: false,
          apiKey: '',
        },
      },
      'existing-map-id'
    );

    const persisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0] as
      { publicConfig: Record<string, unknown> } | undefined;
    expect(persisted?.publicConfig).toMatchObject({
      provider: 'geoapify',
      styleUrl: 'https://tiles.example/styles/poi',
      autocompleteEnabled: true,
      geocodeEnabled: true,
      reverseGeocodeEnabled: true,
      killSwitchEnabled: false,
    });
    expect(persisted?.publicConfig.suggestEndpoint).toBe('');
    expect(persisted?.publicConfig.geocodeEndpoint).toBe('');
    expect(persisted?.publicConfig.reverseGeocodeEndpoint).toBe('');
    expect(persisted?.publicConfig.requestTimeoutMs).toBeUndefined();
    expect(persisted?.publicConfig.rateLimitPerMinute).toBeUndefined();
  });

  it('rejects creating a second map geocoding interface while no default selector exists', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue({
      id: 'existing-map-id',
      instanceId: 'de-test',
      typeKey: 'map_geocoding',
      ownerKind: 'host',
      ownerId: 'host',
      displayName: 'Bestehende Karte',
      alias: 'existing-map-id',
      enabled: true,
      isDefault: true,
      category: 'api',
      baseUrl: 'https://tiles.example/styles/poi',
      authMode: 'api_key',
      publicConfig: {
        provider: 'geoapify',
        styleUrl: 'https://tiles.example/styles/poi',
        autocompleteEnabled: true,
        geocodeEnabled: true,
        reverseGeocodeEnabled: true,
        suggestEndpoint: '',
        geocodeEndpoint: '',
        reverseGeocodeEndpoint: '',
        killSwitchEnabled: false,
      },
      secretConfigCiphertext:
        'iam.instance_external_interfaces.secret_config:existing-map-id:{\"apiKey\":\"geoapify-key\"}',
      statusCheckKind: 'map_geocoding',
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mapGeocoding',
        name: 'Neue Karte',
        enabled: true,
        config: {
          provider: 'geoapify',
          styleUrl: 'https://tiles.example/styles/poi-2',
          autocompleteEnabled: true,
          geocodeEnabled: true,
          reverseGeocodeEnabled: true,
          suggestEndpoint: '',
          geocodeEndpoint: '',
          reverseGeocodeEndpoint: '',
          requestTimeoutMs: '',
          rateLimitPerMinute: '',
          killSwitchEnabled: false,
          apiKey: 'geoapify-key',
        },
      })
    ).rejects.toThrow('invalid_config');

    expect(state.saveExternalInterfaceRecord).not.toHaveBeenCalled();
  });

  it('preserves waste-specific supabase public config fields on interface updates', async () => {
    state.loadExternalInterfaceRecordById.mockResolvedValue({
      id: 'existing-supabase-id',
      instanceId: 'de-test',
      typeKey: 'supabase',
      ownerKind: 'host',
      ownerId: 'host',
      displayName: 'Existing Supabase',
      alias: 'default',
      enabled: true,
      isDefault: true,
      category: 'database',
      baseUrl: 'https://tenant.supabase.co',
      authMode: 'service_role',
      publicConfig: {
        projectUrl: 'https://tenant.supabase.co',
        schemaName: 'wm',
        holidayStateCode: 'NW',
        lastHolidaySyncStatus: 'success',
      },
      secretConfigCiphertext:
        'iam.instance_external_interfaces.secret_config:existing-supabase-id:{"databaseUrl":"postgres://db","serviceRoleKey":"service-key"}',
      statusCheckKind: 'supabase',
      visibleStatus: 'ok',
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface(
        'de-test',
        {
          type: 'supabase',
          name: 'Updated Supabase',
          enabled: true,
          config: {
            projectUrl: 'https://tenant.supabase.co',
            schemaName: 'wm',
            databaseUrl: '',
            serviceRoleKey: '',
          },
        },
        'existing-supabase-id'
      )
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'existing-supabase-id',
        type: 'supabase',
      })
    );

    expect(state.saveExternalInterfaceRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'existing-supabase-id',
        publicConfig: expect.objectContaining({
          projectUrl: 'https://tenant.supabase.co',
          schemaName: 'wm',
          holidayStateCode: 'NW',
          lastHolidaySyncStatus: 'success',
        }),
      })
    );
  });

  it('fails closed when existing secrets can no longer be decrypted during updates', async () => {
    state.loadExternalInterfaceRecordById.mockResolvedValue({
      id: 'existing-interface-id',
      instanceId: 'de-test',
      typeKey: 's3',
      ownerKind: 'host',
      ownerId: 'host',
      displayName: 'Existing S3',
      alias: 'existing-s3',
      enabled: true,
      isDefault: true,
      category: 'object_storage',
      baseUrl: 'https://s3.example',
      authMode: 'access_key',
      publicConfig: {
        endpoint: 'https://s3.example',
        region: 'eu-central-1',
        bucket: 'uploads',
        accessKeyId: 'key-1',
        forcePathStyle: false,
      },
      secretConfigCiphertext: 'corrupted-ciphertext',
      statusCheckKind: 's3',
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    });
    state.revealField.mockReturnValue(undefined);

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface(
        'de-test',
        {
          type: 's3',
          name: 'Updated S3',
          enabled: true,
          config: {
            endpoint: 'https://s3.example',
            region: 'eu-central-1',
            bucket: 'uploads',
            accessKeyId: 'key-1',
            secretAccessKey: '',
            forcePathStyle: false,
          },
        },
        'existing-interface-id'
      )
    ).rejects.toThrow('secret_unreadable');

    expect(state.saveExternalInterfaceRecord).not.toHaveBeenCalled();
    expect(state.logger.error).toHaveBeenCalledWith(
      'Failed to read stored external interface secrets',
      expect.objectContaining({
        operation: 'build_interface_record',
        workspace_id: 'de-test',
        interface_type: 's3',
        existing_interface_id: 'existing-interface-id',
        error_message: 'secret_unreadable',
      })
    );
  });

  it('rejects non-object decrypted secret payloads during updates', async () => {
    state.loadExternalInterfaceRecordById.mockResolvedValue({
      id: 'existing-interface-id',
      instanceId: 'de-test',
      typeKey: 's3',
      ownerKind: 'host',
      ownerId: 'host',
      displayName: 'Existing S3',
      alias: 'existing-s3',
      enabled: true,
      isDefault: true,
      category: 'object_storage',
      baseUrl: 'https://s3.example',
      authMode: 'access_key',
      publicConfig: {
        endpoint: 'https://s3.example',
        region: 'eu-central-1',
        bucket: 'uploads',
        accessKeyId: 'key-1',
        forcePathStyle: false,
      },
      secretConfigCiphertext: 'corrupted-ciphertext',
      statusCheckKind: 's3',
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    });
    state.revealField.mockReturnValue('["secret-old"]');

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface(
        'de-test',
        {
          type: 's3',
          name: 'Updated S3',
          enabled: true,
          config: {
            endpoint: 'https://s3.example',
            region: 'eu-central-1',
            bucket: 'uploads',
            accessKeyId: 'key-1',
            secretAccessKey: '',
            forcePathStyle: false,
          },
        },
        'existing-interface-id'
      )
    ).rejects.toThrow('secret_unreadable');

    expect(state.saveExternalInterfaceRecord).not.toHaveBeenCalled();
  });

  it('rejects updates when the requested existing interface id no longer exists', async () => {
    state.loadExternalInterfaceRecordById.mockResolvedValue(null);
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface(
        'de-test',
        {
          type: 's3',
          name: 'Updated S3',
          enabled: true,
          config: {
            endpoint: 'https://s3.example',
            region: 'eu-central-1',
            bucket: 'uploads',
            accessKeyId: 'key-1',
            secretAccessKey: 'secret-1',
            forcePathStyle: false,
          },
        },
        'missing-interface-id'
      )
    ).rejects.toThrow('interface_not_found');

    expect(state.saveExternalInterfaceRecord).not.toHaveBeenCalled();
  });

  it('rejects dedicated mainserver writes and missing records after persistence reload', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);
    state.saveExternalInterfaceRecord.mockResolvedValue(undefined);
    state.loadExternalInterfaceRecordById.mockResolvedValue(null);

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mainserver',
        name: 'Mainserver',
        enabled: true,
        config: {
          graphqlBaseUrl: 'https://mainserver.example/graphql',
          oauthTokenUrl: 'https://mainserver.example/oauth/token',
        },
      })
    ).rejects.toThrow('mainserver_interfaces_use_dedicated_endpoint');

    await expect(
      upsertStoredInterface('de-test', {
        type: 's3',
        name: 'S3 Uploads',
        enabled: true,
        config: {
          endpoint: 'https://s3.example',
          region: 'eu-central-1',
          bucket: 'uploads',
          accessKeyId: 'key-1',
          secretAccessKey: 'secret-1',
          forcePathStyle: false,
        },
      })
    ).rejects.toThrow('interface_not_found');
  });

  it('rejects deleting dedicated mainserver-backed records through the generic delete path', async () => {
    const { deleteStoredInterface } = await import('./instance-interfaces-server');

    await expect(deleteStoredInterface('de-test', 'sva-mainserver:de-test')).rejects.toThrow(
      'mainserver_interfaces_use_dedicated_endpoint'
    );

    expect(state.deleteExternalInterfaceRecord).not.toHaveBeenCalled();
  });

  it('derives deterministic health results for disabled, incomplete and unchecked entries', async () => {
    const { checkStoredInterfaceHealth } = await import('./instance-interfaces-server');

    const disabled = {
      id: 's3-1',
      instanceId: 'de-test',
      type: 's3',
      name: 'S3 Disabled',
      enabled: false,
      config: {
        endpoint: '',
        region: 'eu-central-1',
        bucket: '',
        accessKeyId: '',
        secretAccessKey: '',
        forcePathStyle: false,
      },
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    } as const;
    const brokenSupabase = {
      id: 'supabase-1',
      instanceId: 'de-test',
      type: 'supabase',
      name: 'Supabase Broken',
      enabled: true,
      config: {
        projectUrl: '',
        schemaName: 'public',
        databaseUrl: '',
        serviceRoleKey: 'secret',
      },
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    } as const;
    const missingSupabaseSecrets = {
      id: 'supabase-2',
      instanceId: 'de-test',
      type: 'supabase',
      name: 'Supabase Incomplete',
      enabled: true,
      config: {
        projectUrl: 'https://project.supabase.co',
        schemaName: 'public',
        databaseUrl: '',
        serviceRoleKey: '',
      },
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    } as const;
    const validS3 = {
      id: 's3-2',
      instanceId: 'de-test',
      type: 's3',
      name: 'S3 Ready',
      enabled: true,
      config: {
        endpoint: 'https://s3.example',
        region: 'eu-central-1',
        bucket: 'uploads',
        accessKeyId: 'key-1',
        forcePathStyle: false,
      },
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    } as const;

    expect(checkStoredInterfaceHealth(disabled).status).toBe('disabled');
    expect(checkStoredInterfaceHealth(brokenSupabase)).toEqual(
      expect.objectContaining({
        status: 'error',
        statusMessage: expect.stringContaining('Project URL erforderlich'),
      })
    );
    expect(checkStoredInterfaceHealth(missingSupabaseSecrets)).toEqual(
      expect.objectContaining({
        status: 'error',
        statusMessage: expect.stringContaining('Direkte DB-URL erforderlich'),
      })
    );
    expect(checkStoredInterfaceHealth(validS3)).toEqual(
      expect.objectContaining({
        status: 'unknown',
        statusMessage: 'S3-Verbindungsprüfung ausstehend.',
      })
    );

    expect(
      checkStoredInterfaceHealth({
        id: 'map-1',
        instanceId: 'de-test',
        type: 'mapGeocoding',
        name: 'POI-Karte',
        enabled: true,
        config: {
          provider: 'geoapify',
          styleUrl: '',
          autocompleteEnabled: true,
          geocodeEnabled: true,
          reverseGeocodeEnabled: true,
          suggestEndpoint: '',
          geocodeEndpoint: '',
          reverseGeocodeEndpoint: '',
          requestTimeoutMs: '2500',
          rateLimitPerMinute: '90',
          killSwitchEnabled: false,
        },
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      })
    ).toEqual(
      expect.objectContaining({
        status: 'error',
        statusMessage: expect.stringContaining('Style-URL erforderlich'),
      })
    );
  });

  it('preserves persisted health metadata for disabled and visible-status-backed entries', async () => {
    const { checkStoredInterfaceHealth } = await import('./instance-interfaces-server');

    const disabledWithMetadata = {
      id: 's3-1',
      instanceId: 'de-test',
      type: 's3',
      name: 'S3 Disabled',
      enabled: false,
      config: {
        endpoint: 'https://s3.example',
        region: 'eu-central-1',
        bucket: 'uploads',
        accessKeyId: 'key-1',
        secretAccessKey: '',
        forcePathStyle: false,
      },
      visibleStatus: 'disabled',
      lastCheckedAt: '2026-05-12T08:00:00.000Z',
      lastCheckErrorCode: 'disabled_by_admin',
      lastCheckErrorMessage: 'Administrative Sperre',
      createdAt: '2026-05-12T08:00:00.000Z',
      updatedAt: '2026-05-12T08:00:00.000Z',
    } as const;
    const visibleStatusError = {
      id: 'supabase-1',
      instanceId: 'de-test',
      type: 'supabase',
      name: 'Supabase Broken',
      enabled: true,
      config: {
        projectUrl: 'https://project.supabase.co',
        schemaName: 'public',
        databaseUrl: '',
        serviceRoleKey: '',
      },
      visibleStatus: 'not_configured',
      lastCheckedAt: '2026-05-12T08:05:00.000Z',
      lastCheckErrorCode: 'not_configured',
      lastCheckErrorMessage: 'Secret fehlt',
      createdAt: '2026-05-12T08:05:00.000Z',
      updatedAt: '2026-05-12T08:05:00.000Z',
    } as const;

    expect(checkStoredInterfaceHealth(disabledWithMetadata)).toEqual(
      expect.objectContaining({
        status: 'disabled',
        errorCode: 'disabled_by_admin',
        statusMessage: 'Administrative Sperre',
      })
    );
    expect(checkStoredInterfaceHealth(visibleStatusError)).toEqual(
      expect.objectContaining({
        status: 'error',
        errorCode: 'not_configured',
        statusMessage: 'Secret fehlt',
      })
    );
  });

  it('rejects invalid mail transport drafts before persistence', async () => {
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mailTransport',
        name: 'Mail-Transport',
        enabled: true,
        config: {
          transportId: 'mail-1',
          host: '',
          port: '587',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          password: 'secret',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
      })
    ).rejects.toThrow('invalid_config');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mailTransport',
        name: 'Mail-Transport',
        enabled: true,
        config: {
          transportId: 'mail-1',
          host: 'https://api.mail.example',
          port: '587',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          password: 'secret',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
      })
    ).rejects.toThrow('invalid_config');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mailTransport',
        name: 'Mail-Transport',
        enabled: true,
        config: {
          transportId: 'mail-1',
          host: '',
          port: '587',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          password: 'secret',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
      })
    ).rejects.toThrow('invalid_config');

    await expect(
      upsertStoredInterface('de-test', {
        type: 'mailTransport',
        name: 'Mail-Transport',
        enabled: true,
        config: {
          transportId: 'mail-1',
          host: 'smtp.example.org',
          port: '0',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          password: 'secret',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
      })
    ).rejects.toThrow('invalid_config');

    expect(state.saveExternalInterfaceRecord).not.toHaveBeenCalled();
  });

  it('maps stored mail transport rows and derives health for SMTP and legacy provider transports', async () => {
    state.listExternalInterfaceRecords.mockResolvedValue([
      {
        id: 'mail-provider-1',
        instanceId: 'de-test',
        typeKey: 'mail_transport',
        ownerKind: 'host',
        ownerId: 'host',
        displayName: 'Provider Mail',
        alias: 'provider-mail',
        enabled: true,
        isDefault: true,
        category: 'api',
        baseUrl: 'https://api.mail.example',
        authMode: 'oauth2',
        publicConfig: {
          transportId: 'provider-mail',
          transportType: 'provider_api',
          securityMode: 'invalid',
          authMode: 'invalid',
          endpoint: 'https://api.mail.example',
          mode: 'transactional',
          maxBatchSize: 50,
          rateLimitPerMinute: 120,
        },
        secretConfigCiphertext: 'cipher',
        statusCheckKind: 'mail_transport',
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      },
    ]);

    const { checkStoredInterfaceHealth, listStoredInterfaces } =
      await import('./instance-interfaces-server');

    await expect(listStoredInterfaces('de-test')).resolves.toEqual([
      expect.objectContaining({
        type: 'mailTransport',
        config: expect.objectContaining({
          transportType: 'provider_api',
          host: 'https://api.mail.example',
          securityMode: 'starttls',
          authMode: 'basic',
          maxBatchSize: '50',
          rateLimitPerMinute: '120',
        }),
      }),
    ]);

    expect(
      checkStoredInterfaceHealth({
        id: 'mail-smtp-1',
        instanceId: 'de-test',
        type: 'mailTransport',
        name: 'SMTP',
        enabled: true,
        config: {
          transportId: '',
          host: '',
          port: '',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      })
    ).toEqual(
      expect.objectContaining({
        status: 'error',
        statusMessage: 'Mail-Transport unvollständig (Transport-ID erforderlich).',
      })
    );

    expect(
      checkStoredInterfaceHealth({
        id: 'mail-provider-2',
        instanceId: 'de-test',
        type: 'mailTransport',
        name: 'Legacy',
        enabled: true,
        config: {
          transportId: 'provider-mail',
          host: '',
          port: '',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      })
    ).toEqual(
      expect.objectContaining({
        status: 'error',
        statusMessage: 'Mail-Transport unvollständig (SMTP-Host und Port erforderlich).',
      })
    );

    expect(
      checkStoredInterfaceHealth({
        id: 'mail-provider-3',
        instanceId: 'de-test',
        type: 'mailTransport',
        name: 'Legacy',
        enabled: true,
        config: {
          transportId: 'provider-mail',
          host: 'https://api.mail.example',
          port: '443',
          securityMode: 'starttls',
          authMode: 'basic',
          username: '',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      })
    ).toEqual(
      expect.objectContaining({
        status: 'unknown',
        statusMessage: 'Statusprüfung für Mail-Transporte ist noch nicht verfügbar.',
      })
    );
  });

  it('clears stale optional mail transport fields and incompatible transport-specific fields on update', async () => {
    let savedRecord: Record<string, unknown> | null = null;
    state.saveExternalInterfaceRecord.mockImplementation(
      async (record: Record<string, unknown>) => {
        savedRecord = record;
      }
    );
    state.loadExternalInterfaceRecordById.mockImplementation(async () => {
      if (savedRecord) {
        return {
          ...savedRecord,
          createdAt: '2026-05-12T08:00:00.000Z',
          updatedAt: '2026-05-12T08:00:00.000Z',
        };
      }

      return {
        id: 'existing-mail-id',
        instanceId: 'de-test',
        typeKey: 'mail_transport',
        ownerKind: 'host',
        ownerId: 'host',
        displayName: 'Bestehender Mail-Transport',
        alias: 'mail-1',
        enabled: true,
        isDefault: true,
        category: 'api',
        baseUrl: 'https://api.mail.example',
        authMode: 'basic',
        publicConfig: {
          transportId: 'mail-1',
          transportType: 'provider_api',
          securityMode: 'starttls',
          authMode: 'basic',
          endpoint: 'https://api.mail.example',
          mode: 'transactional',
          username: 'mailer',
          defaultFromEmail: 'noreply@example.org',
          defaultFromName: 'Abfallservice',
          defaultReplyToEmail: 'service@example.org',
          maxBatchSize: 25,
          rateLimitPerMinute: 60,
        },
        secretConfigCiphertext: undefined,
        statusCheckKind: 'mail_transport',
        visibleStatus: 'ok',
        createdAt: '2026-05-12T08:00:00.000Z',
        updatedAt: '2026-05-12T08:00:00.000Z',
      };
    });

    const { upsertStoredInterface } = await import('./instance-interfaces-server');

    await upsertStoredInterface(
      'de-test',
      {
        type: 'mailTransport',
        name: 'Mail-Transport',
        enabled: true,
        config: {
          transportId: 'mail-1',
          host: 'smtp.example.org',
          port: '587',
          securityMode: 'starttls',
          authMode: 'basic',
          username: 'mailer',
          password: 'secret-new',
          defaultFromEmail: '',
          defaultFromName: '',
          defaultReplyToEmail: '',
          maxBatchSize: '',
          rateLimitPerMinute: '',
        },
      },
      'existing-mail-id'
    );

    const persisted = state.saveExternalInterfaceRecord.mock.calls[0]?.[0] as
      { publicConfig: Record<string, unknown> } | undefined;
    expect(persisted?.publicConfig).toMatchObject({
      transportType: 'smtp',
      host: 'smtp.example.org',
      port: 587,
    });
    expect(persisted?.publicConfig.defaultFromEmail).toBeUndefined();
    expect(persisted?.publicConfig.defaultFromName).toBeUndefined();
    expect(persisted?.publicConfig.defaultReplyToEmail).toBeUndefined();
    expect(persisted?.publicConfig.maxBatchSize).toBeUndefined();
    expect(persisted?.publicConfig.rateLimitPerMinute).toBeUndefined();
    expect(persisted?.publicConfig.endpoint).toBeUndefined();
    expect(persisted?.publicConfig.mode).toBeUndefined();
  });
});

describe('managed Mapstick target immutability', () => {
  const draft = () => ({
    ...createMapGeocodingDraft(),
    config: {
      ...createMapGeocodingDraft().config,
      provider: 'mapstick' as const,
      styleUrl: 'https://maps.example/styles/osm-bright/style.json',
      suggestEndpoint: 'https://maps.example/api/',
      geocodeEndpoint: 'https://maps.example/api/',
      reverseGeocodeEndpoint: 'https://maps.example/reverse',
      apiKey: '',
    },
  });
  const existing = () => ({
    id: 'managed-map',
    instanceId: 'tenant-a',
    typeKey: 'map_geocoding',
    ownerKind: 'host' as const,
    ownerId: 'host',
    displayName: 'Mapstick',
    alias: 'operator-mapstick',
    enabled: true,
    isDefault: true,
    category: 'api' as const,
    statusCheckKind: 'map_geocoding',
    visibleStatus: 'unknown' as const,
    publicConfig: draft().config,
  });
  const input = () => ({
    instanceId: 'tenant-a',
    interfaceId: 'managed-map',
    draft: draft(),
    existing: existing(),
    hasDefaultRecord: false,
    previousSecrets: {},
  });
  it('rejects Mapstick creation and switching another provider to Mapstick', async () => {
    const { buildMapGeocodingRecord: build } =
      await import('./instance-interface-map-record.server');
    expect(() => build({ ...input(), existing: null })).toThrow('invalid_config');
    expect(() =>
      build({ ...input(), existing: { ...existing(), publicConfig: { provider: 'custom' } } })
    ).toThrow('invalid_config');
  });
  it.each(['styleUrl', 'suggestEndpoint', 'geocodeEndpoint', 'reverseGeocodeEndpoint'] as const)(
    'rejects changing the provisioned %s',
    async (field) => {
      const { buildMapGeocodingRecord: build } =
        await import('./instance-interface-map-record.server');
      const value = input();
      value.draft.config[field] = 'https://other.example/styles/osm-bright/style.json';
      expect(() => build(value)).toThrow('invalid_config');
    }
  );
  it('allows runtime changes while keeping the provisioned targets', async () => {
    const { buildMapGeocodingRecord: build } =
      await import('./instance-interface-map-record.server');
    const value = input();
    value.draft.enabled = false;
    value.draft.config.killSwitchEnabled = true;
    value.draft.config.rateLimitPerMinute = '12';
    value.draft.config.requestTimeoutMs = '5000';
    expect(build(value)).toMatchObject({
      enabled: false,
      publicConfig: {
        provider: 'mapstick',
        styleUrl: value.existing.publicConfig.styleUrl,
        killSwitchEnabled: true,
        rateLimitPerMinute: 12,
        requestTimeoutMs: 5000,
      },
    });
  });
});
