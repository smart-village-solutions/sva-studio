import { useState } from 'react';
import { deleteConstructionSite } from './construction-sites.api.js';
import {
  Button,
  StudioFormSummary,
  StudioPersistentFormError,
  StudioDestructiveActionDialog,
  addStudioDestructiveNavigationFeedback,
  readStudioContentListReturn,
} from '@sva/studio-ui-react';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import type { useConstructionSiteEditor } from './construction-sites.editor-state.js';

export function EditorFeedback({
  s,
  created,
}: Readonly<{ s: ReturnType<typeof useConstructionSiteEditor>; created: boolean }>) {
  const pt = usePluginTranslation('construction-sites');
  return (
    <>
      {s.failure ? <StudioPersistentFormError message={pt(s.failure)} /> : null}
      {s.message === 'messages.saved' ? (
        <StudioFormSummary kind="success">{pt(s.message)}</StudioFormSummary>
      ) : s.message ? (
        <p role="status">{pt(s.message)}</p>
      ) : null}
      {s.record?.writeBlockedReason ? <p role="alert">{pt('messages.blocked')}</p> : null}
      {s.categoryError ? <p role="status">{pt('messages.categoryError')}</p> : null}
      {s.pending ? (
        <StudioPersistentFormError
          message={pt('messages.unknown')}
          retryLabel={pt('actions.recover')}
          retryDisabled={s.busy}
          onRetry={() => void s.recover()}
        />
      ) : null}
      {created && s.record && !s.pending ? (
        <Button asChild>
          <Link to="/admin/construction-sites/$id" params={{ id: s.record.id }}>
            {pt('actions.openSaved')}
          </Link>
        </Button>
      ) : null}
    </>
  );
}

export function useEditorActions(s: ReturnType<typeof useConstructionSiteEditor>) {
  const pt = usePluginTranslation('construction-sites');
  const listOrigin = readStudioContentListReturn(useLocation().state);
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const [deleted, setDeleted] = useState(false);
  const { id, record } = s;
  const listSearch = listOrigin?.search ?? {
    type: 'construction-sites.construction-site',
    page: 1,
  };
  if (!id || !record || s.loading || !s.access.canDelete || deleted)
    return { listOrigin, listSearch, deleted };
  const disabled = s.busy || Boolean(s.pending);
  const remove = async () => {
    if (disabled || s.saving.current) return;
    s.saving.current = true;
    s.setBusy(true);
    setDeleteError(undefined);
    try {
      await deleteConstructionSite(id, s.principal);
    } catch {
      setDeleteError(pt('deleteDialog.error'));
      s.saving.current = false;
      s.setBusy(false);
      return;
    }
    s.guard.acknowledgeSaved(s.guard.captureRevision());
    setDeleted(true);
    setDialogOpen(false);
    try {
      await navigate({
        to: '/admin/content',
        search: listSearch,
        state: (previous) =>
          addStudioDestructiveNavigationFeedback(previous, 'construction-sites', id),
      });
    } catch {
      // The deleted state keeps the list link available without allowing another write.
      return;
    }
  };
  return {
    listOrigin,
    listSearch,
    deleted,
    deleteButton: (
      <Button
        type="button"
        variant="destructive"
        disabled={disabled}
        onClick={() => {
          setDeleteError(undefined);
          setDialogOpen(true);
        }}
      >
        {pt('actions.delete')}
      </Button>
    ),
    deleteDialog: dialogOpen ? (
      <StudioDestructiveActionDialog
        open
        title={pt('deleteDialog.title')}
        description={pt('deleteDialog.description', { title: record.title })}
        confirmLabel={pt('actions.delete')}
        pendingLabel={pt('deleteDialog.pending')}
        cancelLabel={pt('actions.cancel')}
        pending={s.busy}
        errorMessage={deleteError}
        onCancel={() => setDialogOpen(false)}
        onConfirm={() => void remove()}
      />
    ) : null,
  };
}
