import type { normalizeListSearch, usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  StudioDestructiveActionDialog,
  StudioErrorState,
  useStudioTableInvalidation,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';

import { tourDetailPath, toursPath } from './descriptor.js';
import {
  deleteTour,
  getTourDeletionImpact,
  setTourVisibility,
  type TourDeletionImpact,
} from './tour-lifecycle.js';

type Translator = ReturnType<typeof usePluginTranslation>;
type Search = ReturnType<typeof normalizeListSearch>;

export function useLifecycle({
  id,
  scope,
  search,
  principal,
  refetch,
}: {
  id: string;
  scope: string;
  search: Search;
  principal?: MainserverPrincipalControlModel['value'];
  refetch: () => Promise<unknown>;
}) {
  const navigate = useNavigate();
  const { history } = useRouter();
  const invalidate = useStudioTableInvalidation();
  const [pending, setPending] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [impact, setImpact] = useState<{ scope: string; data: TourDeletionImpact }>();
  const actionScope = JSON.stringify([scope, id, principal]);
  const activeAction = useRef<object | undefined>(undefined);
  useLayoutEffect(() => {
    activeAction.current = { actionScope };
    return () => {
      activeAction.current = undefined;
    };
  }, [actionScope]);
  const confirmedImpact = impact?.scope === actionScope ? impact.data : undefined;
  const closeDelete = () => {
    setDeleteDialog(undefined);
    setImpact(undefined);
    setActionError(undefined);
  };
  const change = async (visible?: boolean) => {
    if (!principal || pending) return;
    setActionError(undefined);
    setPending(true);
    try {
      if (visible === undefined) {
        const origin = activeAction.current;
        const location = history.location;
        const isCurrent = () => activeAction.current === origin && history.location === location;
        const deletionImpact = await getTourDeletionImpact(id, principal);
        if (!isCurrent()) return;
        const blockedImpact = deletionImpact.hasSharedStops
          ? deletionImpact
          : await deleteTour(id, principal);
        if (blockedImpact) {
          if (isCurrent()) setImpact({ scope: actionScope, data: blockedImpact });
          return;
        }
        if (isCurrent()) {
          closeDelete();
          await navigate({ to: toursPath, search });
        }
      } else {
        await setTourVisibility(id, visible, principal);
        await refetch();
      }
      await invalidate(['tours']);
    } catch {
      setActionError(actionScope);
    } finally {
      setPending(false);
    }
  };
  return {
    change,
    closeDelete,
    confirmedImpact,
    pending,
    deleteOpen: deleteDialog === actionScope,
    failed: actionError === actionScope,
    openDelete: () => {
      closeDelete();
      setDeleteDialog(actionScope);
    },
  };
}

type Lifecycle = ReturnType<typeof useLifecycle>;

export function TourStatusActions({
  pt,
  search,
  visible,
  canChangeVisibility,
  mayDelete,
  lifecycle,
  disabled,
}: {
  pt: Translator;
  search: Search;
  visible: boolean;
  canChangeVisibility: boolean;
  mayDelete: boolean;
  lifecycle: Lifecycle;
  disabled: boolean;
}) {
  return (
    <>
      <Button asChild variant="secondary">
        <Link to={toursPath} search={search}>
          {pt('back')}
        </Link>
      </Button>
      {canChangeVisibility ? (
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || lifecycle.pending}
          onClick={() => void lifecycle.change(!visible)}
        >
          {pt(visible ? 'withdraw' : 'publish')}
        </Button>
      ) : null}
      {mayDelete ? (
        <Button
          type="button"
          variant="destructive"
          disabled={disabled || lifecycle.pending}
          onClick={lifecycle.openDelete}
        >
          {pt('actions.delete')}
        </Button>
      ) : null}
    </>
  );
}

export function TourLifecycleFeedback(props: Parameters<typeof TourDeleteDialog>[0]) {
  return (
    <>
      {props.lifecycle.failed && !props.lifecycle.deleteOpen ? (
        <StudioErrorState>{props.pt('lifecycleUnconfirmed')}</StudioErrorState>
      ) : null}
      <TourDeleteDialog {...props} />
    </>
  );
}

function TourDeleteDialog({
  tour,
  allowed,
  disabled,
  pt,
  lifecycle,
}: {
  tour?: { name?: string | null };
  allowed: boolean;
  disabled: boolean;
  pt: Translator;
  lifecycle: Lifecycle;
}) {
  const { closeDelete, confirmedImpact, deleteOpen, failed, pending } = lifecycle;
  return (
    <StudioDestructiveActionDialog
      open={allowed && deleteOpen}
      title={pt(confirmedImpact ? 'deleteSharedTitle' : 'deleteTitle')}
      description={pt(confirmedImpact ? 'deleteSharedDescription' : 'deleteDescription', {
        name: tour?.name || pt('title'),
      })}
      confirmLabel={pt('actions.delete')}
      confirmDisabled={disabled || Boolean(confirmedImpact?.hasSharedStops)}
      pendingLabel={pt('deleting')}
      cancelLabel={pt('cancel')}
      pending={pending}
      errorMessage={failed ? pt('lifecycleUnconfirmed') : null}
      onConfirm={() => {
        if (allowed && !disabled) void lifecycle.change();
      }}
      onCancel={closeDelete}
    >
      <p role="status" className="sr-only">
        {confirmedImpact ? pt('deleteSharedTitle') : null}
      </p>
      {confirmedImpact?.otherTours.length ? (
        <ul className="list-disc space-y-1 pl-5">
          {confirmedImpact.otherTours.map((other) => (
            <li key={other.id}>
              <Link
                to={tourDetailPath}
                params={{ id: other.id }}
                onClick={closeDelete}
                className="underline"
              >
                {other.name || other.id}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </StudioDestructiveActionDialog>
  );
}
