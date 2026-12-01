import { withInstanceScopedDb } from '../iam-account-management/shared-runtime.js';
import {
  createMainserverCredentialFingerprint,
  type SvaMainserverCredentials,
} from '../mainserver-credentials.js';
import {
  readOrganizationMainserverCredentialPair,
  type OrganizationMainserverCredentialPairRow,
} from '../mainserver-effective-credentials.js';

export type LeasedProvisioningOrganizationCredentialsInput = {
  readonly instanceId: string;
  readonly organizationId: string;
  readonly operationReference: string;
};

export type LeasedProvisioningOrganizationCredentials = {
  readonly credentials: SvaMainserverCredentials;
  readonly credentialFingerprint: string;
};

/**
 * Nur für die internen Organisations-Provisionierungspfade: liest das gespeicherte
 * Credential-Paar ausschließlich, solange die aufrufende Operation die aktive
 * `provisioning`-Lease hält. `reconciliation_required` sowie fremde oder abgelaufene
 * Leases werden nie freigeschaltet. Bewusst nicht über die Package-Entry-Points exportiert.
 */
export const readLeasedProvisioningOrganizationMainserverCredentials = async (
  input: LeasedProvisioningOrganizationCredentialsInput
): Promise<LeasedProvisioningOrganizationCredentials | null> => {
  const row = await withInstanceScopedDb(input.instanceId, async (client) => {
    const result = await client.query<OrganizationMainserverCredentialPairRow>(
      `
SELECT
  mainserver_application_id,
  mainserver_application_secret_ciphertext
FROM iam.organization_mainserver_credentials
WHERE instance_id = $1
  AND organization_id = $2::uuid
  AND operation_reference = $3
  AND provisioning_status = 'provisioning'
  AND lease_expires_at > NOW()
LIMIT 1;
`,
      [input.instanceId, input.organizationId, input.operationReference]
    );
    return result.rows[0] ?? null;
  });
  if (!row) return null;

  const pair = readOrganizationMainserverCredentialPair(row, input.organizationId);
  if (pair.status !== 'complete') return null;

  return {
    credentials: pair.credentials,
    credentialFingerprint: createMainserverCredentialFingerprint({
      instanceId: input.instanceId,
      source: 'organization',
      principalId: input.organizationId,
      credentials: pair.credentials,
    }),
  };
};
