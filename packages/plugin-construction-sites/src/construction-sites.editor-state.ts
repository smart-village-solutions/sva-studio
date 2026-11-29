import { mainserverGalleryValidationPath, toPersistableGalleryRow } from '@sva/studio-ui-react';
import {
  MainserverApiError,
  readMainserverMutationFailureOutcome,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';
import { constructionSiteInputSchema, type ConstructionSiteInput } from './contract.js';
import {
  constructionSiteRequestHash,
  saveConstructionSite,
  type ConstructionSitePending,
} from './construction-sites.api.js';
import {
  saveConstructionSiteGallery,
  useEditorData,
  useEditorLoads,
} from './construction-sites.editor-data.js';
import type { ConstructionSiteDraft } from './construction-sites.form.js';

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
  id,
}: ReturnType<typeof useEditorData>) {
  return async (
    operation: ConstructionSitePending | undefined,
    recover: boolean,
    revision = guard.captureRevision(),
    submittedSite: ConstructionSiteInput = draft
  ) => {
    let galleryRequestStarted = false;
    setBusy(true);
    setFailure(undefined);
    try {
      const baseFingerprint = record ? { baseFingerprint: record.contentFingerprint } : {};
      const result = operation
        ? await saveConstructionSite(
            operation.id,
            recover
              ? { recover: true, inputHash: operation.inputHash }
              : { site: submittedSite, ...baseFingerprint },
            principal,
            operation.operationId
          )
        : await saveConstructionSiteGallery({
            draft,
            id,
            record,
            key,
            principal,
            setPending,
            submittedSite,
            onWriteStarted: () => {
              galleryRequestStarted = true;
            },
          });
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
      const code = error instanceof MainserverApiError ? error.code : '';
      if ((!recover || code === 'gallery_write_rejected') && readMainserverMutationFailureOutcome(error) === 'not_applied') {
        sessionStorage.removeItem(key);
        setPending(undefined);
        const specific = [
          'construction_site_content_conflict',
          'construction_site_geometry_payload_too_large',
          'forbidden',
          'stale_mainserver_context',
        ].includes(code);
        setFailure(recover ? 'errors.construction_site_content_conflict' : specific ? `errors.${code}` : 'messages.saveError');
      } else
        setFailure(
          !operation && !galleryRequestStarted ? 'messages.mediaUploadError' : 'messages.unknown'
        );
    } finally {
      setBusy(false);
    }
  };
}
export function useConstructionSiteEditor(
  id: string | undefined,
  scope: string,
  initialPrincipal: MainserverActingPrincipalType = 'user'
) {
  const data = useEditorData(id, scope, initialPrincipal);
  useEditorLoads(data);
  const { guard, saving, draft, record, key, setPending } = data;
  const commit = useEditorCommit(data);
  const change = <K extends keyof ConstructionSiteDraft>(
    field: K,
    value: ConstructionSiteDraft[K]
  ) => {
    guard.markChanged();
    data.setDraft((current) => ({ ...current, [field]: value }));
    data.setMessage(undefined);
  };
  const save = async () => {
    if (saving.current || data.busy || data.pending || (id && !record)) return;
    if (data.geometryDrawing) {
      data.setErrors(['geometry']);
      return;
    }
    const localMedia = draft.mediaContents.some((row) => row.localDraft);
    const parsed = constructionSiteInputSchema.safeParse({
      ...draft,
      mediaContents: draft.mediaContents.flatMap((row) =>
        row.localDraft ? [] : [toPersistableGalleryRow(row)]
      ),
    });
    if (draft.mediaContents.length > 100) {
      data.setErrors(['mediaContents']);
      return;
    }
    if (!parsed.success) {
      data.setErrors(
        parsed.error.issues.map(({ path }) =>
          mainserverGalleryValidationPath(path, draft.mediaContents)
        )
      );
      return;
    }
    data.setErrors([]);
    saving.current = true;
    data.setBusy(true);
    const revision = guard.captureRevision();
    try {
      if (localMedia) {
        await commit(undefined, false, revision, parsed.data);
        return;
      }
      const body = {
        site: parsed.data,
        ...(record ? { baseFingerprint: record.contentFingerprint } : {}),
      };
      const operation = {
        operationId: crypto.randomUUID(),
        inputHash: await constructionSiteRequestHash(body),
        ...(record ? { id: record.id } : {}),
      };
      sessionStorage.setItem(key, JSON.stringify(operation));
      setPending(operation);
      await commit(operation, false, revision, parsed.data);
    } catch {
      data.setFailure('messages.saveError');
    } finally {
      saving.current = false;
      data.setBusy(false);
    }
  };
  return {
    ...data,
    change,
    save,
    recover: () => (data.pending ? commit(data.pending, true) : Promise.resolve()),
  };
}
