import { useEffect, useState, useRef } from 'react';
import {
  MainserverApiError,
  readMainserverMutationFailureOutcome,
  toDatetimeLocalValue,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';
import { useStudioEditorLeaveGuard } from '@sva/studio-ui-react';
import {
  createConstructionSiteDefaults,
  constructionSiteInputSchema,
  type ConstructionSiteInput,
  type ConstructionSiteRecord,
} from './contract.js';
import {
  getConstructionSite,
  listConstructionSiteCategories,
  readConstructionSitePending,
  constructionSiteRequestHash,
  saveConstructionSite,
  type ConstructionSitePending,
} from './construction-sites.api.js';
import { useConstructionSiteAccess } from './construction-sites.access.js';

function useEditorData(
  id: string | undefined,
  scope: string,
  initialPrincipal: MainserverActingPrincipalType
) {
  const [principal, setPrincipal] = useState<MainserverActingPrincipalType>(initialPrincipal);
  const key = `construction-sites:${scope}:${principal}:${id ?? 'new'}`;
  const [record, setRecord] = useState<ConstructionSiteRecord>();
  const [draft, setDraft] = useState(() =>
    createConstructionSiteDefaults(toDatetimeLocalValue(new Date().toISOString()).slice(0, 10))
  );
  const [baseline, setBaseline] = useState(JSON.stringify(draft));
  const [resourceAccess, setResourceAccess] = useState<Readonly<Record<string, boolean>>>({});
  const [loading, setLoading] = useState(Boolean(id));
  const [geometryDrawing, setGeometryDrawing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [errors, setErrors] = useState<readonly string[]>([]);
  const [categories, setCategories] = useState<readonly { id: string; name: string }[]>();
  const [categoryError, setCategoryError] = useState(false);
  const [pending, setPending] = useState<ConstructionSitePending | undefined>(() =>
    readConstructionSitePending(key)
  );
  const saving = useRef(false);
  const access = useConstructionSiteAccess(resourceAccess);
  const dirty = baseline !== JSON.stringify(draft);
  const guard = useStudioEditorLeaveGuard({
    enabled: true,
    hasUnsavedChanges: dirty || geometryDrawing || Boolean(pending),
  });
  return {
    id,
    principal,
    setPrincipal,
    key,
    record,
    setRecord,
    draft,
    setDraft,
    setBaseline,
    resourceAccess,
    setResourceAccess,
    loading,
    setLoading,
    busy,
    setBusy,
    geometryDrawing,
    setGeometryDrawing,
    failure,
    setFailure,
    message,
    setMessage,
    errors,
    setErrors,
    categories: categories ?? [],
    setCategories,
    categoryError,
    setCategoryError,
    categoriesLoading: categories === undefined && !categoryError,
    pending,
    setPending,
    saving,
    access,
    dirty,
    guard,
  };
}
function useEditorLoads(data: ReturnType<typeof useEditorData>) {
  const { id, principal, key } = data;
  useEffect(() => {
    let active = true;
    data.setCategories(undefined);
    data.setCategoryError(false);
    void listConstructionSiteCategories(principal).then(
      (items) => active && data.setCategories(items),
      () => active && data.setCategoryError(true)
    );
    return () => {
      active = false;
    };
  }, [principal, key]);
  useEffect(() => {
    data.setPending(readConstructionSitePending(key));
    if (!id) return;
    let active = true;
    data.setLoading(true);
    void getConstructionSite(id, principal)
      .then(
        (result) => {
          if (!active) return;
          data.setRecord(result.data);
          data.setDraft(result.data.input);
          data.setBaseline(JSON.stringify(result.data.input));
          data.setResourceAccess(result.access);
        },
        () => active && data.setFailure('messages.loadError')
      )
      .finally(() => active && data.setLoading(false));
    return () => {
      active = false;
    };
  }, [id, principal, key]);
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
}: ReturnType<typeof useEditorData>) {
  return async (
    operation: ConstructionSitePending,
    recover: boolean,
    revision = guard.captureRevision(),
    submittedSite: ConstructionSiteInput = draft
  ) => {
    setBusy(true);
    setFailure(undefined);
    try {
      const result = await saveConstructionSite(
        operation.id,
        recover
          ? { recover: true, inputHash: operation.inputHash }
          : {
              site: submittedSite,
              ...(record ? { baseFingerprint: record.contentFingerprint } : {}),
            },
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
      if (!recover && readMainserverMutationFailureOutcome(error) === 'not_applied') {
        const code = error instanceof MainserverApiError ? error.code : '';
        sessionStorage.removeItem(key);
        setPending(undefined);
        const specific = [
          'construction_site_content_conflict',
          'construction_site_geometry_payload_too_large',
          'forbidden',
          'stale_mainserver_context',
        ].includes(code);
        setFailure(specific ? `errors.${code}` : 'messages.saveError');
      } else setFailure('messages.unknown');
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
  const change = <K extends keyof ConstructionSiteInput>(
    field: K,
    value: ConstructionSiteInput[K]
  ) => {
    guard.markChanged();
    setDraft((current) => ({ ...current, [field]: value }));
    setMessage(undefined);
  };
  const save = async () => {
    if (saving.current || data.busy || data.pending || (id && !record)) return;
    if (data.geometryDrawing) {
      setErrors(['geometry']);
      return;
    }
    const parsed = constructionSiteInputSchema.safeParse(draft);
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
    recover: () => (data.pending ? commit(data.pending, true) : Promise.resolve()),
  };
}
