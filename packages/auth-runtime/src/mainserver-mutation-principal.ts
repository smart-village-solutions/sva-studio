import {
  readEffectiveSvaMainserverCredentialsWithStatus,
  type EffectiveSvaMainserverCredentialsResult,
} from './mainserver-effective-credentials.js';
import type { IamContentAuthorPolicy } from '@sva/core';

export type MainserverActingPrincipalType = 'organization' | 'user';

export type MutationPrincipalContext = Readonly<{
  version: 1;
  instanceId: string;
  actorAccountId: string;
  keycloakSubject: string;
  activeOrganizationId?: string;
  actingPrincipalType: MainserverActingPrincipalType;
  actingPrincipalId: string;
  credentialSource: MainserverActingPrincipalType;
  credentialFingerprint: string;
  contentAuthorPolicy?: IamContentAuthorPolicy;
}>;

export type ResolveMutationPrincipalContextResult =
  | Readonly<{ ok: true; context: MutationPrincipalContext }>
  | Readonly<{
      ok: false;
      status: Exclude<EffectiveSvaMainserverCredentialsResult['status'], 'ok'>;
      reasonCode?: Extract<
        EffectiveSvaMainserverCredentialsResult,
        { status: 'organization_mainserver_credentials_missing' }
      >['reasonCode'];
    }>;

export const resolveMutationPrincipalContext = async (input: {
  readonly instanceId: string;
  readonly actorAccountId: string;
  readonly keycloakSubject: string;
  readonly activeOrganizationId?: string;
  readonly actingPrincipalType?: MainserverActingPrincipalType;
  readonly editorialRead?: true;
  readonly existingContent?: true;
}): Promise<ResolveMutationPrincipalContextResult> => {
  const resolved = await readEffectiveSvaMainserverCredentialsWithStatus({
    instanceId: input.instanceId,
    keycloakSubject: input.keycloakSubject,
    activeOrganizationId: input.activeOrganizationId,
    ...(input.actingPrincipalType ? { actingPrincipalType: input.actingPrincipalType } : {}),
    ...(input.editorialRead ? { editorialRead: true } : {}),
    ...(input.existingContent ? { existingContent: true } : {}),
  });
  if (resolved.status !== 'ok') {
    return {
      ok: false,
      status: resolved.status,
      ...(resolved.status === 'organization_mainserver_credentials_missing' && resolved.reasonCode
        ? { reasonCode: resolved.reasonCode }
        : {}),
    };
  }

  if (input.actingPrincipalType && resolved.source !== input.actingPrincipalType) {
    return { ok: false, status: 'acting_principal_not_allowed' };
  }

  const actingPrincipalType = input.actingPrincipalType ?? resolved.source;
  const actingPrincipalId =
    actingPrincipalType === 'organization' ? input.activeOrganizationId : input.actorAccountId;
  if (!actingPrincipalId) {
    return { ok: false, status: 'organization_mainserver_credentials_missing' };
  }

  return {
    ok: true,
    context: Object.freeze({
      version: 1,
      instanceId: input.instanceId,
      actorAccountId: input.actorAccountId,
      keycloakSubject: input.keycloakSubject,
      ...(input.activeOrganizationId ? { activeOrganizationId: input.activeOrganizationId } : {}),
      actingPrincipalType,
      actingPrincipalId,
      credentialSource: resolved.source,
      credentialFingerprint: resolved.credentialFingerprint,
      ...(resolved.contentAuthorPolicy
        ? { contentAuthorPolicy: resolved.contentAuthorPolicy }
        : {}),
    }),
  };
};
