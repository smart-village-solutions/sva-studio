import { MainserverUserProvisioningError } from '../iam-account-management/mainserver-user-provisioning-error.js';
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

const loadLeasedCredentialRow = async (
  input: LeasedProvisioningOrganizationCredentialsInput
): Promise<OrganizationMainserverCredentialPairRow | null> => {
  try {
    return await withInstanceScopedDb(input.instanceId, async (client) => {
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
  } catch {
    throw new MainserverUserProvisioningError({
      code: 'database_unavailable',
      message: 'Organisationsbezogene Mainserver-Credentials konnten nicht gelesen werden.',
      statusCode: 503,
      retryable: true,
    });
  }
};

/**
 * Nur für die internen Organisations-Provisionierungspfade: liest das gespeicherte
 * Credential-Paar ausschließlich, solange die aufrufende Operation die aktive
 * `provisioning`-Lease hält. `reconciliation_required` sowie fremde oder abgelaufene
 * Leases werden nie freigeschaltet. Bewusst nicht über die Package-Entry-Points exportiert.
 *
 * Fehler bleiben unterscheidbar: verlorene Lease (`organization_provisioning_lease_lost`),
 * unvollständiges Paar (`organization_mainserver_credentials_missing`) und
 * Datenbankfehler (`database_unavailable`).
 */
export const requireLeasedProvisioningOrganizationMainserverCredentials = async (
  input: LeasedProvisioningOrganizationCredentialsInput
): Promise<LeasedProvisioningOrganizationCredentials> => {
  const row = await loadLeasedCredentialRow(input);
  if (!row) throw new Error('organization_provisioning_lease_lost');

  const pair = readOrganizationMainserverCredentialPair(row, input.organizationId);
  if (pair.status !== 'complete') {
    throw new MainserverUserProvisioningError({
      code: 'organization_mainserver_credentials_missing',
      message: 'Organisationsbezogene Mainserver-Credentials fehlen.',
      statusCode: 409,
    });
  }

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
