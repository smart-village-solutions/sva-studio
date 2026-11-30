import { readProperty } from './observability.js';

type DatabaseFailureReason =
  | 'insufficient_privilege'
  | 'missing_table'
  | 'missing_column'
  | 'schema_drift'
  | 'database_not_configured'
  | 'database_connection_failed';

type PoolFailureReason = Extract<
  DatabaseFailureReason,
  'database_not_configured' | 'database_connection_failed'
>;

const databaseFailureReasonBySqlState = new Map<string, DatabaseFailureReason>([
  ['42501', 'insufficient_privilege'],
  ['42P01', 'missing_table'],
  ['42703', 'missing_column'],
  ['3F000', 'schema_drift'],
  ['42704', 'schema_drift'],
  ['42883', 'schema_drift'],
  ['3D000', 'database_not_configured'],
  ['28000', 'database_not_configured'],
  ['28P01', 'database_not_configured'],
  ['53300', 'database_connection_failed'],
  ['57P01', 'database_connection_failed'],
  ['57P02', 'database_connection_failed'],
  ['57P03', 'database_connection_failed'],
]);

const poolFailure = Symbol('instanceRegistryPoolFailure');
const maxCauseDepth = 3;

/**
 * Marks a failure raised at the pg pool boundary. Pool failures often carry no SQLSTATE
 * (socket errors, connect timeouts), and their socket codes alone cannot tell the database
 * apart from other dependencies.
 */
export const markDatabaseFailure = <TError>(error: TError, reason: PoolFailureReason): TError => {
  if (typeof error === 'object' && error !== null) {
    Object.defineProperty(error, poolFailure, { value: reason, enumerable: false });
  }
  return error;
};

const readOwnFailureReason = (error: unknown): DatabaseFailureReason | undefined => {
  const code = readProperty(error, 'code');
  if (typeof code === 'string') {
    // SQLSTATE class 08 covers all connection exceptions.
    if (code.startsWith('08')) return 'database_connection_failed';
    const sqlStateReason = databaseFailureReasonBySqlState.get(code);
    if (sqlStateReason) return sqlStateReason;
  }
  return readProperty(error, poolFailure) as PoolFailureReason | undefined;
};

// Rollback wrappers keep the original failure in `cause`, `cause.syncError` or `cause.error`.
const readWrappedFailure = (error: unknown): unknown => {
  const cause = readProperty(error, 'cause');
  return readProperty(cause, 'syncError') ?? readProperty(cause, 'error') ?? cause;
};

const readDatabaseFailureReason = (error: unknown): DatabaseFailureReason | undefined => {
  let current = error;
  for (let depth = 0; depth <= maxCauseDepth && current !== undefined; depth += 1) {
    const reason = readOwnFailureReason(current);
    if (reason) return reason;
    current = readWrappedFailure(current);
  }
  return undefined;
};

export type DatabaseErrorClassification = {
  readonly status: 503;
  readonly code: 'database_unavailable';
  readonly details: Readonly<Record<string, unknown>>;
};

/**
 * Classifies PostgreSQL failures by SQLSTATE and pg pool boundary markers instead of provider
 * message text, so privilege, schema, configuration and connection failures stay distinguishable.
 */
export const classifyDatabaseError = (error: unknown): DatabaseErrorClassification | undefined => {
  const reasonCode = readDatabaseFailureReason(error);
  if (!reasonCode) return undefined;
  return {
    status: 503,
    code: 'database_unavailable',
    details: {
      dependency: 'database',
      reason_code: reasonCode,
      responsibility: 'platform_operator',
      retry_class: reasonCode === 'database_connection_failed' ? 'conditional' : 'never',
    },
  };
};
