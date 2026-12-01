import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  withInstanceScopedDb: vi.fn(),
}));

vi.mock('../iam-account-management/shared-runtime.js', () => ({
  withInstanceScopedDb: state.withInstanceScopedDb,
}));

import { readEffectiveSvaMainserverCredentialsWithStatus } from '../mainserver-effective-credentials.js';
import { readLeasedProvisioningOrganizationMainserverCredentials } from './organization-mainserver-leased-credentials.js';

const leaseInput = {
  instanceId: 'de-musterhausen',
  organizationId: '11111111-1111-1111-8111-111111111111',
  operationReference: 'operation-1',
};

const mockRows = (rows: readonly Record<string, unknown>[]) => {
  const query = vi.fn(async () => ({ rows }));
  state.withInstanceScopedDb.mockImplementation(async (_instanceId, work) => work({ query }));
  return query;
};

describe('readLeasedProvisioningOrganizationMainserverCredentials', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('reads credentials only under the active provisioning lease of the calling operation', async () => {
    const query = mockRows([
      {
        mainserver_application_id: 'org-app-1',
        mainserver_application_secret_ciphertext: 'org-secret-1',
      },
    ]);

    const leased = await readLeasedProvisioningOrganizationMainserverCredentials(leaseInput);

    expect(leased).toMatchObject({
      credentials: { apiKey: 'org-app-1', apiSecret: 'org-secret-1' },
    });
    const [sql, params] = query.mock.calls[0] as unknown as [string, readonly unknown[]];
    expect(sql).toContain('operation_reference = $3');
    expect(sql).toContain("provisioning_status = 'provisioning'");
    expect(sql).toContain('lease_expires_at > NOW()');
    expect(params).toEqual([
      'de-musterhausen',
      '11111111-1111-1111-8111-111111111111',
      'operation-1',
    ]);
  });

  it('uses the same credential fingerprint as the ready organization resolver', async () => {
    mockRows([
      {
        mainserver_application_id: 'org-app-1',
        mainserver_application_secret_ciphertext: 'org-secret-1',
      },
    ]);
    const leased = await readLeasedProvisioningOrganizationMainserverCredentials(leaseInput);

    mockRows([
      {
        content_author_policy: 'org_only',
        provisioning_status: 'ready',
        mainserver_application_id: 'org-app-1',
        mainserver_application_secret_ciphertext: 'org-secret-1',
      },
    ]);
    const effective = await readEffectiveSvaMainserverCredentialsWithStatus({
      instanceId: leaseInput.instanceId,
      keycloakSubject: 'subject-1',
      activeOrganizationId: leaseInput.organizationId,
      actingPrincipalType: 'organization',
    });

    expect(effective).toMatchObject({
      status: 'ok',
      credentialFingerprint: leased?.credentialFingerprint,
    });
  });

  it('returns null without an active lease held by the calling operation', async () => {
    mockRows([]);

    await expect(
      readLeasedProvisioningOrganizationMainserverCredentials(leaseInput)
    ).resolves.toBeNull();
  });

  it('returns null for an incomplete credential pair under the lease', async () => {
    mockRows([
      {
        mainserver_application_id: 'org-app-1',
        mainserver_application_secret_ciphertext: null,
      },
    ]);

    await expect(
      readLeasedProvisioningOrganizationMainserverCredentials(leaseInput)
    ).resolves.toBeNull();
  });
});
