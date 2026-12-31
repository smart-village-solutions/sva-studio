import { createHash } from 'node:crypto';

import { canonicalize } from 'json-canonicalize';
import { z } from 'zod';
import { SSF_RECORDING_PERMISSION_IDS } from './recording-permissions.js';

/**
 * This version describes the authorization contract, not its current subjects.
 * A subject change must still be reconciled, but must not mint a new tenant
 * contract revision for every account mutation.
 */
export const SSF_AUTHORIZATION_PROJECTION_VERSION = '2.0' as const;

/**
 * Legacy user claims retained for existing consumers and administrative permissions.
 * Conversation admission moves to verified OIDC identity and issuer-derived tenancy.
 * Producer removal follows the consumer migration in smart-speech-flow#438.
 * Runtime API revision fields and service-token authorization are not deprecated.
 */
export const SSF_TOKEN_CLAIMS = {
  /** @deprecated Conversation admission derives the tenant from the verified issuer; retain for legacy consumers. */
  instanceId: 'studio_tenant_id',
  /** @deprecated Not a conversation admission criterion; retain personas for existing administrative consumers. */
  roles: 'ssf_roles',
  /** @deprecated Not a conversation admission criterion; administrative permission checks remain independent. */
  permissions: 'ssf_permissions',
  languages: 'ssf_languages',
  /** @deprecated No user-token revision comparison for conversations after SSF migration; runtime API revision remains supported. */
  authorizationRevision: 'ssf_authorization_revision',
} as const;

export const SSF_TENANT_PERMISSION_IDS = [
  'ssf.configuration.tenant.manage',
  'ssf.configuration.tenant.read',
  'ssf.feedback.review',
  ...SSF_RECORDING_PERMISSION_IDS,
] as const;

export const SSF_TENANT_ROLE_IDS = ['tenant_admin', 'user'] as const;

const sortedUnique = <T extends string>(values: readonly T[]): T[] =>
  [...new Set(values)].sort((left, right) => left.localeCompare(right));

const subjectSchema = z.string().trim().min(1).max(255);
const instanceIdSchema = z.string().trim().min(1).max(128);
const roleSchema = z.enum(SSF_TENANT_ROLE_IDS);
const permissionSchema = z.enum(SSF_TENANT_PERMISSION_IDS);

export const ssfAuthorizationProjectionSubjectSchema = z
  .object({
    subject: subjectSchema,
    roles: z.array(roleSchema),
    permissions: z.array(permissionSchema),
    languages: z.array(z.string().max(35).regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u)).max(40).optional(),
  })
  .strict();

export const ssfAuthorizationProjectionSchema = z
  .object({
    contractVersion: z.literal(SSF_AUTHORIZATION_PROJECTION_VERSION),
    instanceId: instanceIdSchema,
    subjects: z.array(ssfAuthorizationProjectionSubjectSchema).max(100_000),
  })
  .strict();

export type SsfAuthorizationProjection = z.infer<typeof ssfAuthorizationProjectionSchema>;

export type SsfEffectiveAuthorizationSubject = Readonly<{
  subject: string;
  roleNames: readonly string[];
  permissionIds: readonly string[];
  languages?: readonly string[];
}>;

export const normalizeSsfAuthorizationProjection = (
  input: SsfAuthorizationProjection
): SsfAuthorizationProjection => {
  const parsed = ssfAuthorizationProjectionSchema.parse(input);
  const subjects = parsed.subjects
    .map((entry) => ({
      subject: entry.subject,
      roles: sortedUnique(entry.roles),
      permissions: sortedUnique(entry.permissions),
      ...(entry.languages?.length ? { languages: sortedUnique(entry.languages.map(tag => Intl.getCanonicalLocales(tag).join())) } : {}),
    }))
    .sort((left, right) => left.subject.localeCompare(right.subject));

  for (let index = 1; index < subjects.length; index += 1) {
    if (subjects[index - 1]?.subject === subjects[index]?.subject) {
      throw new Error(`ssf_authorization_projection_duplicate_subject:${subjects[index]?.subject}`);
    }
  }

  return {
    contractVersion: SSF_AUTHORIZATION_PROJECTION_VERSION,
    instanceId: parsed.instanceId,
    subjects,
  };
};

export const createSsfAuthorizationRevision = (
  projection: SsfAuthorizationProjection
): `sha256:${string}` => {
  const normalized = normalizeSsfAuthorizationProjection(projection);
  return `sha256:${createHash('sha256')
    .update(
      canonicalize({
        contractVersion: normalized.contractVersion,
        instanceId: normalized.instanceId,
        permissionIds: SSF_TENANT_PERMISSION_IDS,
        roleIds: SSF_TENANT_ROLE_IDS,
      }),
      'utf8'
    )
    .digest('hex')}`;
};

export const areSsfAuthorizationProjectionsEqual = (
  left: SsfAuthorizationProjection,
  right: SsfAuthorizationProjection
): boolean =>
  canonicalize(normalizeSsfAuthorizationProjection(left)) ===
  canonicalize(normalizeSsfAuthorizationProjection(right));

const SSF_PERMISSION_PREFIX = 'ssf.';
const SSF_PERMISSION_SET = new Set<string>(SSF_TENANT_PERMISSION_IDS);

export const createSsfAuthorizationProjection = (input: {
  readonly instanceId: string;
  readonly subjects: readonly SsfEffectiveAuthorizationSubject[];
}): SsfAuthorizationProjection => {
  const subjects = input.subjects.flatMap((entry) => {
    const ssfPermissions = sortedUnique(
      entry.permissionIds.filter((permissionId) => permissionId.startsWith(SSF_PERMISSION_PREFIX))
    );
    const unknownPermission = ssfPermissions.find(
      (permissionId) => !SSF_PERMISSION_SET.has(permissionId)
    );
    if (unknownPermission) {
      throw new Error(`ssf_authorization_projection_unknown_permission:${unknownPermission}`);
    }
    if (ssfPermissions.length === 0) return [];

    return [
      {
        subject: entry.subject,
        roles: [entry.roleNames.includes('system_admin') ? 'tenant_admin' : 'user'],
        permissions: ssfPermissions,
        ...(entry.languages ? { languages: [...entry.languages] } : {}),
      },
    ];
  });

  return normalizeSsfAuthorizationProjection(
    ssfAuthorizationProjectionSchema.parse({
      contractVersion: SSF_AUTHORIZATION_PROJECTION_VERSION,
      instanceId: input.instanceId,
      subjects,
    })
  );
};
