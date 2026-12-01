import { useNavigate, useParams } from '@tanstack/react-router';
import { fetchIamContentHistory, usePluginTranslation } from '@sva/plugin-sdk';
import {
  StudioContentHistory,
  StudioDetailPageTemplate,
  StudioDetailTabs,
  StudioEmptyState,
  StudioErrorState,
  StudioLoadingState,
  StudioSaveButton,
  useStudioTableQuery,
} from '@sva/studio-ui-react';
import { useState } from 'react';
import { StaticPagesManagement } from './management.js';
import {
  Back,
  PublishResult,
  ReconciliationNotice,
  base,
  publishLabels,
} from './editor-controls.js';
import { DetailContent } from './detail-content.js';
import { useDetailActions } from './detail-actions.js';
import { byId, byNewestVersion, versionLabel, type Detail } from './static-pages-api.js';

type Tab = 'content' | 'management' | 'history';

function DetailHistory({ id, label }: { id: string | null; label: string }) {
  const pt = usePluginTranslation('content');
  if (!id) return <StudioEmptyState>{label}</StudioEmptyState>;
  return (
    <StudioContentHistory
      contentType="static-pages.page"
      contentId={id}
      translate={pt}
      loadHistory={(contentId, signal) =>
        fetchIamContentHistory(contentId, { contentType: 'static-pages.page', signal })
      }
    />
  );
}

function usePageDeletion(
  page: Detail,
  variants: Detail['variants'],
  onReload: () => void,
  { go, invalidate }: ReturnType<typeof useDetailActions>
) {
  const navigate = useNavigate();
  const [deletePendingMetadata, setDeletePendingMetadata] = useState(false);
  const onDeleted = (id: string, reconciliationRequired?: boolean) => {
    void invalidate(['static-pages'], false);
    if (id !== page.id) {
      setDeletePendingMetadata(Boolean(reconciliationRequired));
      return onReload();
    }
    const next = variants.find((variant) => variant.id !== id);
    if (next) go(next.id, reconciliationRequired);
    else
      void navigate({
        to: base,
        ignoreBlocker: true,
        state: (previous) => ({ ...previous, staticPageReconciliation: reconciliationRequired }),
      });
  };
  return { onDeleted, deletePendingMetadata };
}

function LoadedEditor({ page, onReload }: { page: Detail; onReload: () => void }) {
  const pt = usePluginTranslation('static-pages');
  const [tab, setTab] = useState<Tab>('content');
  const actions = useDetailActions(page, onReload);
  const { allowed, dirty, pending, saveStatus, status, checkCurrent, publish } = actions;
  const variants = [...page.variants].sort(byNewestVersion);
  const { onDeleted, deletePendingMetadata } = usePageDeletion(page, variants, onReload, actions);
  return (
    <StudioDetailPageTemplate
      title={page.name}
      description={versionLabel(page.version, pt)}
      actions={<Back pt={pt} />}
      primaryAction={
        page.canUpdate && tab === 'content' ? (
          <StudioSaveButton
            type="button"
            disabled={!allowed || !dirty}
            status={saveStatus}
            labels={publishLabels(pt, 'update')}
            onClick={() => void publish()}
          />
        ) : undefined
      }
    >
      <ReconciliationNotice pt={pt} />
      {deletePendingMetadata ? (
        <PublishResult status="reconciliation" pending={false} pt={pt} />
      ) : null}
      <PublishResult
        status={status}
        pending={pending}
        pt={pt}
        onCheck={
          status === 'conflict' || status === 'unconfirmed' ? () => void checkCurrent() : undefined
        }
      />
      <StudioDetailTabs<Tab>
        ariaLabel={pt('tab.label')}
        mobileSelectLabel={pt('tab.label')}
        value={tab}
        onValueChange={setTab}
        tabs={[
          {
            id: 'content',
            icon: 'content',
            label: pt('tab.content'),
            title: pt('tab.content'),
            panel: <DetailContent page={page} variants={variants} actions={actions} pt={pt} />,
          },
          {
            id: 'management',
            icon: 'settings',
            label: pt('tab.management'),
            title: pt('tab.management'),
            panel: (
              <StaticPagesManagement
                page={page}
                variants={variants}
                onReload={onReload}
                pt={pt}
                onDeleted={onDeleted}
              />
            ),
          },
          {
            id: 'history',
            icon: 'history',
            label: pt('tab.history'),
            title: pt('tab.history'),
            panel: <DetailHistory id={page.historyId} label={pt('emptyHistory')} />,
          },
        ]}
      />
    </StudioDetailPageTemplate>
  );
}

export function StaticPagesDetail() {
  const pt = usePluginTranslation('static-pages');
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useStudioTableQuery(['static-pages', id], (signal) => byId(id, signal));
  if (query.state === 'loading') return <StudioLoadingState>{pt('loading')}</StudioLoadingState>;
  if (!query.data || query.error)
    return <StudioErrorState onRetry={() => void query.refetch()}>{pt('error')}</StudioErrorState>;
  return (
    <LoadedEditor
      page={query.data}
      key={query.data.scopeKey + ':' + query.data.id}
      onReload={() => void query.refetch()}
    />
  );
}
