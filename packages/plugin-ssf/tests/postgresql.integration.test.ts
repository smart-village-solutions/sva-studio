import { Pool } from 'pg';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  claimSsfAuthorizationProjection,
  confirmSsfAuthorizationProjectionReadBack,
  createPostgresSsfAuthorizationProjectionStore,
  createSsfConfigurationRevision,
  createSsfAuthorizationRevision,
  hasReadySsfAuthorizationProjectionSubjects,
  markSsfAuthorizationProjectionReady,
  provisionSsfTenant,
  readSsfConfigurationOverrides,
  readReadySsfAuthorizationRevision,
  readSsfTenant,
  resolveSsfRuntimeConfiguration,
  stageSsfAuthorizationProjection,
  SSF_AUTHORIZATION_PROJECTION_VERSION,
  upsertSsfTenantLocale,
  upsertSsfTenantSettings,
} from '../src/runtime.js';
import {
  readSsfInstallationContentV2,
  readSsfSystemContentV2,
  readSsfTenantContentV2,
  replaceSsfSystemContentV2 as replaceSystem,
  writeSsfTenantContentV2 as writeTenant,
  createSsfAdminContentRevision,
  SsfContentRevisionConflict,
  type SsfTenantContentV2,
} from '../src/content-v2-repository.js';
import { ssfRuntimeContentV2FieldsSchema } from '../src/content-v2-contracts.js';
import { normalizeSsfLocale } from '../src/contracts.js';
import { resolveSsfRuntimeContentV2 } from '../src/content-v2.js';

// Existing integration scenarios acquire explicit baselines just like a browser GET.
const replaceSsfSystemContentV2 = async (pool: Pool, input: Parameters<typeof replaceSystem>[1]) =>
  replaceSystem(pool, input, {
    expectedRevision: createSsfAdminContentRevision('platform', await readSsfSystemContentV2(pool)),
  });
const writeSsfTenantContentV2 = async (pool: Pool, instanceId: string, input: unknown) =>
  writeTenant(pool, instanceId, input, {
    expectedRevision: createSsfAdminContentRevision(
      instanceId,
      await readSsfTenantContentV2(pool, instanceId)
    ),
  });

const rootDatabaseUrl = process.env['SSF_TEST_ROOT_DATABASE_URL'];
const tenantDatabaseUrl = process.env['SSF_TEST_TENANT_DATABASE_URL'];
const hasDatabase = Boolean(rootDatabaseUrl && tenantDatabaseUrl);

describe.skipIf(!hasDatabase)('SSF PostgreSQL tenant isolation', () => {
  const rootPool = new Pool({ connectionString: rootDatabaseUrl });
  const tenantPool = new Pool({ connectionString: tenantDatabaseUrl });

  beforeAll(async () => {
    await provisionSsfTenant(rootPool, 'tenant-a');
    await provisionSsfTenant(rootPool, 'tenant-b');
    await upsertSsfTenantSettings(rootPool, {
      instanceId: 'tenant-a',
      defaultLocale: 'de-DE',
      customBrandingAllowed: false,
      conversationContentStorageAllowed: false,
      conversationContentStorageMode: 'disabled',
      logoMediaReference: null,
      iconMediaReference: null,
    });
    await upsertSsfTenantSettings(rootPool, {
      instanceId: 'tenant-b',
      defaultLocale: 'en',
      customBrandingAllowed: true,
      conversationContentStorageAllowed: true,
      conversationContentStorageMode: 'ask',
      logoMediaReference: null,
      iconMediaReference: null,
    });
    await upsertSsfTenantLocale(rootPool, {
      instanceId: 'tenant-a',
      locale: 'de-DE',
      enabled: true,
    });
    await upsertSsfTenantLocale(rootPool, {
      instanceId: 'tenant-b',
      locale: 'en',
      enabled: true,
    });
  });

  it('provisions exactly one stable tenant record for repeated requests', async () => {
    const first = await provisionSsfTenant(rootPool, 'tenant-a');
    const second = await provisionSsfTenant(rootPool, 'tenant-a');

    expect(second).toEqual(first);
    expect(first).toMatchObject({
      instanceId: 'tenant-a',
      status: 'prepared',
      revision: 1,
    });
    const count = await rootPool.query<{ count: string }>(
      'SELECT count(*) FROM ssf.tenants WHERE instance_id = $1',
      ['tenant-a']
    );
    expect(count.rows[0]?.count).toBe('1');
    await expect(
      rootPool.query("UPDATE ssf.tenants SET status = 'active' WHERE instance_id = 'tenant-a'")
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      rootPool.query(
        "UPDATE ssf.tenants SET instance_id = 'tenant-renamed' WHERE instance_id = 'tenant-a'"
      )
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      rootPool.query("UPDATE ssf.tenants SET created_at = now() WHERE instance_id = 'tenant-a'")
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      rootPool.query("DELETE FROM ssf.tenants WHERE instance_id = 'tenant-a'")
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('isolates tenant records through read-only RLS access', async () => {
    await expect(readSsfTenant(tenantPool, 'tenant-a')).resolves.toMatchObject({
      instanceId: 'tenant-a',
      status: 'prepared',
    });
    await expect(readSsfTenant(tenantPool, 'tenant-b')).resolves.toMatchObject({
      instanceId: 'tenant-b',
      status: 'prepared',
    });

    const client = await tenantPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true);', ['app.instance_id', 'tenant-a']);
      const visible = await client.query<{ instance_id: string }>(
        'SELECT instance_id FROM ssf.tenants ORDER BY instance_id'
      );
      expect(visible.rows).toEqual([{ instance_id: 'tenant-a' }]);
      await expect(
        client.query("INSERT INTO ssf.tenants (instance_id) VALUES ('tenant-b')")
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    await Promise.all([rootPool.end(), tenantPool.end()]);
  });

  it('returns only rows from the transaction-local tenant', async () => {
    const tenantA = await readSsfConfigurationOverrides(tenantPool, 'tenant-a');
    const tenantB = await readSsfConfigurationOverrides(tenantPool, 'tenant-b');

    expect(tenantA.tenantSettings?.defaultLocale).toBe('de-DE');
    expect(tenantA.tenantLocales.map((entry) => entry.locale)).toEqual(['de-DE']);
    expect(tenantB.tenantSettings?.defaultLocale).toBe('en');
    expect(tenantB.tenantLocales.map((entry) => entry.locale)).toEqual(['en']);
  });

  it('enforces RLS even when a query omits the repository predicate', async () => {
    const client = await tenantPool.connect();
    try {
      await client.query('BEGIN READ ONLY');
      await client.query('SELECT set_config($1, $2, true);', ['app.instance_id', 'tenant-a']);
      const result = await client.query<{ instance_id: string }>(
        'SELECT instance_id FROM ssf.tenant_settings ORDER BY instance_id'
      );
      expect(result.rows).toEqual([{ instance_id: 'tenant-a' }]);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('persists V2 installation and tenant content with a legacy tenant icon through scoped roles', async () => {
    const installation = JSON.parse(
      readFileSync(
        new URL('../../../docs/api/ssf-installation-content-v2.example.json', import.meta.url),
        'utf8'
      )
    ) as Record<string, unknown>;
    const runtime = JSON.parse(
      readFileSync(
        new URL('../../../docs/api/ssf-runtime-configuration-v2.example.json', import.meta.url),
        'utf8'
      )
    ) as Record<string, unknown>;
    delete installation['contractVersion'];
    delete installation['configurationRevision'];
    delete runtime['contractVersion'];
    delete runtime['configurationRevision'];
    delete runtime['tenant'];
    const installationFields = installation;
    const runtimeFields = runtime;
    await replaceSsfSystemContentV2(rootPool, {
      installation: installationFields as Parameters<
        typeof replaceSsfSystemContentV2
      >[1]['installation'],
      runtimeTemplate: runtimeFields as Parameters<
        typeof replaceSsfSystemContentV2
      >[1]['runtimeTemplate'],
    });
    expect(await readSsfInstallationContentV2(tenantPool)).toMatchObject(installationFields);
    const icon = {
      url: 'https://example.org/legacy-tenant-icon.svg',
      alternativeText: 'Legacy tenant icon',
    };
    await writeSsfTenantContentV2(tenantPool, 'tenant-a', { branding: { icon } });
    const saved = await readSsfTenantContentV2(tenantPool, 'tenant-a');
    await writeSsfTenantContentV2(tenantPool, 'tenant-a', {
      ...saved.overrides,
      staff: { dashboard: { headline: 'Tenant A' } },
    });
    const [a, b] = await Promise.all([
      readSsfTenantContentV2(tenantPool, 'tenant-a'),
      readSsfTenantContentV2(tenantPool, 'tenant-b'),
    ]);
    expect(a.overrides).toMatchObject({
      branding: { icon },
      staff: { dashboard: { headline: 'Tenant A' } },
    });
    expect(b.overrides).toBeNull();
    expect(
      resolveSsfRuntimeContentV2({
        tenant: { id: 'tenant-a', displayName: 'A', timeZone: 'Europe/Berlin' },
        template: a.runtimeTemplate,
        overrides: a.overrides,
      })
    ).toMatchObject({ branding: { icon }, staff: { dashboard: { headline: 'Tenant A' } } });
  });

  it('lets tenant B save while tenant A holds the template guard and waits for its row', async () => {
    const baselineA = await readSsfTenantContentV2(tenantPool, 'tenant-a');
    const baselineB = await readSsfTenantContentV2(tenantPool, 'tenant-b');
    const writerPool = new Pool({ connectionString: tenantDatabaseUrl, statement_timeout: 2000 });
    const rowGuard = await rootPool.connect();
    let pendingA: Promise<SsfTenantContentV2> | undefined;
    try {
      await rowGuard.query('BEGIN');
      await rowGuard.query(
        "SELECT 1 FROM ssf.tenant_settings WHERE instance_id = 'tenant-a' FOR UPDATE"
      );
      const tenantAReachedValidation = Promise.withResolvers<void>();
      pendingA = writeTenant(writerPool, 'tenant-a', baselineA.overrides ?? {}, {
        expectedRevision: createSsfAdminContentRevision('tenant-a', baselineA),
        validate: () => tenantAReachedValidation.resolve(),
      });
      // If A fails before validation, surface that error instead of waiting for the signal.
      await Promise.race([tenantAReachedValidation.promise, pendingA]);
      const result = await rowGuard.query<{ acquired: boolean }>(
        "SELECT pg_try_advisory_xact_lock(hashtextextended('ssf.content.v2', 0)) AS acquired"
      );
      expect(result.rows[0]?.acquired).toBe(false);
      await expect(
        writeTenant(
          writerPool,
          'tenant-b',
          { staff: { dashboard: { headline: 'Independent' } } },
          {
            expectedRevision: createSsfAdminContentRevision('tenant-b', baselineB),
          }
        )
      ).resolves.toMatchObject({
        overrides: { staff: { dashboard: { headline: 'Independent' } } },
      });
    } finally {
      try {
        await rowGuard.query('ROLLBACK');
        await pendingA;
        await rootPool.query(
          'UPDATE ssf.tenant_settings SET runtime_content_v2 = $1 WHERE instance_id = $2',
          [baselineB.overrides, 'tenant-b']
        );
      } finally {
        rowGuard.release();
        await writerPool.end();
      }
    }
  });

  it('serializes two independent database clients and rejects stale tenant/template revisions', async () => {
    const baseline = await readSsfTenantContentV2(tenantPool, 'tenant-a');
    const expectedRevision = createSsfAdminContentRevision('tenant-a', baseline);
    const results = await Promise.allSettled([
      writeTenant(
        tenantPool,
        'tenant-a',
        { ...baseline.overrides, branding: { logo: null } },
        { expectedRevision }
      ),
      writeTenant(
        tenantPool,
        'tenant-a',
        { ...baseline.overrides, branding: { icon: null } },
        { expectedRevision }
      ),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.status === 'rejected' && rejected.reason).toBeInstanceOf(
      SsfContentRevisionConflict
    );
    await writeSsfTenantContentV2(tenantPool, 'tenant-a', baseline.overrides ?? {});
    const root = await readSsfSystemContentV2(rootPool);
    if (!root.runtimeTemplate) throw new Error('missing_test_template');
    const tenantBeforeTemplate = await readSsfTenantContentV2(tenantPool, 'tenant-a');
    await replaceSsfSystemContentV2(rootPool, {
      installation: null,
      runtimeTemplate: {
        ...root.runtimeTemplate,
        staff: {
          ...root.runtimeTemplate.staff,
          dashboard: {
            ...root.runtimeTemplate.staff.dashboard,
            headline: 'Concurrent template change',
          },
        },
      },
    });
    await expect(
      writeTenant(tenantPool, 'tenant-a', baseline.overrides ?? {}, {
        expectedRevision: createSsfAdminContentRevision('tenant-a', tenantBeforeTemplate),
      })
    ).rejects.toBeInstanceOf(SsfContentRevisionConflict);
    await expect(
      replaceSystem(
        rootPool,
        { installation: root.installation, runtimeTemplate: root.runtimeTemplate },
        {
          expectedRevision: createSsfAdminContentRevision('platform', root),
        }
      )
    ).rejects.toBeInstanceOf(SsfContentRevisionConflict);
    await replaceSsfSystemContentV2(rootPool, root);
  });

  it('persists recording overrides, reset inheritance and invalid-write rollback across tenants', async () => {
    const system = await readSsfSystemContentV2(rootPool);
    const previousA = await readSsfTenantContentV2(rootPool, 'tenant-a');
    const previousB = await readSsfTenantContentV2(rootPool, 'tenant-b');
    if (!system.runtimeTemplate) throw new Error('missing_test_template');
    const template = {
      ...system.runtimeTemplate,
      recording: {
        legalBasis: 'consent' as const,
        signature: 'optional' as const,
        idCheck: 'off' as const,
        verificationRequired: true,
        recoveryMode: 'standard' as const,
        timestampAuthorityUrl: 'https://tsa.example.org/tsr',
        auditRetentionHours: 8760,
        retentionHours: 720,
      },
    };
    const effective = async (id: string) => {
      const saved = await readSsfTenantContentV2(tenantPool, id);
      return resolveSsfRuntimeContentV2({
        tenant: { id, displayName: id, timeZone: 'Europe/Berlin' },
        template: saved.runtimeTemplate,
        overrides: saved.overrides,
      });
    };
    try {
      await replaceSsfSystemContentV2(rootPool, { installation: null, runtimeTemplate: template });
      await writeSsfTenantContentV2(tenantPool, 'tenant-a', {
        recording: { enabled: true, retentionHours: 241 },
      });
      await writeSsfTenantContentV2(tenantPool, 'tenant-b', {
        recording: { enabled: false, retentionHours: 1440 },
      });
      expect((await effective('tenant-a')).recording).toMatchObject({
        enabled: true,
        retentionHours: 241,
      });
      expect((await effective('tenant-b')).recording).toMatchObject({
        enabled: false,
        retentionHours: 1440,
      });
      await expect(
        writeSsfTenantContentV2(tenantPool, 'tenant-a', { recording: { retentionHours: 8761 } })
      ).rejects.toThrow();
      expect((await effective('tenant-a')).recording?.retentionHours).toBe(241);
      await writeSsfTenantContentV2(tenantPool, 'tenant-a', { recording: { enabled: true } });
      expect((await effective('tenant-a')).recording?.retentionHours).toBe(720);
      await writeSsfTenantContentV2(tenantPool, 'tenant-a', {
        recording: { enabled: true, auditRetentionHours: 800 },
      });
      await expect(
        replaceSsfSystemContentV2(rootPool, {
          installation: null,
          runtimeTemplate: {
            ...template,
            recording: { ...template.recording, retentionHours: 1440 },
          },
        })
      ).rejects.toMatchObject({ affectedTenants: ['tenant-a'] });
      expect(
        (await readSsfSystemContentV2(rootPool)).runtimeTemplate?.recording?.retentionHours
      ).toBe(720);
      await expect(
        writeSsfTenantContentV2(tenantPool, 'tenant-a', {
          recording: { enabled: true, retentionHours: 9000 },
        })
      ).rejects.toThrow();
      expect((await effective('tenant-b')).recording?.retentionHours).toBe(1440);
    } finally {
      await writeSsfTenantContentV2(rootPool, 'tenant-a', previousA.overrides ?? {});
      await writeSsfTenantContentV2(rootPool, 'tenant-b', previousB.overrides ?? {});
      await replaceSsfSystemContentV2(rootPool, {
        installation: null,
        runtimeTemplate: system.runtimeTemplate,
      });
    }
  });

  it('rejects a runtime template larger than the response limit before writing it', async () => {
    const before = await readSsfSystemContentV2(rootPool);
    const runtime = JSON.parse(
      readFileSync(
        new URL('../../../docs/api/ssf-runtime-configuration-v2.example.json', import.meta.url),
        'utf8'
      )
    ) as Record<string, unknown>;
    delete runtime['contractVersion'];
    delete runtime['configurationRevision'];
    delete runtime['tenant'];
    const template = ssfRuntimeContentV2FieldsSchema.parse(runtime);
    const language = template.guestLanguages[0];
    if (!language) throw new Error('ssf_v2_test_language_missing');
    const longHtml = `<p>${'x'.repeat(65_529)}</p>`;
    const locales = Array.from(
      { length: 26 * 26 },
      (_, index) =>
        `en-${String.fromCharCode(65 + Math.floor(index / 26))}${String.fromCharCode(65 + (index % 26))}`
    )
      .filter((candidate) => normalizeSsfLocale(candidate) === candidate)
      .slice(0, 30);
    const oversized = {
      ...template,
      guestLanguages: locales.map((locale) => ({
        ...language,
        locale,
        guest: { ...language.guest, explanationHtml: longHtml, storageQuestionHtml: null },
        feedback: {
          ...language.feedback,
          noticeHtml: longHtml,
          questions: Array.from({ length: 20 }, (_, index) => ({
            id: `question${index}`,
            type: 'longText' as const,
            question: 'Q'.repeat(500),
            placeholder: 'P'.repeat(500),
          })),
        },
      })),
    };

    await expect(
      replaceSsfSystemContentV2(rootPool, {
        installation: null,
        runtimeTemplate: oversized,
      })
    ).rejects.toThrow('ssf_v2_response_too_large');
    expect(await readSsfSystemContentV2(rootPool)).toEqual(before);
  });

  it('persists legal wording through scoped repositories without leaking a tenant override', async () => {
    const system = await readSsfSystemContentV2(rootPool);
    const before = await readSsfTenantContentV2(rootPool, 'tenant-a');
    const other = await readSsfTenantContentV2(tenantPool, 'tenant-b');
    if (!system.runtimeTemplate) throw new Error('ssf_test_template_missing');
    const template = {
      ...system.runtimeTemplate,
      legalTexts: {
        sourceLocale: 'de-DE',
        version: 'integration-draft',
        localizations: [
          {
            locale: 'de-DE',
            mode2Consent: {
              headline: 'Recording consent',
              bodyHtml: '<p>Template wording</p>',
              acceptLabel: 'Agree',
              declineLabel: 'Decline',
            },
            mode3Consent: null,
            guestRecordingRelease: null,
            staffRecordingRelease: null,
            recordingStatus: null,
          },
        ],
      },
    };
    try {
      await replaceSsfSystemContentV2(rootPool, { installation: null, runtimeTemplate: template });
      await writeSsfTenantContentV2(rootPool, 'tenant-a', {
        legalTexts: {
          localizations: [
            {
              locale: 'de-DE',
              mode2Consent: {
                bodyHtml: '<p onclick="bad()">Tenant wording</p><script>bad()</script>',
              },
            },
          ],
        },
      });
      const saved = await readSsfTenantContentV2(tenantPool, 'tenant-a');
      const effective = resolveSsfRuntimeContentV2({
        tenant: { id: 'tenant-a', displayName: 'A', timeZone: 'Europe/Berlin' },
        template: saved.runtimeTemplate,
        overrides: saved.overrides,
      });
      expect(effective.legalTexts?.localizations[0]?.mode2Consent?.bodyHtml).toBe(
        '<p>Tenant wording</p>'
      );
      const untouched = await readSsfTenantContentV2(tenantPool, 'tenant-b');
      expect(untouched.overrides).toEqual(other.overrides);
      const otherEffective = resolveSsfRuntimeContentV2({
        tenant: { id: 'tenant-b', displayName: 'B', timeZone: 'Europe/Berlin' },
        template: untouched.runtimeTemplate,
        overrides: untouched.overrides,
      });
      expect(otherEffective.legalTexts?.localizations[0]?.mode2Consent?.bodyHtml).toBe(
        '<p>Template wording</p>'
      );
    } finally {
      await writeSsfTenantContentV2(rootPool, 'tenant-a', before.overrides ?? {});
      await replaceSsfSystemContentV2(rootPool, {
        installation: null,
        runtimeTemplate: system.runtimeTemplate,
      });
    }
  });

  it('rejects a cross-tenant write and invalid oversized HTML', async () => {
    const tenantClient = await tenantPool.connect();
    try {
      await tenantClient.query('BEGIN');
      await tenantClient.query('SELECT set_config($1, $2, true);', ['app.instance_id', 'tenant-a']);
      await expect(
        tenantClient.query(
          `INSERT INTO ssf.tenant_locales (instance_id, locale, enabled)
           VALUES ('tenant-b', 'de-DE', true)`
        )
      ).rejects.toMatchObject({ code: '42501' });
      await tenantClient.query('ROLLBACK');
    } finally {
      tenantClient.release();
    }

    await expect(
      rootPool.query(
        `INSERT INTO ssf.server_locales (locale, authenticated_home_explanation_html)
         VALUES ($1, $2)`,
        ['fr', '💬'.repeat(16_385)]
      )
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('makes a committed write visible with a new effective revision on the next read', async () => {
    const mediaResolver = {
      resolve: async () => {
        throw new Error('No media reference expected.');
      },
    };
    const beforeOverrides = await readSsfConfigurationOverrides(tenantPool, 'tenant-a');
    const before = await resolveSsfRuntimeConfiguration({
      tenant: {
        id: 'tenant-a',
        displayName: 'Tenant A',
        timeZone: 'Europe/Berlin',
      },
      ...beforeOverrides,
      mediaResolver,
    });

    await upsertSsfTenantLocale(tenantPool, {
      instanceId: 'tenant-a',
      locale: 'de-DE',
      enabled: true,
      authenticatedHomeExplanationHtml: '<p>Unmittelbar geändert</p>',
    });

    const afterOverrides = await readSsfConfigurationOverrides(tenantPool, 'tenant-a');
    const after = await resolveSsfRuntimeConfiguration({
      tenant: {
        id: 'tenant-a',
        displayName: 'Tenant A',
        timeZone: 'Europe/Berlin',
      },
      ...afterOverrides,
      mediaResolver,
    });

    expect(after.localization.locales[0]?.authenticatedHomeExplanationHtml).toBe(
      '<p>Unmittelbar geändert</p>'
    );
    expect(createSsfConfigurationRevision(after)).not.toBe(createSsfConfigurationRevision(before));
  });

  it('publishes an authorization revision after read-back without claiming session revocation', async () => {
    const desired = {
      contractVersion: SSF_AUTHORIZATION_PROJECTION_VERSION,
      instanceId: 'tenant-a',
      subjects: [
        {
          subject: 'user-a',
          roles: ['user' as const],
          permissions: ['ssf.configuration.tenant.read' as const],
        },
      ],
    };
    const state = await stageSsfAuthorizationProjection(rootPool, desired);
    const revision = createSsfAuthorizationRevision(desired);

    await expect(readReadySsfAuthorizationRevision(tenantPool, 'tenant-a')).resolves.toBeNull();
    expect(
      await claimSsfAuthorizationProjection(rootPool, {
        instanceId: 'tenant-a',
        generation: state.generation,
        desiredRevision: revision,
      })
    ).toBe(true);
    expect(
      await confirmSsfAuthorizationProjectionReadBack(rootPool, {
        desired,
        readBack: desired,
        generation: state.generation,
      })
    ).toBe(true);
    await expect(readReadySsfAuthorizationRevision(tenantPool, 'tenant-a')).resolves.toBeNull();
    expect(
      await markSsfAuthorizationProjectionReady(rootPool, {
        instanceId: 'tenant-a',
        generation: state.generation,
        authorizationRevision: revision,
      })
    ).toBe(true);
    await expect(readReadySsfAuthorizationRevision(tenantPool, 'tenant-a')).resolves.toBe(revision);
    await expect(hasReadySsfAuthorizationProjectionSubjects(tenantPool, 'tenant-a')).resolves.toBe(
      true
    );
    await expect(readReadySsfAuthorizationRevision(tenantPool, 'tenant-b')).resolves.toBeNull();
    const persisted = await rootPool.query<{
      sessions_revoked_revision: string | null;
      sessions_revoked_at: Date | null;
    }>(
      `SELECT sessions_revoked_revision, sessions_revoked_at
         FROM ssf.authorization_projections
        WHERE instance_id = $1`,
      ['tenant-a']
    );
    expect(persisted.rows[0]).toEqual({
      sessions_revoked_revision: null,
      sessions_revoked_at: null,
    });

    // A live drift probe must be able to withdraw previously published readiness.
    expect(
      await claimSsfAuthorizationProjection(rootPool, {
        instanceId: 'tenant-a',
        generation: state.generation,
        desiredRevision: revision,
      })
    ).toBe(true);
    await expect(readReadySsfAuthorizationRevision(tenantPool, 'tenant-a')).resolves.toBeNull();
    await expect(hasReadySsfAuthorizationProjectionSubjects(tenantPool, 'tenant-a')).resolves.toBe(
      false
    );
    expect(
      await claimSsfAuthorizationProjection(rootPool, {
        instanceId: 'tenant-b',
        generation: state.generation,
        desiredRevision: revision,
      })
    ).toBe(false);

    const desiredSubject = desired.subjects[0];
    if (!desiredSubject) throw new Error('projection fixture requires a subject');
    await stageSsfAuthorizationProjection(rootPool, {
      ...desired,
      subjects: [{ ...desiredSubject, permissions: [] }],
    });
    await expect(readReadySsfAuthorizationRevision(tenantPool, 'tenant-a')).resolves.toBeNull();

    const empty = { ...desired, subjects: [] };
    const emptyState = await stageSsfAuthorizationProjection(rootPool, empty);
    const emptyRevision = createSsfAuthorizationRevision(empty);
    expect(
      await claimSsfAuthorizationProjection(rootPool, {
        instanceId: 'tenant-a',
        generation: emptyState.generation,
        desiredRevision: emptyRevision,
      })
    ).toBe(true);
    expect(
      await confirmSsfAuthorizationProjectionReadBack(rootPool, {
        desired: empty,
        readBack: empty,
        generation: emptyState.generation,
      })
    ).toBe(true);
    expect(
      await markSsfAuthorizationProjectionReady(rootPool, {
        instanceId: 'tenant-a',
        generation: emptyState.generation,
        authorizationRevision: emptyRevision,
      })
    ).toBe(true);
    await expect(readReadySsfAuthorizationRevision(tenantPool, 'tenant-a')).resolves.toBe(
      emptyRevision
    );
    await expect(hasReadySsfAuthorizationProjectionSubjects(tenantPool, 'tenant-a')).resolves.toBe(
      false
    );
  });

  it.each(['ready', 'blocked'] as const)(
    'invalidates %s evidence when only the authorization contract revision changes',
    async (status) => {
      const desired = {
        contractVersion: SSF_AUTHORIZATION_PROJECTION_VERSION,
        instanceId: `revision-change-${status}`,
        subjects: [
          {
            subject: 'existing-user',
            roles: ['user' as const],
            permissions: ['ssf.configuration.tenant.read' as const],
          },
        ],
      };
      const initial = await stageSsfAuthorizationProjection(rootPool, desired);
      const evidenceTimestamp = new Date('2026-01-01T00:00:00Z');
      await rootPool.query(
        `UPDATE ssf.authorization_projections
            SET status = $2, confirmed_revision = desired_revision,
                confirmed_projection = desired_projection, sessions_revoked_revision = desired_revision,
                last_error_code = $3, confirmed_at = $4, sessions_revoked_at = $4
          WHERE instance_id = $1`,
        [
          desired.instanceId,
          status,
          status === 'blocked' ? 'target_readback_failed' : null,
          evidenceTimestamp,
        ]
      );
      const readEvidence = async () =>
        (
          await rootPool.query(
            `SELECT generation, status, desired_revision, desired_projection, confirmed_revision,
                confirmed_projection, sessions_revoked_revision, last_error_code,
                confirmed_at, sessions_revoked_at, confirmed_has_subjects
           FROM ssf.authorization_projections WHERE instance_id = $1`,
            [desired.instanceId]
          )
        ).rows[0];
      const unchanged = await readEvidence();
      await stageSsfAuthorizationProjection(rootPool, desired);
      expect(await readEvidence()).toEqual(unchanged);

      // Model an older deployed permission catalog with identical subject JSON.
      const oldRevision = `sha256:${'a'.repeat(64)}`;
      expect(initial.desiredRevision).not.toBe(oldRevision);
      await rootPool.query(
        `UPDATE ssf.authorization_projections
            SET desired_revision = $2, confirmed_revision = $2, sessions_revoked_revision = $2
          WHERE instance_id = $1`,
        [desired.instanceId, oldRevision]
      );
      await expect(
        readReadySsfAuthorizationRevision(tenantPool, desired.instanceId)
      ).resolves.toBeNull();
      const staged = await stageSsfAuthorizationProjection(rootPool, desired);
      expect(staged).toMatchObject({
        generation: initial.generation + 1,
        status: 'pending',
        desiredRevision: initial.desiredRevision,
        desiredProjection: desired,
        confirmedRevision: null,
        confirmedProjection: null,
        sessionsRevokedRevision: null,
        lastErrorCode: null,
      });
      expect(await readEvidence()).toMatchObject({
        confirmed_at: null,
        sessions_revoked_at: null,
        confirmed_has_subjects: false,
      });
      await expect(
        readReadySsfAuthorizationRevision(tenantPool, desired.instanceId)
      ).resolves.toBeNull();
      expect(await stageSsfAuthorizationProjection(rootPool, desired)).toEqual(staged);
      await expect(
        claimSsfAuthorizationProjection(rootPool, {
          instanceId: desired.instanceId,
          generation: initial.generation,
          desiredRevision: oldRevision,
        })
      ).resolves.toBe(false);
      await expect(
        claimSsfAuthorizationProjection(rootPool, {
          instanceId: desired.instanceId,
          generation: staged.generation,
          desiredRevision: staged.desiredRevision,
        })
      ).resolves.toBe(true);
    }
  );

  it('rejects concurrent projection work for one tenant while another proceeds', async () => {
    const store = createPostgresSsfAuthorizationProjectionStore(rootPool);
    let releaseTenantA: (() => void) | undefined;
    const tenantAGate = new Promise<void>((resolve) => {
      releaseTenantA = resolve;
    });
    let tenantAEntered = false;
    let secondTenantAEntered = false;
    let tenantBEntered = false;

    const firstTenantA = store.withTenantLock('tenant-a', async () => {
      tenantAEntered = true;
      await tenantAGate;
    });
    while (!tenantAEntered) await new Promise((resolve) => setTimeout(resolve, 5));

    const secondTenantA = store.withTenantLock('tenant-a', async () => {
      secondTenantAEntered = true;
    });
    const rejectedTenantA = expect(secondTenantA).rejects.toThrow(
      'ssf_authorization_projection_lock_unavailable'
    );
    const tenantB = store.withTenantLock('tenant-b', async () => {
      tenantBEntered = true;
    });
    await tenantB;
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(tenantBEntered).toBe(true);
    expect(secondTenantAEntered).toBe(false);
    await rejectedTenantA;

    releaseTenantA?.();
    await firstTenantA;
    await store.withTenantLock('tenant-a', async () => {
      secondTenantAEntered = true;
    });
    expect(secondTenantAEntered).toBe(true);
  });

  it('lets the next reconciliation acquire the lock after a failed unlock', async () => {
    const unlockError = new Error('test unlock failure');
    const failingPool = {
      async connect() {
        const client = await rootPool.connect();
        return {
          query: (sql: string, values: string[]) =>
            sql.startsWith('SELECT pg_advisory_unlock')
              ? Promise.reject(unlockError)
              : client.query(sql, values),
          release: (destroy?: boolean) => client.release(destroy),
        };
      },
    } as unknown as Pool;
    const failingStore = createPostgresSsfAuthorizationProjectionStore(failingPool);
    const store = createPostgresSsfAuthorizationProjectionStore(rootPool);

    await expect(failingStore.withTenantLock('tenant-a', async () => null)).rejects.toBe(
      unlockError
    );

    await expect
      .poll(async () => {
        try {
          return await store.withTenantLock('tenant-a', async () => true);
        } catch (error) {
          if (
            error instanceof Error &&
            error.message === 'ssf_authorization_projection_lock_unavailable'
          ) {
            return false;
          }
          throw error;
        }
      })
      .toBe(true);
  });
});
