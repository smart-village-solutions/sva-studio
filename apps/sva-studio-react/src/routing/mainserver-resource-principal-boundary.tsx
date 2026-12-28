import type { IamContentOwnershipTarget } from '@sva/core';
import {
  createMainserverMutationHeaders,
  createMainserverReadHeaders,
  requestMainserverJson,
} from '@sva/plugin-sdk';
import {
  ContentOwnershipPanel,
  ContentOwnershipSlotsProvider,
  StudioLoadingState,
  cn,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useNavigate, useParams } from '@tanstack/react-router';
import React from 'react';
import { Alert, AlertDescription } from '../components/ui/alert';
import { useMainserverMutationCapabilities } from '../hooks/use-mainserver-mutation-capabilities';
import { t } from '../i18n';
import { useAuth } from '../providers/auth-provider';
import {
  readStringParam,
  resolveContentOwnershipSupport,
  resolveMainserverDetailUrl,
  resolveOwnershipTransferError,
  ownershipPanelLabels,
  useMainserverResourcePrincipalControl,
  type MainserverResolvedOwner,
} from './mainserver-resource-principal';

const confirmedOwnerName = (
  provider: Readonly<{ id?: string; name?: string }> | null | undefined
) => provider?.name?.trim() || provider?.id?.trim();

const resolveTransferLabels = (
  transferAuthorized: boolean | 'loading' | 'error',
  mutationCapabilities: ReturnType<typeof useMainserverMutationCapabilities>,
  supported: boolean
) => {
  const labels = ownershipPanelLabels();
  const transferHint =
    transferAuthorized === 'error' || mutationCapabilities.error
      ? t('content.ownership.checkFailed')
      : transferAuthorized === 'loading' || mutationCapabilities.isLoading
        ? t('content.ownership.checking')
        : undefined;
  if (!transferHint) return labels;
  return {
    ...labels,
    transferForbidden: transferHint,
    transferUnavailable: supported ? transferHint : labels.transferUnavailable,
  };
};

export const MainserverResourcePrincipalBoundary = ({
  children,
  contentType,
}: Readonly<{
  children: (control: MainserverPrincipalControlModel) => React.ReactNode;
  contentType: string;
}>) => {
  const { user } = useAuth();
  const resolution = useMainserverResourcePrincipalControl(contentType);
  const mutationCapabilities = useMainserverMutationCapabilities();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const contentId = readStringParam(params.contentId, readStringParam(params.id));
  const [resolvedOwner, setResolvedOwner] = React.useState<MainserverResolvedOwner | null>(null);
  const [transferAuthorized, setTransferAuthorized] = React.useState<boolean | 'loading' | 'error'>(
    'loading'
  );
  React.useEffect(() => setResolvedOwner(null), [contentId, contentType]);
  const lastReady = React.useRef<{
    key: string;
    resolution: Extract<
      ReturnType<typeof useMainserverResourcePrincipalControl>,
      { kind: 'ready' }
    >;
  } | null>(null);
  const resourceKey = `${contentType}:${contentId}`;
  React.useLayoutEffect(() => {
    if (resolution.kind === 'ready') lastReady.current = { key: resourceKey, resolution };
  }, [resolution, resourceKey]);
  const ready =
    resolution.kind === 'ready'
      ? resolution
      : lastReady.current?.key === resourceKey
        ? lastReady.current.resolution
        : null;
  const ownershipSupport = resolveContentOwnershipSupport(contentType, contentId);
  const transferCapabilityConfirmed = mutationCapabilities.enabledActions.includes(
    'content.transferOwnership'
  );
  const actingPrincipalType =
    resolution.kind === 'ready' ? resolution.control.value : ('user' as const);
  const baseUrl = contentId
    ? `/api/v1/mainserver/content-ownership/${encodeURIComponent(
        contentType
      )}/${encodeURIComponent(contentId)}`
    : undefined;
  const loadOwnershipTargets = React.useCallback(
    async ({
      type,
      page,
      pageSize,
      search,
    }: {
      readonly type: 'account' | 'organization';
      readonly page: number;
      readonly pageSize: number;
      readonly search?: string;
    }) => {
      if (!baseUrl) throw new Error('content_transfer_content_id_missing');
      const query = new URLSearchParams({ type, page: String(page), pageSize: String(pageSize) });
      if (search) query.set('q', search);
      const response = await requestMainserverJson<{
        readonly data: readonly IamContentOwnershipTarget[];
        readonly pagination: Readonly<{ total: number }>;
        readonly currentOwner: MainserverResolvedOwner;
      }>({
        url: `${baseUrl}/targets?${query.toString()}`,
        init: { headers: createMainserverReadHeaders(actingPrincipalType) },
      });
      setResolvedOwner(response.currentOwner);
      return { items: response.data, total: response.pagination.total };
    },
    [actingPrincipalType, baseUrl]
  );
  React.useEffect(() => {
    if (resolution.kind !== 'ready' || !ownershipSupport.owner) {
      setTransferAuthorized('loading');
      return;
    }
    setTransferAuthorized('loading');
    let active = true;
    void requestMainserverJson<{
      readonly data: Readonly<{ canTransfer: boolean }>;
      readonly currentOwner: MainserverResolvedOwner;
    }>({
      url: `${baseUrl}/authorization`,
      init: { headers: createMainserverReadHeaders(actingPrincipalType) },
    }).then(
      (response) => {
        if (!active) return;
        setResolvedOwner(response.currentOwner);
        setTransferAuthorized(response.data.canTransfer);
      },
      () => active && setTransferAuthorized('error')
    );
    return () => {
      active = false;
    };
  }, [ownershipSupport.owner, actingPrincipalType, baseUrl, resolution.kind, user?.id]);
  const unavailable =
    resolution.kind === 'loading' ? (
      <StudioLoadingState className={cn({ 'sr-only': Boolean(ready) })}>
        {t('content.principal.resourceLoading')}
      </StudioLoadingState>
    ) : resolution.kind === 'error' ? (
      <Alert className="border-destructive/40 bg-destructive/5 text-destructive">
        <AlertDescription>
          {resolution.denied
            ? t('content.principal.resourceDenied')
            : t('content.principal.resourceUnavailable')}
        </AlertDescription>
      </Alert>
    ) : null;
  if (!ready) return unavailable;

  const panel = (
    <ContentOwnershipPanel
      currentOwner={
        resolvedOwner
          ? {
              principal: resolvedOwner.principal,
              principalResolution: resolvedOwner.principalResolution,
              displayName:
                resolvedOwner.principalResolution === 'unresolved' && resolvedOwner.displayName
                  ? t('content.ownership.externalOwner', { name: resolvedOwner.displayName })
                  : resolvedOwner.displayName,
            }
          : ready.owner
      }
      supported={ownershipSupport.transfer && transferCapabilityConfirmed}
      canTransfer={resolution.kind === 'ready' && Boolean(user) && transferAuthorized === true}
      labels={resolveTransferLabels(
        transferAuthorized,
        mutationCapabilities,
        ownershipSupport.transfer
      )}
      loadTargets={loadOwnershipTargets}
      resolveTransferError={resolveOwnershipTransferError}
      onTransfer={async (target) => {
        if (!baseUrl || !contentId) throw new Error('content_transfer_content_id_missing');
        await requestMainserverJson({
          url: `${baseUrl}/transfer`,
          init: {
            method: 'POST',
            headers: createMainserverMutationHeaders(actingPrincipalType),
            body: JSON.stringify({ targetPrincipal: target.principal }),
          },
        });
        try {
          const detail = await requestMainserverJson<{
            readonly data: Readonly<{
              dataProvider?: Readonly<{ id?: string; name?: string }> | null;
            }>;
          }>({
            url: resolveMainserverDetailUrl(contentType, contentId),
            init: { headers: createMainserverReadHeaders(actingPrincipalType) },
          });
          const confirmedName = confirmedOwnerName(detail.data.dataProvider);
          if (!confirmedName) throw new Error('content_transfer_owner_missing');
          setResolvedOwner({
            principal: target.principal,
            principalResolution: 'resolved',
            displayName: confirmedName,
          });
        } catch {
          await navigate({ to: '/content' });
        }
      }}
    />
  );
  return (
    <>
      {unavailable}
      <ContentOwnershipSlotsProvider value={{ panel }}>
        <fieldset disabled={resolution.kind !== 'ready' || !user} className="min-w-0 border-0 p-0">
          {children(ready.control)}
        </fieldset>
      </ContentOwnershipSlotsProvider>
    </>
  );
};
