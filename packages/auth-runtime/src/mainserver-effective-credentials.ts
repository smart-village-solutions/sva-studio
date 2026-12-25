import type { IamContentAuthorPolicy } from '@sva/core';

import { revealField } from './iam-account-management/encryption.js';
import { withInstanceScopedDb } from './iam-account-management/shared-runtime.js';
import {
  createMainserverCredentialFingerprint,
  MAINSERVER_APPLICATION_ID_ATTRIBUTE,
  MAINSERVER_APPLICATION_SECRET_ATTRIBUTE,
  type SvaMainserverCredentials,
  readSvaMainserverCredentialsWithStatus,
} from './mainserver-credentials.js';

export type EffectiveMainserverCredentialsInput = {
  readonly instanceId: string;
  readonly keycloakSubject: string;
  readonly activeOrganizationId?: string;
  readonly actingPrincipalType?: EffectiveMainserverCredentialSource;
  readonly editorialRead?: true;
  /** Credential selection only. The caller must authorize the existing resource separately. */
  readonly existingContent?: true;
};

type OrganizationMainserverCredentialRow = {
  readonly content_author_policy: IamContentAuthorPolicy;
  readonly mainserver_application_id: string | null;
  readonly mainserver_application_secret_ciphertext: string | null;
  readonly provisioning_status: string | null;
};

export type OrganizationMainserverCredentialPairRow = Pick<
  OrganizationMainserverCredentialRow,
  'mainserver_application_id' | 'mainserver_application_secret_ciphertext'
>;

export type EffectiveMainserverCredentialSource = 'organization' | 'user';

export type EffectiveSvaMainserverCredentialsResult =
  | {
      readonly status: 'ok';
      readonly source: EffectiveMainserverCredentialSource;
      readonly credentials: SvaMainserverCredentials;
      readonly credentialFingerprint: string;
      readonly organizationId?: string;
      readonly contentAuthorPolicy?: IamContentAuthorPolicy;
    }
  | {
      readonly status: 'organization_mainserver_credentials_missing';
      readonly organizationId?: string;
      readonly reasonCode?:
        | 'organization_not_found'
        | 'missing_credentials'
        | 'partial_credentials'
        | 'verification_pending';
    }
  | {
      readonly status: 'missing_credentials';
    }
  | {
      readonly status: 'partial_credentials';
      readonly missingAttributeNames: readonly string[];
    }
  | {
      readonly status: 'identity_provider_unavailable';
    }
  | {
      readonly status: 'database_unavailable';
    }
  | {
      readonly status: 'acting_principal_not_allowed';
      readonly actingPrincipalType: EffectiveMainserverCredentialSource;
    };

const buildOrganizationMainserverSecretAad = (organizationId: string): string =>
  `iam.organization_mainserver_credentials.mainserver_application_secret:${organizationId}`;

const normalizeOptionalText = (value: string | null | undefined): string | null => {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const loadOrganizationMainserverCredentialRow = async (
  input: Required<Pick<EffectiveMainserverCredentialsInput, 'instanceId' | 'activeOrganizationId'>>
): Promise<OrganizationMainserverCredentialRow | null> =>
  withInstanceScopedDb(input.instanceId, async (client) => {
    const result = await client.query<OrganizationMainserverCredentialRow>(
      `
SELECT
  organizations.content_author_policy,
  credentials.mainserver_application_id,
  credentials.mainserver_application_secret_ciphertext,
  credentials.provisioning_status
FROM iam.organizations AS organizations
LEFT JOIN iam.organization_mainserver_credentials AS credentials
  ON credentials.instance_id = organizations.instance_id
 AND credentials.organization_id = organizations.id
WHERE organizations.instance_id = $1
  AND organizations.id = $2::uuid
LIMIT 1;
`,
      [input.instanceId, input.activeOrganizationId]
    );

    return result.rows[0] ?? null;
  });

/** Intern für Provisionierungspfade; nicht über die Package-Entry-Points exportiert. */
export const readOrganizationMainserverCredentialPair = (
  row: OrganizationMainserverCredentialPairRow,
  organizationId: string
):
  | { readonly status: 'complete'; readonly credentials: SvaMainserverCredentials }
  | { readonly status: 'missing' }
  | { readonly status: 'partial'; readonly missingAttributeNames: readonly string[] } => {
  const apiKey = normalizeOptionalText(row.mainserver_application_id);
  const apiSecret = normalizeOptionalText(
    revealField(
      row.mainserver_application_secret_ciphertext,
      buildOrganizationMainserverSecretAad(organizationId)
    )
  );
  if (!apiKey && !apiSecret) return { status: 'missing' };
  if (!apiKey || !apiSecret) {
    return {
      status: 'partial',
      missingAttributeNames: [
        apiKey ? MAINSERVER_APPLICATION_SECRET_ATTRIBUTE : MAINSERVER_APPLICATION_ID_ATTRIBUTE,
      ],
    };
  }

  return { status: 'complete', credentials: { apiKey, apiSecret } };
};

const resolveOrganizationCredentialReadiness = (
  row: OrganizationMainserverCredentialRow,
  organizationId: string
):
  | { readonly status: 'ready'; readonly credentials: SvaMainserverCredentials }
  | { readonly status: 'missing' }
  | { readonly status: 'verification_pending' }
  | { readonly status: 'partial'; readonly missingAttributeNames: readonly string[] } => {
  const pair = readOrganizationMainserverCredentialPair(row, organizationId);
  if (pair.status !== 'complete') return pair;
  if (row.provisioning_status !== 'ready') return { status: 'verification_pending' };

  return { status: 'ready', credentials: pair.credentials };
};

const organizationCredentialsUnavailable = (
  organizationId: string,
  reasonCode: 'missing_credentials' | 'partial_credentials' | 'verification_pending'
): Extract<
  EffectiveSvaMainserverCredentialsResult,
  { readonly status: 'organization_mainserver_credentials_missing' }
> => ({
  status: 'organization_mainserver_credentials_missing',
  organizationId,
  reasonCode,
});

const resolveUserCredentials = async (
  input: Pick<EffectiveMainserverCredentialsInput, 'instanceId' | 'keycloakSubject'>
): Promise<
  Extract<
    EffectiveSvaMainserverCredentialsResult,
    {
      readonly status:
        'ok' | 'missing_credentials' | 'partial_credentials' | 'identity_provider_unavailable';
    }
  >
> => {
  const result = await readSvaMainserverCredentialsWithStatus(
    input.keycloakSubject,
    input.instanceId
  );
  if (result.status === 'ok') {
    const credentials = result.credentials;
    return {
      status: 'ok',
      source: 'user',
      credentials,
      credentialFingerprint: createMainserverCredentialFingerprint({
        instanceId: input.instanceId,
        source: 'user',
        principalId: input.keycloakSubject,
        credentials,
      }),
    };
  }

  return result;
};

export const readEffectiveSvaMainserverCredentialsWithStatus = async (
  input: EffectiveMainserverCredentialsInput
): Promise<EffectiveSvaMainserverCredentialsResult> => {
  if (input.actingPrincipalType === 'organization' && !input.activeOrganizationId) {
    return {
      status: 'organization_mainserver_credentials_missing',
    };
  }

  if (!input.activeOrganizationId) {
    return resolveUserCredentials(input);
  }

  let organizationCredentialRow: OrganizationMainserverCredentialRow | null;
  try {
    organizationCredentialRow = await loadOrganizationMainserverCredentialRow({
      instanceId: input.instanceId,
      activeOrganizationId: input.activeOrganizationId,
    });
  } catch {
    return {
      status: 'database_unavailable',
    };
  }

  if (!organizationCredentialRow) {
    return {
      status: 'organization_mainserver_credentials_missing',
      organizationId: input.activeOrganizationId,
      reasonCode: 'organization_not_found',
    };
  }

  if (
    input.actingPrincipalType === 'user' &&
    !input.editorialRead &&
    !input.existingContent &&
    organizationCredentialRow.content_author_policy === 'org_only'
  ) {
    return {
      status: 'acting_principal_not_allowed',
      actingPrincipalType: 'user',
    };
  }

  if (input.actingPrincipalType === 'user') {
    const userCredentials = await resolveUserCredentials(input);
    return userCredentials.status === 'ok'
      ? {
          ...userCredentials,
          contentAuthorPolicy: organizationCredentialRow.content_author_policy,
        }
      : userCredentials;
  }

  const organizationReadiness = resolveOrganizationCredentialReadiness(
    organizationCredentialRow,
    input.activeOrganizationId
  );
  if (
    input.actingPrincipalType === 'organization' ||
    organizationCredentialRow.content_author_policy === 'org_only'
  ) {
    return organizationReadiness.status === 'ready'
      ? {
          status: 'ok',
          source: 'organization',
          credentials: organizationReadiness.credentials,
          credentialFingerprint: createMainserverCredentialFingerprint({
            instanceId: input.instanceId,
            source: 'organization',
            principalId: input.activeOrganizationId,
            credentials: organizationReadiness.credentials,
          }),
          organizationId: input.activeOrganizationId,
          contentAuthorPolicy: organizationCredentialRow.content_author_policy,
        }
      : organizationCredentialsUnavailable(
          input.activeOrganizationId,
          organizationReadiness.status === 'partial'
            ? 'partial_credentials'
            : organizationReadiness.status === 'verification_pending'
              ? 'verification_pending'
              : 'missing_credentials'
        );
  }

  const userCredentials = await resolveUserCredentials(input);
  return userCredentials.status === 'ok'
    ? {
        ...userCredentials,
        contentAuthorPolicy: organizationCredentialRow.content_author_policy,
      }
    : userCredentials;
};

export const readEffectiveSvaMainserverCredentials = async (
  input: EffectiveMainserverCredentialsInput
): Promise<SvaMainserverCredentials | null> => {
  const result = await readEffectiveSvaMainserverCredentialsWithStatus(input);
  return result.status === 'ok' ? result.credentials : null;
};
