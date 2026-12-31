import { getStudioPermissionDenialMessage } from '../../lib/studio-permission-denial-message';
import React from 'react';
import { Button, StudioNotice } from '@sva/studio-ui-react';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Textarea } from '../../components/ui/textarea';
import type { useContents } from '../../hooks/use-contents';
import { t } from '../../i18n';
import { formatEditorDateTime } from '../../lib/editor-date-time';
import { credentialRecoveryErrorCodes } from '../../lib/iam-content-list-api.shared';
import { studioContentTypes } from '../../lib/plugins';
import { resolveStudioContentTypeLabel } from '../../lib/studio-content-types';
import type {
  ContentCredentialRecovery,
  IamContentListMetadata,
} from '../../lib/iam-api-content-types';
import type { IamHttpError } from '../../lib/iam-api';

const reasonKeys: Readonly<Record<string, string>> = {
  personal_credentials_missing: 'personalMissing',
  personal_credentials_partial: 'personalPartial',
  keycloak_unavailable: 'keycloakUnavailable',
  database_unavailable: 'databaseUnavailable',
  organization_state_not_recoverable: 'organizationState',
  technical_account_mismatch: 'accountMismatch',
  keycloak_credentials_incomplete: 'keycloakIncomplete',
  credential_version_mismatch: 'versionMismatch',
  binding_not_verified: 'bindingNotVerified',
  concurrent_change: 'concurrentChange',
  credential_decryption_failed: 'decryptionFailed',
  credential_readback_failed: 'readbackFailed',
  principal_not_allowed: 'principalNotAllowed',
  recovery_not_claimed: 'notClaimed',
  credential_encryption_unavailable: 'encryptionUnavailable',
  content_refresh_failed: 'contentFailed',
  recovery_not_applicable: 'notApplicable',
  checking: 'interrupted',
  restored: 'restored',
  credentials_reloaded: 'reloaded',
  recovery_failed: 'failed',
};

type SyncStates = IamContentListMetadata['mainserverSyncStates'];
const isCredentialRecoveryError = (code: string | undefined): boolean =>
  code !== undefined && credentialRecoveryErrorCodes.has(code);

const getSupportEntries = (
  effectiveDiagnostics: readonly ContentCredentialRecovery[],
  states: SyncStates,
  fallback: ContentCredentialRecovery,
  detectedAt: string
): readonly ContentCredentialRecovery[] => {
  const failedStates = states.filter((state) => isCredentialRecoveryError(state.lastErrorCode));
  return effectiveDiagnostics.length > 0
    ? effectiveDiagnostics
    : failedStates.length > 0
      ? failedStates.map((state) => ({
          ...fallback,
          contentType: state.contentType,
          occurredAt: state.lastFailedAt ?? detectedAt,
        }))
      : [fallback];
};

const getSupportText = (
  entries: readonly ContentCredentialRecovery[],
  states: SyncStates,
  contentTypes: readonly string[],
  error: IamHttpError | null
): string => {
  const unknown = t('content.recovery.unknown');
  return entries
    .map((entry) =>
      t('content.recovery.supportText', {
        instance: entry.instanceId || unknown,
        contentType: entry.contentType || contentTypes.join(', ') || unknown,
        time: entry.occurredAt,
        source: t(`content.recovery.sources.${entry.source}`),
        code:
          states.find((state) => state.contentType === entry.contentType)?.lastErrorCode ??
          error?.code ??
          unknown,
        reason: entry.reasonCode,
        outcome: t(`content.recovery.outcomes.${entry.outcome}`),
        requestId: entry.originalRequestId ?? error?.requestId ?? unknown,
        recoveryRequestId: entry.requestId ?? unknown,
      })
    )
    .join('\n\n');
};

export const ContentSyncSupport = ({
  diagnostics = [],
  metadata,
  error,
  pending = false,
  instanceId,
  contentTypes = [],
}: Readonly<{
  diagnostics?: readonly ContentCredentialRecovery[];
  metadata: IamContentListMetadata | null;
  error: IamHttpError | null;
  pending?: boolean;
  instanceId?: string;
  contentTypes?: readonly string[];
}>) => {
  const [copyStatus, setCopyStatus] = React.useState<'idle' | 'copied' | 'failed'>('idle');
  const detectedAt = React.useMemo(() => new Date().toISOString(), [error?.requestId, error?.code]);
  const states = metadata?.mainserverSyncStates ?? [];
  const persisted = states.flatMap((state) =>
    state.credentialRecovery ? [state.credentialRecovery] : []
  );
  const effectiveDiagnostics = diagnostics.length > 0 ? diagnostics : persisted;
  const hasCredentialError =
    isCredentialRecoveryError(error?.code) ||
    states.some((state) => isCredentialRecoveryError(state.lastErrorCode));
  const hasError =
    hasCredentialError ||
    effectiveDiagnostics.some(
      (entry) =>
        entry.outcome === 'failed' ||
        entry.outcome === 'not_possible' ||
        entry.outcome === 'checking'
    );
  if (pending && hasError)
    return (
      <p role="status" aria-live="polite">
        {t('content.recovery.checking')}
      </p>
    );
  if (!hasError) return null;
  const fallback: ContentCredentialRecovery = {
    instanceId: instanceId ?? '',
    contentType: contentTypes.join(', '),
    source: 'unknown',
    outcome: 'not_possible',
    reasonCode: 'recovery_not_applicable',
    occurredAt: detectedAt,
    ...(error?.requestId ? { originalRequestId: error.requestId } : {}),
  };
  const entries = getSupportEntries(effectiveDiagnostics, states, fallback, detectedAt);
  const text = getSupportText(entries, states, contentTypes, error);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  };
  return (
    <Alert className="border-destructive/40 bg-destructive/5 text-destructive" role="alert">
      <AlertDescription className="space-y-3">
        <p>{t('content.recovery.failed')}</p>
        <ul className="list-disc space-y-1 pl-5">
          {entries.map((entry, index) => (
            <li key={`${entry.contentType}-${index}`}>
              {t(`content.recovery.sources.${entry.source}`)}
              {': '}
              {t(`content.recovery.reasons.${reasonKeys[entry.reasonCode] ?? 'failed'}`)}
            </li>
          ))}
        </ul>
        <p>
          {metadata?.hasBlockingSyncGap || !states.some((state) => state.hasSnapshot)
            ? t('content.recovery.noSnapshot')
            : t('content.recovery.snapshotRetained')}
        </p>
        <p>{t('content.recovery.contact', { email: 'support@smart-village.solutions' })}</p>
        <label className="block space-y-1">
          <span>{t('content.recovery.supportLabel')}</span>
          <Textarea readOnly value={text} rows={9} />
        </label>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void copy();
          }}
        >
          {t('content.recovery.copy')}
        </Button>
        {copyStatus !== 'idle' ? (
          <p role="status" aria-live="polite">
            {t(
              copyStatus === 'copied' ? 'content.recovery.copied' : 'content.recovery.copyFailure'
            )}
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
};

const formatDateTime = (value: string): string => formatEditorDateTime(value) ?? value;

export const projectionFailureMessage = (code: string): string => {
  if (isCredentialRecoveryError(code)) return t('content.sync.credentialsRequired');
  switch (code) {
    case 'config_not_found':
    case 'integration_disabled':
    case 'invalid_config':
    case 'token_request_failed':
    case 'acting_principal_not_allowed':
      return t('content.sync.configurationRequired');
    case 'network_error':
      return t('content.sync.sourceUnreachable');
    case 'graphql_error':
    case 'invalid_response':
      return t('content.sync.sourceResponseFailed');
    case 'projection_refresh_superseded':
      return t('content.sync.superseded');
    case 'database_unavailable':
      return t('content.errors.databaseUnavailable');
    default:
      return t('content.sync.refreshFailed');
  }
};

export const contentErrorMessage = (error: IamHttpError | null): string => {
  const permissionMessage = getStudioPermissionDenialMessage(error);
  if (permissionMessage) return permissionMessage;
  if (!error) {
    return t('content.messages.loadError');
  }
  if (error.safeDetails?.sync_error_code) {
    return projectionFailureMessage(error.safeDetails.sync_error_code);
  }

  switch (error.code) {
    case 'forbidden':
      return t('content.errors.forbidden');
    case 'database_unavailable':
      return t('content.errors.databaseUnavailable');
    default:
      return t('content.messages.loadError');
  }
};

const renderTypeSyncMessage = (
  state: IamContentListMetadata['mainserverSyncStates'][number]
): string | null => {
  const { lastSucceededAt, lastErrorCode, isSyncRunning, isStale, refreshPhase } = state;
  if (isSyncRunning) {
    if (refreshPhase === 'reconciliation') return t('content.sync.firstPagesSaved');
    return lastSucceededAt
      ? t('content.sync.runningWithSnapshot', { value: formatDateTime(lastSucceededAt) })
      : t('content.sync.running');
  }

  const invalidRows = state.skippedInvalidCount
    ? t('content.sync.invalidRows', { count: state.skippedInvalidCount })
    : null;
  if (lastErrorCode === 'projection_limit_reached') {
    return [t('content.sync.limitReached'), invalidRows].filter(Boolean).join(' ');
  }
  if (lastErrorCode === 'projection_invalid_rows') return invalidRows;
  if (lastErrorCode) {
    const message = projectionFailureMessage(lastErrorCode);
    return lastSucceededAt
      ? t('content.sync.staleWithError', {
          value: formatDateTime(lastSucceededAt),
          reason: message,
        })
      : message;
  }
  if (!isStale || !lastSucceededAt) return null;

  return t('content.sync.stale', { value: formatDateTime(lastSucceededAt) });
};

const renderProjectionSyncMessage = (metadata: IamContentListMetadata): string | null => {
  const messages = metadata.mainserverSyncStates.flatMap((state) => {
    const message = renderTypeSyncMessage(state);
    if (!message) return [];
    const definition = studioContentTypes.find(
      ({ contentType }) => contentType === state.contentType
    );
    const reference =
      state.lastErrorCode && !state.isSyncRunning && state.refreshRunId
        ? t('content.sync.runReference', { reference: state.refreshRunId })
        : null;
    const status = reference ? `${message} ${reference}` : message;
    if (!definition || metadata.mainserverSyncStates.length === 1) return [status];
    return [`${resolveStudioContentTypeLabel(definition)} · ${status}`];
  });
  return messages.length ? messages.join(' ') : null;
};

export const ContentListRefreshControls = ({
  contentsApi,
}: Readonly<{
  contentsApi: Pick<
    ReturnType<typeof useContents>,
    'error' | 'isRefreshing' | 'metadata' | 'refreshProjection' | 'refreshProjectionPending'
  >;
}>) => {
  const { error, isRefreshing, metadata, refreshProjection, refreshProjectionPending } = contentsApi;
  const showListRefreshStatus =
    isRefreshing &&
    !refreshProjectionPending &&
    (error !== null || !metadata?.hasRunningMainserverSync);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        disabled={refreshProjectionPending}
        onClick={() => void refreshProjection({ force: true })}
      >
        {refreshProjectionPending ? t('content.sync.refreshing') : t('content.sync.refresh')}
      </Button>
      <span
        className={showListRefreshStatus ? 'text-sm text-muted-foreground' : 'sr-only'}
        role="status"
      >
        {showListRefreshStatus ? t('content.messages.refreshing') : null}
      </span>
    </>
  );
};

export const ContentProjectionStatus = ({
  metadata,
}: {
  metadata: IamContentListMetadata | null;
}) => {
  const message = metadata ? renderProjectionSyncMessage(metadata) : null;
  return message ? <StudioNotice tone="info" role="status" title={message} /> : null;
};

export const ContentProjectionEmptyState = ({ isTotalFinal }: { isTotalFinal: boolean }) =>
  isTotalFinal ? (
    <div className="space-y-2">
      <h3 className="text-lg font-semibold text-foreground">{t('content.empty.title')}</h3>
      <p className="text-sm text-muted-foreground">{t('content.empty.body')}</p>
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">{t('content.sync.noAvailableResults')}</p>
  );
