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
import { Back, PublishResult, base, publishLabels } from './editor-controls.js';
import { DetailContent } from './detail-content.js';
import { useDetailActions } from './detail-actions.js';
import { byId, byNewestVersion, versionLabel, type Detail } from './static-pages-api.js';

type Tab = 'content' | 'management' | 'history';

function DetailHistory({ id, label }: { id: string | null; label: string }) {
  const t = usePluginTranslation('content');
  if (!id) return <StudioEmptyState>{label}</StudioEmptyState>;
  return (
    <StudioContentHistory
      contentType="static-pages.page"
      contentId={id}
      translate={t}
      loadHistory={(contentId, signal) =>
        fetchIamContentHistory(contentId, { contentType: 'static-pages.page', signal })
      }
    />
  );
}

function LoadedEditor({ page, onReload }: { page: Detail; onReload: () => void }) {
  const t = usePluginTranslation('static-pages');
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('content');
  const actions = useDetailActions(page, onReload);
  const { allowed, dirty, pending, saveStatus, status, checkCurrent, publish, go, invalidate } =
    actions;
  const variants = [...page.variants].sort(byNewestVersion);
  const onDeleted = (id: string) => {
    void invalidate(['static-pages'], false);
    if (id !== page.id) return onReload();
    const next = variants.find((variant) => variant.id !== id);
    if (next) go(next.id);
    else void navigate({ to: base, ignoreBlocker: true });
  };
  return (
    <StudioDetailPageTemplate
      title={page.name}
      description={versionLabel(page.version, t)}
      actions={<Back t={t} />}
      primaryAction={
        page.canUpdate && tab === 'content' ? (
          <StudioSaveButton
            type="button"
            disabled={!allowed || !dirty}
            status={saveStatus}
            labels={publishLabels(t, 'update')}
            onClick={() => void publish()}
          />
        ) : undefined
      }
    >
      <PublishResult
        status={status}
        pending={pending}
        t={t}
        onCheck={
          status === 'conflict' || status === 'unconfirmed' ? () => void checkCurrent() : undefined
        }
      />
      <StudioDetailTabs<Tab>
        ariaLabel={t('tab.label')}
        mobileSelectLabel={t('tab.label')}
        value={tab}
        onValueChange={setTab}
        tabs={[
          {
            id: 'content',
            icon: 'content',
            label: t('tab.content'),
            title: t('tab.content'),
            panel: <DetailContent page={page} variants={variants} actions={actions} t={t} />,
          },
          {
            id: 'management',
            icon: 'settings',
            label: t('tab.management'),
            title: t('tab.management'),
            panel: (
              <StaticPagesManagement
                page={page}
                variants={variants}
                onReload={onReload}
                t={t}
                onDeleted={onDeleted}
              />
            ),
          },
          {
            id: 'history',
            icon: 'history',
            label: t('tab.history'),
            title: t('tab.history'),
            panel: <DetailHistory id={page.historyId} label={t('emptyHistory')} />,
          },
        ]}
      />
    </StudioDetailPageTemplate>
  );
}

export function StaticPagesDetail() {
  const t = usePluginTranslation('static-pages');
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useStudioTableQuery(['static-pages', id], (signal) => byId(id, signal));
  if (query.state === 'loading') return <StudioLoadingState>{t('loading')}</StudioLoadingState>;
  if (!query.data || query.error)
    return <StudioErrorState onRetry={() => void query.refetch()}>{t('error')}</StudioErrorState>;
  return (
    <LoadedEditor
      page={query.data}
      key={query.data.scopeKey + ':' + query.data.id}
      onReload={() => void query.refetch()}
    />
  );
}
