export const authRuntimeVersion = '0.0.1';

export type AuthRuntimePackageRole = 'login' | 'logout' | 'oidc' | 'session' | 'auth-middleware';

export const authRuntimePackageRoles = [
  'login',
  'logout',
  'oidc',
  'session',
  'auth-middleware',
] as const satisfies readonly AuthRuntimePackageRole[];

export { authRoutePaths } from './routes.js';
export type { AuthRoutePath } from './routes.js';
export {
  getAuthConfig,
  resolveAuthConfigForInstance,
  resolveAuthConfigForRequest,
  resolveAuthConfigFromSessionAuth,
  resolveBaseAuthConfig,
} from './config.js';
export { buildLogContext } from './log-context.js';
export { buildRequestOriginFromHeaders, resolveEffectiveRequestHost } from './request-hosts.js';
export { resolveAuthRequestHost, sanitizeAuthReturnTo } from './auth-return-to.js';
export { emitAuthAuditEvent } from './audit-events.js';
export type {
  AuthAuditEvent,
  AuthAuditEventType,
  PluginActionAuditPayload,
} from './audit-events.types.js';
export {
  persistAuthAuditEventToDb,
  persistAuthAuditEventWithClient,
  type AuditSqlClient,
  type PersistAuthAuditResult,
} from './audit-db-sink.js';
export {
  DEFAULT_WORKSPACE_ID,
  PLATFORM_WORKSPACE_ID,
  getRuntimeScopeRef,
  getScopeFromAuthConfig,
  getWorkspaceIdForScope,
  isPlatformScope,
} from './scope.js';
export { isRetryableTokenExchangeError, isTokenErrorLike } from './error-guards.js';
export { decryptToken, encryptToken, generateEncryptionKey, isEncrypted } from './crypto.js';
export {
  createMockSessionUser,
  DEV_AUTH_COOKIE_NAME,
  hasActiveMockAuthSession,
  isMockAuthEnabled,
} from './mock-auth.js';
export { resolveSessionUser, validateTenantHost } from './middleware-hosts.js';
export { shouldEnforceLegalTextCompliance } from './middleware-compliance.js';
export { withLegalTextCompliance } from './legal-text-enforcement.js';
export { jitProvisionAccount, jitProvisionAccountWithClient } from './jit-provisioning.js';
export type { JitProvisionInput, JitProvisionResult } from './jit-provisioning.js';
export {
  readEffectiveSvaMainserverCredentials,
  readEffectiveSvaMainserverCredentialsWithStatus,
} from './mainserver-effective-credentials.js';
export type {
  EffectiveMainserverCredentialsInput,
  EffectiveMainserverCredentialSource,
  EffectiveSvaMainserverCredentialsResult,
} from './mainserver-effective-credentials.js';
export { resolveMutationPrincipalContext } from './mainserver-mutation-principal.js';
export type {
  MainserverActingPrincipalType,
  MutationPrincipalContext,
  ResolveMutationPrincipalContextResult,
} from './mainserver-mutation-principal.js';
export {
  authorizeMainserverCreatePrincipal,
  authorizeMainserverDataProviderAccess,
  authorizeMainserverDataProviderAccessBatch,
  readMainserverScopeResolverMode,
  type MainserverContentAuthorizationDecision,
  type MainserverContentAuthorizationMode,
  type MainserverDataProviderAccessTarget,
  type MainserverScopeResolverMode,
} from './iam-contents/mainserver-content-authorization.js';
export {
  buildMainserverIdentityAttributes,
  getSvaMainserverCredentialAttributeNames,
  readIdentityUserAttributes,
  readSvaMainserverCredentials,
  readSvaMainserverCredentialsWithStatus,
  resolveMainserverCredentialState,
} from './mainserver-credentials.js';
export type {
  MainserverCredentialState,
  SvaMainserverCredentials,
} from './mainserver-credentials.js';
export {
  closeRedis,
  getLastRedisError,
  getRedisClient,
  getRedisHealthSnapshot,
  isRedisAvailable,
  type RedisHealthSnapshot,
} from './redis.js';
export {
  SessionStoreUnavailableError,
  SessionUserHydrationError,
  TenantAuthResolutionError,
  TenantScopeConflictError,
} from './runtime-errors.js';
export type {
  AuthConfig,
  ForceReauthInput,
  ForcedReauthMode,
  InstanceScopeRef,
  LoginState,
  PlatformScopeRef,
  RuntimeScopeRef,
  ScopeKind,
  Session,
  SessionAuthContext,
  SessionControlState,
  SessionUser,
} from './types.js';
export { createMediaService, withMediaRepository, withMediaService } from './iam-media/index.js';
export type { MediaService } from './iam-media/index.js';
export { completeMediaUploadHandler } from './iam-media/core.js';
