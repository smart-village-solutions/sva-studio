import type {
  ApiListResponse,
  CreateIamContentInput,
  IamContentListItem,
  UpdateIamContentInput,
} from '@sva/core';

import type { MainserverContentType } from './mainserver-content-bindings';

export type ContentSelectionItem = Pick<
  IamContentListItem,
  'id' | 'contentType' | 'title' | 'historyRef' | 'credentialSource'
>;

export type CreateContentPayload = CreateIamContentInput;

export type UpdateContentPayload = UpdateIamContentInput;

export type IamContentProjectionSyncState = Readonly<{
  contentType: MainserverContentType;
  lastStartedAt?: string;
  lastSucceededAt?: string;
  lastFailedAt?: string;
  lastErrorCode?: string;
  refreshRunId?: string;
  credentialRecovery?: ContentCredentialRecovery;
  isStale: boolean;
  isSyncRunning: boolean;
  hasSnapshot: boolean;
  snapshotState?:
    | 'empty'
    | 'partial_running'
    | 'partial_failed'
    | 'complete_fresh'
    | 'complete_refreshing'
    | 'complete_failed';
  refreshPhase?: 'hot' | 'reconciliation';
  completedPage?: number;
  availableCount?: number;
  isTotalFinal?: boolean;
  skippedInvalidCount?: number;
}>;

export type IamContentListMetadata = Readonly<{
  mainserverSyncStates: readonly IamContentProjectionSyncState[];
  hasStaleMainserverContent: boolean;
  hasBlockingSyncGap: boolean;
  hasRunningMainserverSync: boolean;
  availableCount?: number;
  totalCount?: number;
  selectionLimit?: number;
  isTotalFinal?: boolean;
}>;

export type IamContentListResponse = ApiListResponse<IamContentListItem> &
  Readonly<{
    metadata?: IamContentListMetadata;
  }>;

export type RefreshProjectedContentsPayload = Readonly<{
  visibleTypes?: readonly string[];
  force?: boolean;
  recoverCredentials?: boolean;
  originalRequestId?: string;
}>;

export type RefreshProjectedContentsResult = Readonly<{
  status: 'accepted' | 'already_running' | 'completed' | 'failed';
  syncStates: readonly IamContentProjectionSyncState[];
  credentialRecovery?: readonly ContentCredentialRecovery[];
  requestId?: string;
}>;

export type MainserverAuthoringDiagnostics = Readonly<{
  bindings: Readonly<{
    byStatus: Readonly<Record<string, number>>;
    byPrincipalType: Readonly<Record<string, number>>;
    rotationPrincipalCount: number;
    recent: readonly Readonly<{
      principalType: 'organization' | 'user';
      principalId: string;
      credentialFingerprintPrefix: string;
      dataProviderId: string;
      status: 'pending' | 'verified' | 'conflict' | 'historical' | 'revoked';
      evidenceKind: 'create_response' | 'create_reread' | 'identity_endpoint';
      lastObservedAt: string;
    }>[];
  }>;
  mutations: Readonly<{
    byAuthorizationMode: Readonly<Record<string, number>>;
    byResolverMode: Readonly<Record<string, number>>;
    byReconciliationStatus: Readonly<Record<string, number>>;
    automaticModeSwitchCount: number;
    shadowDifferenceCount: number;
    recent: readonly Readonly<{
      operationExternalId: string;
      actionId: string;
      contentType: string;
      contentId?: string;
      actingPrincipalType: 'organization' | 'user';
      credentialFingerprintPrefix: string;
      authorizationMode: 'credential_visible_compatibility' | 'exact';
      resolverMode: 'automatic' | 'compatibility' | 'shadow';
      candidateAuthorizationMode?: 'credential_visible_compatibility' | 'exact';
      candidateAllowed?: boolean;
      shadowDifference: boolean;
      providerOutcome: 'pending' | 'succeeded' | 'failed' | 'unknown';
      reconciliationStatus: 'complete' | 'failed' | 'pending' | 'reconciliation_required';
      attemptCount: number;
      lastErrorCode?: string;
      credentialRecovery?: ContentCredentialRecovery;
      updatedAt: string;
    }>[];
  }>;
}>;

export type ContentCredentialRecovery = Readonly<{
  instanceId: string;
  contentType: string;
  source: 'user' | 'organization' | 'unknown';
  outcome: 'checking' | 'restored' | 'reloaded' | 'not_possible' | 'failed';
  reasonCode: string;
  occurredAt: string;
  requestId?: string;
  originalRequestId?: string;
}>;

export type ContentBounds = [west: number, south: number, east: number, north: number];
export type ContentMapQuery = { bounds?: ContentBounds; details?: number; cells?: number[] };
export type ContentGroup = {
  cell: number;
  bounds: ContentBounds;
  count: number;
  type: string | null;
  id?: string;
};
export type ContentMapResult = {
  total: number;
  counts: Record<string, number>;
  extent?: ContentBounds;
  groups: ContentGroup[];
  members?: { id: string; type: string; title: string }[];
  matching: number;
  incomplete?: boolean;
  syncing?: boolean;
};
