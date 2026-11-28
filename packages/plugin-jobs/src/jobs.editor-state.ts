import {
  MainserverApiError,
  readMainserverMutationFailureOutcome,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';
import { jobInputSchema, type JobInput } from './contract.js';
import {
  jobDeleteRejection,
  jobRequestHash,
  saveJob,
  removeJob,
  type JobPending,
} from './jobs.api.js';
import { useEditorData, useEditorLoads, type JobEditorData } from './jobs.editor-data.js';
import { jobTranslationsDe } from './plugin.translations.de.js';

function getRejectionMessage(error: unknown, kind: JobPending['kind'], recover: boolean) {
  if (recover) return undefined;
  const rejected =
    kind === 'delete'
      ? Boolean(jobDeleteRejection(error))
      : readMainserverMutationFailureOutcome(error) === 'not_applied';
  if (!rejected) return undefined;
  const code = error instanceof MainserverApiError ? error.code : undefined;
  return code && Object.prototype.hasOwnProperty.call(jobTranslationsDe.errors, code)
    ? `errors.${code}`
    : 'messages.saveError';
}
function useEditorCommit({
  key,
  setBusy,
  setFailure,
  guard,
  draft,
  record,
  principal,
  setRecord,
  setMessage,
  setPending,
  setDraft,
  setBaseline,
  setDeleted,
}: JobEditorData) {
  return async (operation: JobPending, recover: boolean, revision = guard.captureRevision()) => {
    setBusy(true);
    setFailure(undefined);
    try {
      if (operation.kind === 'delete') {
        const body = recover
          ? { recover: true as const, inputHash: operation.inputHash }
          : record
            ? { baseFingerprint: record.contentFingerprint }
            : undefined;
        if (!operation.id || !body) throw new Error('job_outcome_unknown');
        const result = await removeJob(operation.id, body, principal, operation.operationId);
        setDeleted(true);
        if (result.reconciliationRequired) {
          setMessage('messages.deletePartial');
          return;
        }
        sessionStorage.removeItem(key);
        setPending(undefined);
        setBaseline(JSON.stringify(draft));
        guard.acknowledgeSaved(revision);
        setMessage('messages.deleted');
        return;
      }
      const result = await saveJob(
        operation.id,
        recover
          ? { recover: true, inputHash: operation.inputHash }
          : { job: draft, ...(record ? { baseFingerprint: record.contentFingerprint } : {}) },
        principal,
        operation.operationId
      );
      setRecord(result);
      if (result.reconciliationRequired) {
        setMessage('messages.partial');
        return;
      }
      sessionStorage.removeItem(key);
      setPending(undefined);
      if (guard.acknowledgeSaved(revision)) {
        setDraft(result.input);
        setBaseline(JSON.stringify(result.input));
      }
      setMessage('messages.saved');
    } catch (error) {
      const rejection = getRejectionMessage(error, operation.kind, recover);
      if (rejection) {
        sessionStorage.removeItem(key);
        setPending(undefined);
        setFailure(rejection);
      } else
        setFailure(operation.kind === 'delete' ? 'messages.deleteUnknown' : 'messages.unknown');
    } finally {
      setBusy(false);
    }
  };
}
function useEditorRemove(data: JobEditorData, commit: ReturnType<typeof useEditorCommit>) {
  const { record, saving, setPending, setFailure, key } = data;
  return async () => {
    if (
      !record ||
      data.deleted ||
      data.pending ||
      data.busy ||
      saving.current ||
      !data.access.canDelete
    )
      return;
    saving.current = true;
    data.setBusy(true);
    try {
      const body = { baseFingerprint: record.contentFingerprint };
      const operation: JobPending = {
        operationId: crypto.randomUUID(),
        inputHash: await jobRequestHash(body),
        id: record.id,
        kind: 'delete',
      };
      sessionStorage.setItem(key, JSON.stringify(operation));
      setPending(operation);
      await commit(operation, false);
    } catch {
      setFailure('messages.saveError');
    } finally {
      saving.current = false;
      data.setBusy(false);
    }
  };
}
export function useJobEditor(
  id: string | undefined,
  scope: string,
  initialPrincipal: MainserverActingPrincipalType = 'user'
) {
  const data = useEditorData(id, scope, initialPrincipal);
  useEditorLoads(data);
  const {
    guard,
    setDraft,
    setMessage,
    saving,
    draft,
    record,
    key,
    setPending,
    setErrors,
    setFailure,
  } = data;
  const commit = useEditorCommit(data);
  const removeDraft = useEditorRemove(data, commit);
  const change = <K extends keyof JobInput>(field: K, value: JobInput[K]) => {
    guard.markChanged();
    setDraft((current) => ({ ...current, [field]: value }));
    setMessage(undefined);
  };
  const save = async () => {
    if (saving.current || data.deleted || data.busy || data.pending || (id && !record)) return;
    const parsed = jobInputSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((issue) => issue.path.join('.')));
      return;
    }
    setErrors([]);
    saving.current = true;
    data.setBusy(true);
    const revision = guard.captureRevision();
    try {
      const body = {
        job: draft,
        ...(record ? { baseFingerprint: record.contentFingerprint } : {}),
      };
      const operation = {
        operationId: crypto.randomUUID(),
        inputHash: await jobRequestHash(body),
        ...(record ? { id: record.id } : {}),
      };
      sessionStorage.setItem(key, JSON.stringify(operation));
      setPending(operation);
      await commit(operation, false, revision);
    } catch {
      setFailure('messages.saveError');
    } finally {
      saving.current = false;
      data.setBusy(false);
    }
  };
  return {
    ...data,
    change,
    save,
    remove: removeDraft,
    recover: () => (data.pending ? commit(data.pending, true) : Promise.resolve()),
  };
}
