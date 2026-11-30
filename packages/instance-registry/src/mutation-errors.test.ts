import { describe, expect, it } from 'vitest';

import { markDatabaseFailure } from './database-errors.js';
import { classifyInstanceMutationError } from './mutation-errors.js';

describe('mutation-errors', () => {
  it('classifies provisioning drift blockers with drift metadata', () => {
    expect(
      classifyInstanceMutationError(
        new Error('registry_or_provisioning_drift_blocked:Tenant-Admin-Client fehlt')
      )
    ).toEqual({
      status: 409,
      code: 'tenant_admin_client_not_configured',
      details: {
        dependency: 'keycloak',
        reason_code: 'registry_or_provisioning_drift_blocked',
        drift_summary: 'Tenant-Admin-Client fehlt',
      },
    });
  });

  it('preserves tenant auth secret blockers inside drift summaries', () => {
    expect(
      classifyInstanceMutationError(
        new Error(
          'registry_or_provisioning_drift_blocked:Für diese Instanz fehlt ein lesbares Tenant-Client-Secret in der Registry.'
        )
      )
    ).toMatchObject({
      status: 409,
      code: 'tenant_auth_client_secret_missing',
    });
  });

  it('classifies encryption bootstrap failures as service unavailable', () => {
    expect(classifyInstanceMutationError(new Error('pii_encryption_required_not_ready'))).toEqual({
      status: 503,
      code: 'encryption_not_configured',
    });
  });

  it('classifies idempotency payload reuse as conflict', () => {
    expect(classifyInstanceMutationError(new Error('idempotency_key_reuse'))).toMatchObject({
      status: 409,
      code: 'idempotency_key_reuse',
    });
    expect(
      classifyInstanceMutationError(new Error('instance_configuration_change_blocked'))
    ).toMatchObject({
      status: 409,
      code: 'instance_configuration_change_blocked',
    });
  });

  it('classifies reserved tenant hosts as invalid requests', () => {
    expect(classifyInstanceMutationError(new Error('tenant_hostname_reserved'))).toEqual({
      status: 400,
      code: 'tenant_hostname_reserved',
    });
  });

  it('classifies tenant hosts owned by another instance as conflicts', () => {
    expect(classifyInstanceMutationError(new Error('tenant_hostname_conflict'))).toMatchObject({
      status: 409,
      code: 'tenant_hostname_conflict',
    });
  });

  it('classifies reserved OIDC client ids as invalid requests', () => {
    expect(classifyInstanceMutationError(new Error('oidc_client_id_reserved'))).toEqual({
      status: 400,
      code: 'oidc_client_id_reserved',
    });
  });

  it('classifies concurrent plugin activation reconciliation as conflict', () => {
    expect(
      classifyInstanceMutationError(new Error('plugin_activation_state_conflict:events'))
    ).toEqual({
      status: 409,
      code: 'plugin_activation_state_conflict',
    });
  });

  it('classifies duplicate realm assignments as a stable conflict', () => {
    expect(
      classifyInstanceMutationError(
        Object.assign(new Error('duplicate key'), {
          code: '23505',
          constraint: 'instances_auth_realm_unique',
        })
      )
    ).toMatchObject({ status: 409, code: 'auth_realm_conflict' });
  });

  it.each([
    ['tenant_admin_client_not_configured', 'tenant_admin_client_not_configured'],
    ['tenant_admin_client_secret_missing', 'tenant_admin_client_secret_missing'],
    ['tenant_auth_client_secret_missing', 'tenant_auth_client_secret_missing'],
    [
      'tenant_admin_client_not_configured:tenant_auth_client_secret_missing',
      'tenant_admin_client_not_configured',
    ],
  ] as const)('keeps the tenant client blocker priority for %s', (message, code) => {
    expect(classifyInstanceMutationError(new Error(message))).toEqual({ status: 409, code });
  });

  it.each(['registry_hostname', 'registry_instance_id', 'realm_selection'])(
    'classifies the %s create-readiness blocker as a non-retryable conflict',
    (checkKey) => {
      expect(
        classifyInstanceMutationError(new Error(`keycloak_create_readiness_blocked:${checkKey}`))
      ).toMatchObject({
        status: 409,
        code: 'keycloak_create_readiness_blocked',
        details: {
          dependency: 'registry',
          reason_code: 'instance_create_conflict',
          retry_class: 'never',
          errorCodes: [checkKey],
        },
      });
    }
  );

  it.each([
    ['42501', 'insufficient_privilege', 'never'],
    ['42704', 'schema_drift', 'never'],
    ['3D000', 'database_not_configured', 'never'],
    ['28000', 'database_not_configured', 'never'],
    ['28P01', 'database_not_configured', 'never'],
    ['42P01', 'missing_table', 'never'],
    ['3F000', 'schema_drift', 'never'],
    ['42703', 'missing_column', 'never'],
    ['42883', 'schema_drift', 'never'],
    ['08006', 'database_connection_failed', 'conditional'],
    ['08001', 'database_connection_failed', 'conditional'],
    ['57P01', 'database_connection_failed', 'conditional'],
    ['57P03', 'database_connection_failed', 'conditional'],
    ['53300', 'database_connection_failed', 'conditional'],
  ] as const)(
    'classifies PostgreSQL SQLSTATE %s as database failure %s',
    (sqlState, reasonCode, retryClass) => {
      expect(
        classifyInstanceMutationError(
          Object.assign(new Error('provider message'), { code: sqlState })
        )
      ).toEqual({
        status: 503,
        code: 'database_unavailable',
        details: {
          dependency: 'database',
          reason_code: reasonCode,
          responsibility: 'platform_operator',
          retry_class: retryClass,
        },
      });
    }
  );

  it('does not treat socket errors from unmarked dependencies as database failures', () => {
    expect(
      classifyInstanceMutationError(Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }))
    ).toMatchObject({ status: 500, code: 'internal_unclassified' });
  });

  it.each([
    ['database_connection_failed', 'conditional'],
    ['database_not_configured', 'never'],
  ] as const)('classifies failures marked at the pg pool boundary as %s', (reason, retryClass) => {
    expect(
      classifyInstanceMutationError(
        markDatabaseFailure(new Error('timeout exceeded when trying to connect'), reason)
      )
    ).toMatchObject({
      status: 503,
      code: 'database_unavailable',
      details: { reason_code: reason, retry_class: retryClass },
    });
  });

  it('prefers the SQLSTATE of a marked pool failure over the generic connection reason', () => {
    expect(
      classifyInstanceMutationError(
        markDatabaseFailure(
          Object.assign(new Error('database "iam" does not exist'), { code: '3D000' }),
          'database_connection_failed'
        )
      )
    ).toMatchObject({ details: { reason_code: 'database_not_configured' } });
  });

  it('does not treat network failures nested in a cause as database failures', () => {
    const keycloakFetchFailure = new TypeError('fetch failed', {
      cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }),
    });

    expect(classifyInstanceMutationError(keycloakFetchFailure)).toMatchObject({
      status: 500,
      code: 'internal_unclassified',
    });
  });

  it.each([
    ['the cause itself', (pgError: Error) => pgError],
    ['cause.syncError', (pgError: Error) => ({ syncError: pgError, rollbackError: new Error() })],
    ['cause.error', (pgError: Error) => ({ error: pgError, rollbackError: new Error() })],
    [
      'the cause of a wrapper with its own code',
      (pgError: Error) =>
        Object.assign(new Error('wrapped'), { code: 'sync_failed', cause: pgError }),
    ],
  ])('classifies a database failure kept in %s of a rollback error', (_shape, toCause) => {
    const pgError = Object.assign(new Error('new row violates row-level security policy'), {
      code: '42501',
    });
    const rollbackFailure = Object.assign(
      new Error('instance_module_assign_rollback_failed:demo:news'),
      { cause: toCause(pgError) }
    );

    expect(classifyInstanceMutationError(rollbackFailure)).toMatchObject({
      status: 503,
      code: 'database_unavailable',
      details: { reason_code: 'insufficient_privilege' },
    });
  });

  it('does not infer database failures from provider message text', () => {
    expect(
      classifyInstanceMutationError(
        new Error('new row violates row-level security policy for table "permissions"')
      )
    ).toMatchObject({ status: 500, code: 'internal_unclassified' });
    expect(
      classifyInstanceMutationError(new Error('relation "iam.permissions" does not exist'))
    ).toMatchObject({ status: 500, code: 'internal_unclassified' });
  });

  it('keeps unrelated SQLSTATE codes unclassified', () => {
    expect(
      classifyInstanceMutationError(Object.assign(new Error('deadlock'), { code: '40P01' }))
    ).toMatchObject({ status: 500, code: 'internal_unclassified' });
  });

  it('keeps unknown failures explicitly unclassified instead of claiming a Keycloak failure', () => {
    expect(classifyInstanceMutationError(new Error('boom'))).toMatchObject({
      status: 500,
      code: 'internal_unclassified',
    });
  });
});
