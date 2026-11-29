import { mainserverGalleryValidationPath, toPersistableGalleryRow } from '@sva/studio-ui-react';
import type { JobDraft } from './jobs.form.js';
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
import {
  useEditorData,
  useEditorLoads,
  saveJobGallery,
  type JobEditorData,
} from './jobs.editor-data.js';
import { jobTranslationsDe } from './plugin.translations.de.js';

function getRejectionMessage(error: unknown, kind: JobPending['kind'], recover: boolean) {
  const code = error instanceof MainserverApiError ? error.code : undefined;
  const notApplied = readMainserverMutationFailureOutcome(error) === 'not_applied';
  if (recover)
    return notApplied && code === 'gallery_write_rejected' ? 'errors.job_content_conflict' : undefined;
  if (!notApplied && !(kind === 'delete' && jobDeleteRejection(error))) return undefined;
  return code && Object.prototype.hasOwnProperty.call(jobTranslationsDe.errors, code)
    ? `errors.${code}`
    : 'messages.saveError';
}
async function commitJobDeletion(
  data: JobEditorData,
  operation: JobPending,
  recover: boolean,
  revision: ReturnType<JobEditorData['guard']['captureRevision']>
) {
  const { record, principal, draft, key, guard } = data;
  const body = recover
    ? { recover: true as const, inputHash: operation.inputHash }
    : record
      ? { baseFingerprint: record.contentFingerprint }
      : undefined;
  if (!operation.id || !body) throw new Error('job_outcome_unknown');
  const result = await removeJob(operation.id, body, principal, operation.operationId);
  data.setDeleted(true);
  if (result.reconciliationRequired) {
    data.setMessage('messages.deletePartial');
    return;
  }
  sessionStorage.removeItem(key);
  data.setPending(undefined);
  data.setBaseline(JSON.stringify(draft));
  guard.acknowledgeSaved(revision);
  data.setMessage('messages.deleted');
}

function useEditorCommit(data: JobEditorData) {
  const { draft, key, guard, principal, record, setBusy, setFailure } = data;
  return async (
    operation: JobPending | undefined,
    recover: boolean,
    revision = guard.captureRevision(),
    submittedJob: JobInput = draft
  ) => {
    let galleryRequestStarted = false;
    setBusy(true);
    setFailure(undefined);
    try {
      if (operation?.kind === 'delete') {
        await commitJobDeletion(data, operation, recover, revision);
        return;
      }
      const baseFingerprint = record ? { baseFingerprint: record.contentFingerprint } : {};
      const result = operation
        ? await saveJob(
            operation.id,
            recover
              ? { recover: true, inputHash: operation.inputHash }
              : { job: submittedJob, ...baseFingerprint },
            principal,
            operation.operationId
          )
        : await saveJobGallery({
            ...data,
            onWriteStarted: () => {
              galleryRequestStarted = true;
            },
          });
      data.setRecord(result);
      if (result.reconciliationRequired) {
        data.setMessage('messages.partial');
        return;
      }
      sessionStorage.removeItem(key);
      data.setPending(undefined);
      if (guard.acknowledgeSaved(revision)) {
        data.setDraft(result.input);
        data.setBaseline(JSON.stringify(result.input));
      }
      data.setMessage('messages.saved');
    } catch (error) {
      const rejection =
        getRejectionMessage(error, operation?.kind, recover) ??
        (!operation && !galleryRequestStarted ? 'messages.mediaUploadError' : undefined);
      if (rejection) {
        sessionStorage.removeItem(key);
        data.setPending(undefined);
        setFailure(rejection);
      } else
        setFailure(operation?.kind === 'delete' ? 'messages.deleteUnknown' : 'messages.unknown');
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
function validateJobDraft(draft: JobDraft) {
  if (draft.mediaContents.length > 100)
    return { success: false as const, errors: ['mediaContents'] };
  const parsed = jobInputSchema.safeParse({
    ...draft,
    mediaContents: draft.mediaContents.flatMap((row) =>
      row.localDraft ? [] : [toPersistableGalleryRow(row)]
    ),
  });
  return parsed.success
    ? parsed
    : {
        success: false as const,
        errors: parsed.error.issues.map(({ path }) =>
          mainserverGalleryValidationPath(path, draft.mediaContents)
        ),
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
  const change = <K extends keyof JobDraft>(field: K, value: JobDraft[K]) => {
    guard.markChanged();
    setDraft((current) => ({ ...current, [field]: value }));
    setMessage(undefined);
  };
  const save = async () => {
    if (saving.current || data.deleted || data.busy || data.pending || (id && !record)) return;
    const localMedia = draft.mediaContents.some((row) => row.localDraft);
    const validation = validateJobDraft(draft);
    if (!validation.success) {
      setErrors(validation.errors);
      return;
    }
    setErrors([]);
    saving.current = true;
    data.setBusy(true);
    const revision = guard.captureRevision();
    try {
      if (localMedia) {
        await commit(undefined, false, revision);
        return;
      }
      const body = {
        job: validation.data,
        ...(record ? { baseFingerprint: record.contentFingerprint } : {}),
      };
      const operation = {
        operationId: crypto.randomUUID(),
        inputHash: await jobRequestHash(body),
        ...(record ? { id: record.id } : {}),
      };
      sessionStorage.setItem(key, JSON.stringify(operation));
      setPending(operation);
      await commit(operation, false, revision, validation.data);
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
