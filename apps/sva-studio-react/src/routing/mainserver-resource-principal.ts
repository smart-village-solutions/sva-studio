import type { IamContentOwnerPrincipal } from '@sva/core';
import {
  createMainserverReadHeaders,
  MainserverApiError,
  requestMainserverJson,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';
import {
  isSvaMainserverOwnershipContentType,
  isSvaMainserverTransferableContentType,
} from '@sva/sva-mainserver';
import type {
  ContentOwnershipPanelLabels,
  MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useParams, useSearch } from '@tanstack/react-router';
import React from 'react';
import { t } from '../i18n';
import { getContent } from '../lib/iam-api';
import { IamHttpError } from '../lib/iam-http-client';
import { getMainserverContentBinding } from '../lib/mainserver-content-bindings';
import { useMainserverPrincipalControl } from './mainserver-principal-control';

export const readStringParam = (value: unknown, fallback = ''): string => {
  return typeof value === 'string' ? value : fallback;
};

export type MainserverResourcePrincipalResolution =
  | Readonly<{ kind: 'loading' }>
  | Readonly<{ kind: 'error'; denied?: boolean }>
  | Readonly<{
      kind: 'ready';
      control: MainserverPrincipalControlModel;
      owner: Readonly<{
        displayName: string;
      }>;
    }>;

export type MainserverResolvedOwner = Readonly<{
  principal?: IamContentOwnerPrincipal;
  principalResolution: 'resolved' | 'unresolved' | 'failed';
  displayName: string;
}>;

export const resolveMainserverDetailUrl = (contentType: string, contentId: string): string => {
  const collection = getMainserverContentBinding(contentType)?.collectionSegment ?? 'generic-items';
  return `/api/v1/mainserver/${collection}/${encodeURIComponent(contentId)}`;
};

/**
 * What the ownership routes support for this content type, as the adapter declares it:
 * `owner` loads the owner and transfer authorization, `transfer` also offers the transfer.
 */
export const resolveContentOwnershipSupport = (
  contentType: string,
  contentId: string | undefined
): Readonly<{ owner: boolean; transfer: boolean }> => {
  const hasContent = contentId !== undefined && contentId.length > 0;
  return {
    owner: hasContent && isSvaMainserverOwnershipContentType(contentType),
    transfer: hasContent && isSvaMainserverTransferableContentType(contentType),
  };
};

export const resolveOwnershipTransferError = (error: unknown): string => {
  if (!(error instanceof MainserverApiError)) return t('content.ownership.error');
  if (error.code === 'content_transfer_identity_conflict')
    return t('content.batch.identityConflict');
  const key =
    error.code === 'content_transfer_permission_missing'
      ? 'permissionMissing'
      : error.code === 'content_transfer_target_invalid'
        ? 'targetInvalid'
        : error.code === 'content_transfer_target_credentials_missing'
          ? 'credentialsMissing'
          : error.code === 'content_transfer_target_verification_failed'
            ? 'targetVerificationFailed'
            : error.code === 'content_transfer_type_unsupported'
              ? 'unsupported'
              : error.code === 'content_transfer_reconciliation_required'
                ? 'reconciliationRequired'
                : error.code === 'content_transfer_provider_rejected'
                  ? 'providerRejected'
                  : error.code.includes('binding') ||
                      error.code === 'content_transfer_source_changed'
                    ? 'bindingInvalid'
                    : 'error';
  return t(`content.ownership.${key}`);
};

export const ownershipPanelLabels = (): ContentOwnershipPanelLabels => ({
  title: t('content.ownership.title'),
  currentOwner: t('content.ownership.currentOwner'),
  ownerUnresolved: t('content.ownership.ownerUnresolved'),
  ownerResolutionFailed: t('content.ownership.ownerResolutionFailed'),
  account: t('content.ownership.account'),
  organization: t('content.ownership.organization'),
  verificationRequired: t('content.ownership.verificationRequired'),
  transferUnavailable: t('content.ownership.transferUnavailable'),
  transferForbidden: t('content.ownership.transferForbidden'),
  transferAction: t('content.ownership.transferAction'),
  dialogTitle: t('content.ownership.dialogTitle'),
  dialogDescription: t('content.ownership.dialogDescription'),
  targetOwner: t('content.ownership.targetOwner'),
  targetPlaceholder: t('content.ownership.targetPlaceholder'),
  search: t('content.ownership.search'),
  loading: t('content.ownership.loading'),
  loadError: t('content.ownership.loadError'),
  noTargets: t('content.ownership.noTargets'),
  refineSearch: t('content.ownership.refineSearch'),
  confirmation: t('content.ownership.confirmation'),
  accessWarning: t('content.ownership.accessWarning'),
  authorEffect: t('content.ownership.mainserverAuthorEffect'),
  cancel: t('content.ownership.cancel'),
  confirm: t('content.ownership.confirm'),
  transferring: t('content.ownership.transferring'),
  success: t('content.ownership.success'),
  transferError: t('content.ownership.error'),
});

const loadProjectedPrincipal = async (contentId: string, contentType: string) => {
  try {
    return (await getContent(contentId, { contentType })).data;
  } catch (error) {
    if (error instanceof IamHttpError && error.status === 404 && error.code === 'not_found') {
      // The typed detail endpoint authorizes the current resource independently of the projection.
      return undefined;
    }
    throw error;
  }
};

const resolveUnprojectedReadOptions = (
  control: MainserverPrincipalControlModel | undefined,
  requestedPrincipal: unknown
) => {
  if (control?.kind === 'fixed' && control.value === 'organization') {
    const personal = { value: 'user' as const, label: t('content.principal.user') };
    return requestedPrincipal === 'user'
      ? ([personal, control] as const)
      : ([control, personal] as const);
  }
  if (control?.kind !== 'selectable') return [undefined, undefined] as const;
  const requested = control.options.find((option) => option.value === requestedPrincipal);
  const preferred = requested ?? control.options.find((option) => option.value === control.value);
  const alternate = control.options.find((option) => option.value !== preferred?.value);
  const alternateReady = alternate && control.readinessByPrincipal?.[alternate.value] === 'ready';
  return !requested && alternateReady && control.readinessByPrincipal?.[control.value] !== 'ready'
    ? ([alternate, preferred] as const)
    : ([preferred, alternate] as const);
};

const retryablePrincipalReadCodes = new Set([
  'forbidden',
  'not_found',
  'http_403',
  'http_404',
  'job_not_found',
  'construction_site_not_found',
  'organization_mainserver_credentials_missing',
  'missing_credentials',
  'partial_credentials',
  'acting_principal_not_allowed',
]);

const temporaryPrincipalReadCodes = new Set([
  'database_unavailable',
  'identity_provider_unavailable',
  'network_error',
  'token_request_failed',
]);

const isRetryableRead = (error: unknown): error is MainserverApiError =>
  error instanceof MainserverApiError &&
  (retryablePrincipalReadCodes.has(error.code) || temporaryPrincipalReadCodes.has(error.code));

const resolveProviderName = (provider?: { id?: string; name?: string } | null) =>
  provider?.name?.trim() || provider?.id?.trim() || t('content.ownership.ownerUnresolved');

const loadResourceDetail = async (
  url: string,
  principal: MainserverActingPrincipalType,
  alternate: MainserverActingPrincipalType | undefined,
  isActive: () => boolean
) => {
  type Detail = { readonly data: { dataProvider?: { id?: string; name?: string } | null } };
  const read = (source: MainserverActingPrincipalType) =>
    requestMainserverJson<Detail>({ url, init: { headers: createMainserverReadHeaders(source) } });
  if (alternate) {
    try {
      let selected: MainserverActingPrincipalType | undefined;
      const result = await requestMainserverJson<Detail>({
        url,
        onResponse: (meta) => {
          selected = meta.actingPrincipalType;
        },
      });
      if (selected) return { ...result, principal: selected };
    } catch (error) {
      const requiresSource =
        error instanceof MainserverApiError && error.code === 'acting_principal_type_required';
      if (!requiresSource && !isRetryableRead(error)) throw error;
    }
    // Older and compatibility-mode servers may require an explicit source.
    if (!isActive()) throw new Error('editor_context_changed');
  }
  try {
    return { ...(await read(principal)), principal };
  } catch (error) {
    if (!alternate || !isActive() || !isRetryableRead(error)) {
      throw error;
    }
    try {
      return { ...(await read(alternate)), principal: alternate };
    } catch (alternateError) {
      if (temporaryPrincipalReadCodes.has(error.code)) throw error;
      throw alternateError;
    }
  }
};

const isResourceAccessDenied = (cause: unknown) =>
  (cause instanceof IamHttpError && cause.status === 403) ||
  (cause instanceof MainserverApiError && ['forbidden', 'http_403'].includes(cause.code));

const isPrincipal = (value: unknown): value is MainserverActingPrincipalType =>
  value === 'user' || value === 'organization';

const resolveControlLabel = (control?: MainserverPrincipalControlModel) =>
  control?.kind === 'fixed'
    ? control.label
    : control?.options.find((option) => option.value === control.value)?.label;

export const useMainserverResourcePrincipalControl = (
  contentType: string
): MainserverResourcePrincipalResolution => {
  const params = useParams({ strict: false });
  const contentId = readStringParam(params.contentId, readStringParam(params.id)) || undefined;
  const editorPrincipalResolution = useMainserverPrincipalControl();
  const { principal: requestedPrincipal } = useSearch({ strict: false }) as { principal?: unknown };
  const editorControl =
    editorPrincipalResolution.kind === 'ready' ? editorPrincipalResolution.control : undefined;
  const editorPrincipal = editorControl?.value;
  const editorPrincipalLabel = resolveControlLabel(editorControl);
  const [preferredOption, alternateOption] = resolveUnprojectedReadOptions(
    editorControl,
    requestedPrincipal
  );
  const explicit = isPrincipal(requestedPrincipal) ? requestedPrincipal : undefined;
  const readPrincipal = preferredOption?.value ?? editorPrincipal;
  const readLabel = preferredOption?.label ?? editorPrincipalLabel;
  const alternatePrincipal = alternateOption?.value;
  const alternateLabel = alternateOption?.label;
  const editorPrincipalFallback = React.useRef({
    principal: editorPrincipal,
    label: editorPrincipalLabel,
    readLabel,
    alternateLabel,
  });
  if (editorPrincipal) {
    editorPrincipalFallback.current = {
      principal: editorPrincipal,
      label: editorPrincipalLabel,
      readLabel,
      alternateLabel,
    };
  }
  const [resolution, setResolution] = React.useState<MainserverResourcePrincipalResolution>({
    kind: 'loading',
  });

  React.useEffect(() => {
    if (!contentId) {
      setResolution({ kind: 'error' });
      return;
    }

    let active = true;
    setResolution({ kind: 'loading' });

    void loadProjectedPrincipal(contentId, contentType)
      .then(async (data) => {
        if (!active) {
          return;
        }

        const projectedPrincipal = data?.credentialSource;
        const preferred =
          explicit ??
          projectedPrincipal ??
          readPrincipal ??
          (data && editorPrincipalFallback.current.principal);
        if (!isPrincipal(preferred)) {
          setResolution({ kind: 'error' });
          return;
        }

        const detail = await loadResourceDetail(
          resolveMainserverDetailUrl(contentType, contentId),
          preferred,
          explicit
            ? undefined
            : preferred === alternatePrincipal
              ? readPrincipal
              : alternatePrincipal,
          () => active
        );
        if (!active) return;
        const principal = detail.principal;
        const principalLabel =
          principal === alternatePrincipal
            ? editorPrincipalFallback.current.alternateLabel
            : editorPrincipalFallback.current.readLabel;

        setResolution({
          kind: 'ready',
          control: {
            kind: 'fixed',
            value: principal,
            label:
              (principal === projectedPrincipal && data?.sourceDataProviderName?.trim()) ||
              principalLabel ||
              editorPrincipalFallback.current.label ||
              t(
                principal === 'organization'
                  ? 'content.principal.organization'
                  : 'content.principal.user'
              ),
          },
          owner: {
            displayName: resolveProviderName(detail.data.dataProvider),
          },
        });
      })
      .catch((cause: unknown) => {
        if (active) {
          setResolution({ kind: 'error', denied: isResourceAccessDenied(cause) });
        }
      });

    return () => {
      active = false;
    };
  }, [contentId, contentType, editorPrincipal, readPrincipal, alternatePrincipal, explicit]);

  return resolution;
};
