import { readProperty } from './observability.js';

type DatabaseFailureReason =
  'rls_denied' | 'missing_table' | 'missing_column' | 'schema_drift' | 'database_connection_failed';

const databaseFailureReasonBySqlState = new Map<string, DatabaseFailureReason>([
  ['42501', 'rls_denied'],
  ['42P01', 'missing_table'],
  ['3F000', 'schema_drift'],
  ['42703', 'missing_column'],
  ['42883', 'schema_drift'],
  ['53300', 'database_connection_failed'],
  ['57P01', 'database_connection_failed'],
  ['57P02', 'database_connection_failed'],
  ['57P03', 'database_connection_failed'],
]);

// Socket errors raised directly by the pg pool when the database cannot be reached.
const poolConnectionErrorCodes = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'EAI_AGAIN',
]);

const maxCauseDepth = 3;

// Rollback wrappers keep the original failure in `cause`, `cause.syncError` or `cause.error`.
const readWrappedFailure = (error: unknown): unknown => {
  const cause = readProperty(error, 'cause');
  return readProperty(cause, 'syncError') ?? readProperty(cause, 'error') ?? cause;
};

const readSqlState = (error: unknown): string | undefined => {
  let current = error;
  for (let depth = 0; depth <= maxCauseDepth && current !== undefined; depth += 1) {
    const code = readProperty(current, 'code');
    if (typeof code === 'string') return code;
    current = readWrappedFailure(current);
  }
  return undefined;
};

const readDatabaseFailureReason = (error: unknown): DatabaseFailureReason | undefined => {
  // Only top-level: nested network codes belong to other dependencies, e.g. a Keycloak fetch.
  const code = readProperty(error, 'code');
  if (typeof code === 'string' && poolConnectionErrorCodes.has(code)) {
    return 'database_connection_failed';
  }
  const sqlState = readSqlState(error);
  if (!sqlState) return undefined;
  // SQLSTATE class 08 covers all connection exceptions.
  if (sqlState.startsWith('08')) return 'database_connection_failed';
  return databaseFailureReasonBySqlState.get(sqlState);
};

export type DatabaseErrorClassification = {
  readonly status: 503;
  readonly code: 'database_unavailable';
  readonly details: Readonly<Record<string, unknown>>;
};

/**
 * Classifies PostgreSQL failures by SQLSTATE (and pg pool socket codes) instead of provider
 * message text, so RLS, schema and connection failures stay distinguishable.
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
