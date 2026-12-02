import { readSessionAccessSnapshot, subscribeSessionAccessSnapshot } from '@sva/plugin-sdk';
import {
  isMainserverPrincipalReady,
  type MainserverPrincipalControlModel,
  type MainserverPrincipalType,
} from '@sva/studio-ui-react';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { DetailRead, TourDetailRecord } from './tour-detail-content.js';
import { apiPath, useTourRead } from './tours.pages.js';

function tourCapabilities({
  canUpdate,
  canDelete,
  principalControl,
  tour,
  access,
}: {
  canUpdate?: boolean;
  canDelete?: boolean;
  principalControl?: MainserverPrincipalControlModel;
  tour?: TourDetailRecord;
  access: ReturnType<typeof readSessionAccessSnapshot>;
}) {
  const editControl =
    canUpdate && access.permissionActions.includes('tours.update') ? principalControl : undefined;
  const principal = principalControl?.value;
  const ready = Boolean(
    principalControl && principal && isMainserverPrincipalReady(principalControl, principal)
  );
  const visible = tour?.visible === true;
  const mayEdit = Boolean(tour && ready && editControl);
  const canChangeVisibility =
    mayEdit &&
    access.permissionActions.includes(visible ? 'content.changeStatus' : 'content.publish');
  const mayDelete = Boolean(
    tour && ready && canDelete && access.permissionActions.includes('tours.delete')
  );
  return { editControl, principal, visible, mayEdit, canChangeVisibility, mayDelete };
}

export type DetailProps = {
  canUpdate?: boolean;
  canDelete?: boolean;
  authorizationPending?: boolean;
  principalControl?: MainserverPrincipalControlModel;
};

export function useTourDetailContext({
  id,
  canUpdate,
  canDelete,
  principalControl: control,
  authorizationPending = false,
}: DetailProps & { id: string }) {
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const scope = JSON.stringify([access.subjectId, access.instanceId, access.organizationId]);
  const { principalControl, readPrincipal, choosePrincipal } = useTourPrincipal(
    authorizedTourControl(control, canUpdate, canDelete, access),
    scope,
    authorizationPending
  );
  const result = useTourRead<{ data: TourDetailRecord }>(
    `${apiPath}/${encodeURIComponent(id)}`,
    readPrincipal
  );
  const tour = result.data?.data;
  const capabilities = tourCapabilities({ canUpdate, canDelete, principalControl, tour, access });
  const editorScope = useTourEditorScope(
    scope,
    capabilities.mayEdit && !authorizationPending ? capabilities.editControl : undefined,
    authorizationPending && canRetainTourEditor(result, access)
  );
  return {
    result,
    scope,
    tour,
    principalControl,
    choosePrincipal,
    ...capabilities,
    ...editorScope,
  };
}

function authorizedTourControl(
  control: MainserverPrincipalControlModel | undefined,
  canUpdate: boolean | undefined,
  canDelete: boolean | undefined,
  access: ReturnType<typeof readSessionAccessSnapshot>
) {
  const mayUpdate = canUpdate && access.permissionActions.includes('tours.update');
  const mayDelete = canDelete && access.permissionActions.includes('tours.delete');
  return mayUpdate || mayDelete ? control : undefined;
}

function useTourPrincipal(
  control: MainserverPrincipalControlModel | undefined,
  scope: string,
  authorizationPending: boolean
) {
  const [selection, setSelection] = useState<{ scope: string; value: MainserverPrincipalType }>();
  const selected = selection?.scope === scope ? selection.value : undefined;
  const selectedOverride =
    control?.kind === 'selectable' &&
    selected !== control.value &&
    control.options.some(({ value }) => value === selected)
      ? selected
      : undefined;
  const principalControl =
    control && selectedOverride ? { ...control, value: selectedOverride } : control;
  return {
    principalControl,
    readPrincipal: authorizationPending ? selected : selectedOverride,
    choosePrincipal: (value: MainserverPrincipalType) =>
      setSelection(value === control?.value ? undefined : { scope, value }),
  };
}

function canRetainTourEditor(
  result: DetailRead,
  access: ReturnType<typeof readSessionAccessSnapshot>
) {
  return (
    access.permissionActions.includes('tours.update') &&
    result.isAvailable &&
    Boolean(result.data?.data) &&
    !result.error
  );
}

function useTourEditorScope(
  scope: string,
  control: MainserverPrincipalControlModel | undefined,
  keepDuringAuthorization: boolean
) {
  type Editor = {
    key: string;
    scope: string;
    control: MainserverPrincipalControlModel;
  };
  const [draftEditor, setDraftEditor] = useState<Editor>();
  const confirmedEditor = useRef<Editor | undefined>(undefined);
  const key = JSON.stringify([scope, control?.value]);
  useLayoutEffect(() => {
    if (control) confirmedEditor.current = { key, scope, control };
    else if (!keepDuringAuthorization || confirmedEditor.current?.scope !== scope) {
      confirmedEditor.current = undefined;
    }
  }, [control, key, keepDuringAuthorization, scope]);
  const retained =
    keepDuringAuthorization && confirmedEditor.current?.scope === scope
      ? confirmedEditor.current
      : undefined;
  const editor = draftEditor ?? (control ? { key, scope, control } : retained);
  const canSave = Boolean(control && editor?.key === key);
  return {
    editor,
    canSave,
    canEditDraft: canSave || (keepDuringAuthorization && editor?.scope === scope),
    onDraftChange: (hasDraft: boolean) =>
      setDraftEditor((current) => (hasDraft ? (current ?? editor) : undefined)),
  };
}
