import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  StudioDestructiveActionDialog,
  addStudioDestructiveNavigationFeedback,
  readStudioContentListReturn,
  ContentOwnershipPanelSlot,
  StudioDetailPageTemplate,
  StudioDetailTabs,
  StudioFormSummaryErrors,
  StudioLoadingState,
  StudioSaveButton,
  MainserverPrincipalControl,
  resolveMainserverPrincipalOptions,
  isMainserverPrincipalReady,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { deleteConstructionSite } from './construction-sites.api.js';
import { EditorFeedback } from './construction-sites.editor-feedback.js';
import type { useConstructionSiteEditor } from './construction-sites.editor-state.js';
import {
  ConstructionSiteBasisFields,
  ConstructionSiteContentFields,
  constructionSiteFieldId,
} from './construction-sites.fields.js';
type Props = Readonly<{
  state: ReturnType<typeof useConstructionSiteEditor>;
  principalControl?: MainserverPrincipalControlModel;
  history: ReactNode;
}>;
export function ConstructionSiteEditor({ state: s, principalControl, history }: Props) {
  const pt = usePluginTranslation('construction-sites');
  const listOrigin = readStudioContentListReturn(useLocation().state);
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const [deleted, setDeleted] = useState(false);
  const canDelete = s.id && s.record && !s.loading && s.access.canDelete;
  const listSearch = listOrigin?.search ?? {
    type: 'construction-sites.construction-site',
    page: 1,
  };
  const remove = async () => {
    if (!canDelete || !s.id || s.busy || s.pending || s.saving.current) return;
    s.saving.current = true;
    s.setBusy(true);
    setDeleteError(undefined);
    try {
      await deleteConstructionSite(s.id, s.principal);
    } catch {
      setDeleteError(pt('deleteDialog.error'));
      s.saving.current = false;
      s.setBusy(false);
      return;
    }
    const id = s.id;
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
  const created = !s.id && Boolean(s.record);
  const canSave =
    (s.id ? Boolean(s.record) && s.access.canUpdate : s.access.canCreate) &&
    !s.record?.writeBlockedReason &&
    !created;
  const disabled = s.busy || Boolean(s.pending) || !canSave;
  return (
    <StudioDetailPageTemplate
      stickyActions
      title={pt(s.id ? 'editor.edit' : 'editor.create')}
      description={!s.id ? pt('editor.intro') : undefined}
      actions={
        <>
          {canDelete && !deleted ? (
            <Button
              type="button"
              variant="destructive"
              disabled={s.busy || Boolean(s.pending)}
              onClick={() => {
                setDeleteError(undefined);
                setDialogOpen(true);
              }}
            >
              {pt('actions.delete')}
            </Button>
          ) : null}
          <Button asChild variant="secondary">
            <Link
              to="/admin/content"
              search={listSearch}
              state={(previous) => ({ ...previous, contentListReturn: listOrigin })}
            >
              {pt('actions.back')}
            </Link>
          </Button>
        </>
      }
      primaryAction={
        canSave && !deleted ? (
          <EditorSaveButton s={s} disabled={disabled} principalControl={principalControl} />
        ) : undefined
      }
    >
      {dialogOpen && canDelete ? (
        <StudioDestructiveActionDialog
          open
          title={pt('deleteDialog.title')}
          description={pt('deleteDialog.description', { title: s.record?.title ?? s.id ?? '' })}
          confirmLabel={pt('actions.delete')}
          pendingLabel={pt('deleteDialog.pending')}
          cancelLabel={pt('actions.cancel')}
          pending={s.busy}
          errorMessage={deleteError}
          onCancel={() => setDialogOpen(false)}
          onConfirm={() => void remove()}
        />
      ) : null}
      {deleted ? (
        <p role="status">{pt('deleteDialog.done')}</p>
      ) : s.loading ? (
        <StudioLoadingState>{pt('messages.loading')}</StudioLoadingState>
      ) : (
        <form
          id="construction-site-form"
          className="space-y-6"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave && !disabled) void s.save();
          }}
        >
          <EditorFeedback s={s} created={created} />
          <EditorPrincipal s={s} created={created} principalControl={principalControl} />
          <EditorPanels s={s} disabled={disabled} history={history} />
        </form>
      )}
    </StudioDetailPageTemplate>
  );
}

function EditorPrincipal({
  s,
  created,
  principalControl,
}: Readonly<{
  s: Props['state'];
  created: boolean;
  principalControl?: MainserverPrincipalControlModel;
}>) {
  const pt = usePluginTranslation('construction-sites');
  const { id } = s;
  return (
    <fieldset disabled={s.busy || s.dirty || Boolean(s.pending) || created}>
      <MainserverPrincipalControl
        fixedLabel={!id ? pt('principal.responsible') : undefined}
        id="cs-principal"
        label={pt(id ? 'principal.actAs' : 'principal.createAs')}
        value={s.principal}
        onChange={s.setPrincipal}
        options={resolveMainserverPrincipalOptions(principalControl, {
          value: s.principal,
          label: pt(`principal.${s.principal}`),
        })}
        contextOptions={principalControl?.contextOptions}
        onContextChange={principalControl?.onContextChange}
        readinessByPrincipal={principalControl?.readinessByPrincipal}
        readinessMessage={principalControl?.readinessMessage}
      />
    </fieldset>
  );
}
function focusMediaUrl(field: string) {
  const mediaUrl = /^cs-mediaContents-(\d+)-sourceUrl-url$/.exec(field);
  if (mediaUrl)
    globalThis.setTimeout(() => {
      const input = document.querySelectorAll<HTMLInputElement>(
        '#cs-mediaContents input[id^="content-media-"][id$="-url"]'
      )[Number(mediaUrl[1])];
      if (!input) return;
      const details = input.closest('details');
      if (details) details.open = true;
      input.focus();
    }, 0);
}
function EditorPanels({
  s,
  disabled,
  history,
}: Readonly<{ s: Props['state']; disabled: boolean; history: ReactNode }>) {
  const pt = usePluginTranslation('construction-sites');
  const [tab, setTab] = useState<'basis' | 'content' | 'history'>('basis');
  const lifecycle = s.record?.visible ? 'content.changeStatus' : 'content.publish';
  const canPublish = s.record
    ? s.access.session.unscopedPermissionActions.includes(lifecycle) ||
      s.resourceAccess[lifecycle] === true
    : s.access.permissionActions.includes(lifecycle);
  const fields = {
    draft: s.draft,
    sourcePreview: s.record?.sourcePreview,
    change: s.change,
    errors: s.errors,
    categories: s.categories,
    categoriesLoading: s.categoriesLoading,
    categoryError: s.categoryError,
    disabled,
    canPublish,
    onGeometryDrawingChange: s.setGeometryDrawing,
    geometryDrawing: s.geometryDrawing,
  };
  const content = (
    <fieldset disabled={disabled} className="min-w-0 space-y-6">
      <ConstructionSiteContentFields key={s.key} {...fields} />
    </fieldset>
  );
  const basis = (
    <div className="space-y-6">
      {s.id && s.record ? <ContentOwnershipPanelSlot /> : null}
      <fieldset disabled={disabled} className="min-w-0 space-y-6">
        <ConstructionSiteBasisFields {...fields} />
      </fieldset>
    </div>
  );
  const tabs = [
    { id: 'basis' as const, label: pt('tabs.basis'), icon: 'basis' as const, panel: basis },
    { id: 'content' as const, label: pt('tabs.content'), icon: 'content' as const, panel: content },
    {
      id: 'history' as const,
      label: pt('tabs.history'),
      icon: 'history' as const,
      panel: history,
    },
  ];
  return (
    <>
      <StudioFormSummaryErrors
        onSelectError={({ field }) => {
          setTab(/^cs-(title|dates|visible)/.test(field) ? 'basis' : 'content');
          focusMediaUrl(field);
        }}
        title={pt('validation.summary')}
        errors={[...new Set(s.errors.map(constructionSiteFieldId))].map((field) => ({
          field,
          message: pt('validation.invalid'),
        }))}
      />
      {s.id ? (
        <StudioDetailTabs
          ariaLabel={pt('tabs.label')}
          mobileSelectLabel={pt('tabs.label')}
          value={tab}
          onValueChange={setTab}
          tabs={tabs}
          keepMounted
        />
      ) : (
        <>
          {basis}
          {content}
        </>
      )}
    </>
  );
}
function EditorSaveButton({
  s,
  disabled,
  principalControl,
}: Readonly<{
  s: Props['state'];
  disabled: boolean;
  principalControl?: MainserverPrincipalControlModel;
}>) {
  const pt = usePluginTranslation('construction-sites');
  return (
    <StudioSaveButton
      type="submit"
      form="construction-site-form"
      status={s.busy ? 'saving' : s.message === 'messages.saved' ? 'saved' : 'idle'}
      disabled={
        disabled ||
        s.geometryDrawing ||
        (!s.id && !isMainserverPrincipalReady(principalControl, s.principal))
      }
      labels={{
        idle: pt(s.id ? 'actions.update' : 'actions.create'),
        saving: pt('actions.saving'),
        saved: pt('actions.saved'),
      }}
    />
  );
}
