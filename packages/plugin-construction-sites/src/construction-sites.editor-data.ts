import { useEffect, useRef, useState } from 'react';
import { toDatetimeLocalValue, type MainserverActingPrincipalType } from '@sva/plugin-sdk';
import {
  saveMainserverGalleryWithLocalDrafts,
  useMainserverGalleryPreviews,
  useStudioEditorLeaveGuard,
} from '@sva/studio-ui-react';
import {
  createConstructionSiteDefaults,
  type ConstructionSiteInput,
  type ConstructionSiteRecord,
} from './contract.js';
import {
  constructionSiteRequestHash,
  getConstructionSite,
  listConstructionSiteCategories,
  readConstructionSitePending,
  saveConstructionSite,
  type ConstructionSitePending,
} from './construction-sites.api.js';
import { useConstructionSiteAccess } from './construction-sites.access.js';
import type { ConstructionSiteDraft } from './construction-sites.form.js';

export function useEditorData(
  id: string | undefined,
  scope: string,
  initialPrincipal: MainserverActingPrincipalType
) {
  const [principal, setPrincipal] = useState<MainserverActingPrincipalType>(initialPrincipal);
  const key = `construction-sites:${scope}:${principal}:${id ?? 'new'}`;
  const [record, setRecord] = useState<ConstructionSiteRecord>();
  const [draft, setDraft] = useState<ConstructionSiteDraft>(() =>
    createConstructionSiteDefaults(toDatetimeLocalValue(new Date().toISOString()).slice(0, 10))
  );
  useMainserverGalleryPreviews(draft.mediaContents);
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
export function useEditorLoads(data: ReturnType<typeof useEditorData>) {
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
    data.setRecord(undefined);
    data.setResourceAccess({});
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
export async function saveConstructionSiteGallery({
  draft,
  id,
  record,
  key,
  principal,
  setPending,
  submittedSite,
  onWriteStarted,
}: Pick<
  ReturnType<typeof useEditorData>,
  'draft' | 'id' | 'record' | 'key' | 'principal' | 'setPending'
> &
  Readonly<{ submittedSite: ConstructionSiteInput; onWriteStarted: () => void }>) {
  const { saved } = await saveMainserverGalleryWithLocalDrafts({
    media: draft.mediaContents,
    targetType: 'construction-sites.construction-site',
    getTargetId: (site: ConstructionSiteRecord) => site.id,
    save: async (mediaContents, operationId) => {
      const body = {
        site: { ...submittedSite, mediaContents },
        ...(record ? { baseFingerprint: record.contentFingerprint } : {}),
      };
      const pending = { id, operationId, inputHash: await constructionSiteRequestHash(body) };
      sessionStorage.setItem(key, JSON.stringify(pending));
      setPending(pending);
      onWriteStarted();
      return saveConstructionSite(id, body, principal, operationId, operationId);
    },
  });
  return saved;
}
