import React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  MainserverApiError,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import { useStudioSaveFeedback, useStudioEditorLeaveGuard } from '@sva/studio-ui-react';
import { draft, saveStation, type Station } from './station.js';
import { bind, changeStation, useAssignment, type Change } from './network.js';
export const fields = [
  'name',
  'network',
  'latitude',
  'longitude',
  'description',
  'usage',
  'vegetation',
  'guidance',
  'photo',
  'photoAlt',
  'sensor',
  'installation',
  'maintenance',
  'operation',
] as const;
export type EditorProps = {
  initial?: Station;
  initialTab?: string;
  notice?: string;
  reload?: (tab?: string, notice?: string) => void;
};

function useForm(initial: Station | undefined, initialTab: string) {
  const navigate = useNavigate();
  const [record, setRecord] = React.useState(initial);
  const [form, setForm] = React.useState(() => draft(initial));
  const [tab, setTab] = React.useState(initialTab);
  const [pending, setPending] = React.useState<{ id: string; label: string }>();
  const [retryMedia, setRetryMedia] = React.useState<() => Promise<void>>();
  const [partial, setPartial] = React.useState(false);
  const [failed, setFailed] = React.useState('');
  const mutationKey = React.useRef(crypto.randomUUID());
  const saving = React.useRef(false);
  const feedback = useStudioSaveFeedback();
  const savedFields = draft(record);
  const dirty = Boolean(retryMedia) || fields.some((f) => form[f] !== savedFields[f]);
  const reset = () => {
    setPending(undefined);
    setForm(draft(record));
    guard.acknowledgeSaved(guard.captureRevision());
    setFailed('');
    feedback.reset();
  };
  const guard = useStudioEditorLeaveGuard({
    enabled: true,
    hasUnsavedChanges: dirty,
    onDiscard: reset,
  });
  return {
    navigate,
    record,
    setRecord,
    form,
    setForm,
    tab,
    setTab,
    pending,
    setPending,
    retryMedia,
    setRetryMedia,
    partial,
    setPartial,
    failed,
    setFailed,
    mutationKey,
    saving,
    feedback,
    dirty,
    reset,
    guard,
  };
}
type Form = ReturnType<typeof useForm>;
function useAccess(record?: Station) {
  const session = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const writable =
    session.isResolved &&
    !session.hasError &&
    session.assignedModules.includes('measurement-stations') &&
    session.permissionActions.includes(
      record ? 'measurement-stations.update' : 'measurement-stations.create'
    ) &&
    (!record || record.access.canUpdate);
  const assignable = writable && session.permissionActions.includes('measurement-stations.assign');
  const state = useAssignment(record);
  const current = state.data?.snapshot;
  const [refreshing, setRefreshing] = React.useState(false);
  const [refreshError, setRefreshError] = React.useState(false);
  const canPublish =
    assignable &&
    state.data?.writable &&
    session.permissionActions.includes('measurement-stations.publish');
  const open = state.data?.pending;
  return {
    permissionActions: session.permissionActions,
    writable,
    assignable,
    state,
    current,
    refreshing,
    setRefreshing,
    refreshError,
    setRefreshError,
    canPublish,
    open,
  };
}
type Access = ReturnType<typeof useAccess>;
function deviceActions(
  { record, dirty, saving, tab }: Form,
  { current, canPublish, refreshing, setRefreshing, setRefreshError }: Access,
  reload: EditorProps['reload']
) {
  async function apply(change: Change | null) {
    if (!record || dirty || !canPublish || refreshing || saving.current) return;
    setRefreshing(true);
    try {
      const receipt = await changeStation(record, change);
      reload?.(tab, receipt.visible ? 'confirmedOn' : 'confirmedOff');
    } catch {
      reload?.(tab, 'checkFailed');
    } finally {
      setRefreshing(false);
    }
  }
  async function refresh() {
    if (!record || !current || dirty) return;
    setRefreshing(true);
    setRefreshError(false);
    try {
      await bind(record, current.id);
      reload?.();
    } catch {
      setRefreshError(true);
    } finally {
      setRefreshing(false);
    }
  }
  return { apply, refresh };
}
function openSaved(form: Form, saved: Station) {
  return form.navigate({
    to: '/admin/measurement-stations/$id',
    params: { id: saved.id },
    replace: true,
  });
}
function saveAction(formState: Form, { open, writable, refreshing, setRefreshing }: Access) {
  const {
    dirty,
    saving,
    guard,
    feedback,
    setFailed,
    form,
    record,
    setRecord,
    setForm,
    pending,
    setPartial,
    setTab,
    setPending,
  } = formState;
  async function save() {
    if (open || !writable || !dirty || refreshing || saving.current) return;
    saving.current = true;
    const revision = guard.captureRevision();
    const op = feedback.beginSaving();
    setFailed('');
    try {
      const result = await saveStation(form, formState.mutationKey.current, record);
      const { saved } = result;
      if (result.status === 'reference_failed')
        formState.setRetryMedia(() => result.retryReferenceSync);
      else {
        formState.setRetryMedia(undefined);
        guard.acknowledgeSaved(revision);
      }
      setRecord(saved);
      setForm(draft(saved));
      feedback.markSaved(op);
      if (!record && pending) {
        setRefreshing(true);
        try {
          await bind(saved, pending.id);
        } catch {
          setPartial(true);
          setTab('sensors');
          return;
        } finally {
          setPending(undefined);
          setRefreshing(false);
        }
      }
      if (!record && result.status === 'complete') await openSaved(formState, saved);
    } catch (error) {
      setFailed(
        error instanceof MainserverApiError && error.code === 'conflict' ? 'changed' : 'error'
      );
      feedback.markFailed(op);
    } finally {
      saving.current = false;
    }
  }
  return save;
}
export function useStationEditor({ initial, initialTab = 'general', reload, notice }: EditorProps) {
  const pt = usePluginTranslation('measurement-stations');
  const form = useForm(initial, initialTab);
  const access = useAccess(form.record);
  const writable = access.writable && !form.retryMedia;
  return {
    ...form,
    ...access,
    writable,
    canPublish: access.canPublish && !form.retryMedia,
    ...deviceActions(form, access, reload),
    save: saveAction(form, { ...access, writable }),
    retry: async () => {
      if (!form.retryMedia || form.saving.current || access.refreshing || !access.writable) return;
      form.saving.current = true;
      access.setRefreshing(true);
      try {
        const revision = form.guard.captureRevision();
        await form.retryMedia();
        form.guard.acknowledgeSaved(revision);
        form.setFailed('');
        form.setRetryMedia(undefined);
        if (!initial && form.record) await openSaved(form, form.record);
      } catch {
        form.setFailed('referenceError');
      } finally {
        form.saving.current = false;
        access.setRefreshing(false);
      }
    },
    busy: form.feedback.status === 'saving' || access.refreshing,
    pt,
    notice,
    reload,
  };
}
export type EditorState = ReturnType<typeof useStationEditor>;
