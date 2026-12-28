import { fromDatetimeLocalValue } from '@sva/plugin-sdk';
import * as React from 'react';
import { FormProvider, type UseFormReturn } from 'react-hook-form';
import { Link } from '@tanstack/react-router';
import {
  type HostMediaAssetListItem,
  formatDateTimeInEditorTimeZone,
  resolveStandardContentAccessCapabilities,
} from '@sva/plugin-sdk';
import {
  Button,
  StudioDetailPageTemplate,
  StudioDestructiveActionDialog,
  StudioSaveButton,
  StudioDetailTabs,
  type StudioDetailTabDefinition,
  createStudioMediaPickerLabels,
  resolveStudioMediaPickerFeedback,
  useStudioMediaReferenceSync,
  useStudioSaveFeedback,
} from '@sva/studio-ui-react';
import { NewsDetailMediaPicker } from './news.detail-page-media-picker.js';
import { NewsDetailSaveStatus } from './news.detail-page-save-status.js';
import { useNewsDetailMedia } from './news.detail-page-media.js';
import type {
  NewsMediaPickerAsset,
  PluginTranslator,
  StatusMessage,
} from './news.detail-page.helpers.js';
import type { NewsDetailFormValues, NewsDetailTabId } from './news.types.js';

type NewsDetailPageViewProps = Readonly<{
  mode: 'create' | 'edit';
  pt: PluginTranslator;
  canSave: boolean;
  principalReady: boolean;
  reloadCurrentContext: () => Promise<void>;
  formId: string;
  mediaReferenceSync: ReturnType<typeof useStudioMediaReferenceSync>;
  saveFeedback: ReturnType<typeof useStudioSaveFeedback>;
  mediaSavePhaseKey: string | null;
  accessCapabilities: ReturnType<typeof resolveStandardContentAccessCapabilities>;
  setDeleteErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setDeleteDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
  deletePending: boolean;
  deleteLabel: string;
  methods: UseFormReturn<NewsDetailFormValues>;
  libraryStatus?: ReturnType<typeof useNewsDetailMedia>['libraryStatus'];
  mediaAssets: readonly HostMediaAssetListItem[];
  canUploadMedia: boolean;
  mediaPickerFeedback: ReturnType<typeof resolveStudioMediaPickerFeedback>;
  isAssetSelectable: (asset: NewsMediaPickerAsset) => boolean;
  mediaPicker: ReturnType<typeof useNewsDetailMedia>['mediaPicker'];
  mediaPickerLabels: ReturnType<typeof createStudioMediaPickerLabels>;
  addManualMedia: (persistentUrl?: string) => string;
  canUpdateMedia: boolean;
  saveCurrentItem: () => Promise<void>;
  checkSaveOutcome: () => Promise<void>;
  checkingSave: boolean;
  deleteNavigationFailed: boolean;
  statusMessage: StatusMessage | null;
  retryCreatedContentId: string | null;
  navigateToCreatedDetail: (id: string) => Promise<void>;
  completeCreateSave: () => boolean;
  setStatusMessage: React.Dispatch<React.SetStateAction<StatusMessage | null>>;
  tabs: readonly StudioDetailTabDefinition<NewsDetailTabId>[];
  activeTab: NewsDetailTabId;
  handleTabChange: (tab: NewsDetailTabId) => void;
  deleteDialogOpen: boolean;
  deleteErrorMessage: string | null;
  onDelete: () => Promise<void>;
}>;

const newsCreateEffect = (values: NewsDetailFormValues, pt: PluginTranslator): string => {
  const publication = pt(`create.effect.${values.publicationMode}`, {
    date:
      formatDateTimeInEditorTimeZone(values.scheduledPublicationAt) ??
      values.scheduledPublicationAt,
  });
  if (values.publicationMode === 'draft' || !values.pushNotificationEnabled)
    return `${publication} ${pt('create.noPush')}`;
  const target = values.wasteLocationKeys.length
    ? values.wasteLocationKeys.map((key) => `${key.street}, ${key.zip} ${key.city}`).join('; ')
    : pt('targeting.mode.global');
  const date =
    values.pushTiming === 'custom'
      ? fromDatetimeLocalValue(values.pushLocalTime ?? '')
      : values.pushTiming === 'publication' &&
          Number.isFinite(Date.parse(values.scheduledPublicationAt))
        ? new Date(Date.parse(values.scheduledPublicationAt) + 60000).toISOString()
        : undefined;
  if (date)
    return (
      publication +
      ' ' +
      pt('create.plannedPush', { target, date: formatDateTimeInEditorTimeZone(date) ?? date })
    );
  return `${publication} ${pt('create.push', { target })}`;
};

const createNewsDetailPageActions = ({
  canSave,
  principalReady,
  formId,
  mediaReferenceSync,
  saveFeedback,
  mediaSavePhaseKey,
  pt,
  mode,
  accessCapabilities,
  setDeleteErrorMessage,
  setDeleteDialogOpen,
  deletePending,
  deleteLabel,
  methods,
}: Pick<
  NewsDetailPageViewProps,
  | 'canSave'
  | 'principalReady'
  | 'formId'
  | 'mediaReferenceSync'
  | 'saveFeedback'
  | 'mediaSavePhaseKey'
  | 'pt'
  | 'mode'
  | 'accessCapabilities'
  | 'setDeleteErrorMessage'
  | 'setDeleteDialogOpen'
  | 'deletePending'
  | 'deleteLabel'
  | 'methods'
>) => ({
  primaryAction: canSave ? (
    <div className="flex flex-col items-end gap-1">
      <StudioSaveButton
        type="submit"
        form={formId}
        disabled={mediaReferenceSync.hasPendingRetry || (mode === 'create' && !principalReady)}
        status={saveFeedback.status}
        labels={{
          idle:
            mode === 'create'
              ? pt(`create.actions.${methods.watch('publicationMode')}`)
              : pt('actions.save'),
          saving: mediaSavePhaseKey ? pt(mediaSavePhaseKey) : pt('actions.saving'),
          saved: pt('actions.saved'),
        }}
      />
      {mode === 'create' ? (
        <p className="text-sm text-muted-foreground">{newsCreateEffect(methods.watch(), pt)}</p>
      ) : null}
    </div>
  ) : undefined,
  actions: (
    <div className="flex flex-wrap gap-3">
      <Button asChild variant="secondary">
        <Link to="/admin/content" search={{ type: 'news.article' }}>
          {pt('actions.back')}
        </Link>
      </Button>
      {mode === 'edit' && accessCapabilities.canDelete ? (
        <Button
          variant="destructive"
          type="button"
          onClick={() => {
            setDeleteErrorMessage(null);
            setDeleteDialogOpen(true);
          }}
          disabled={deletePending}
        >
          {deleteLabel}
        </Button>
      ) : null}
    </div>
  ),
});

export const NewsDetailPageView = (props: NewsDetailPageViewProps) => {
  const {
    mode,
    pt,
    formId,
    methods,
    saveCurrentItem,
    tabs,
    deleteDialogOpen,
    deleteLabel,
    deletePending,
    deleteErrorMessage,
    onDelete,
    setDeleteErrorMessage,
    setDeleteDialogOpen,
  } = props;
  return (
    <StudioDetailPageTemplate
      stickyActions={mode === 'create'}
      title={mode === 'create' ? pt('editor.createTitle') : pt('editor.editTitle')}
      description={mode === 'edit' ? pt('editor.editDescription') : undefined}
      {...createNewsDetailPageActions(props)}
    >
      <FormProvider {...methods}>
        <NewsDetailMediaPicker {...props} />
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            void saveCurrentItem();
          }}
        >
          <NewsDetailSaveStatus {...props} />
          {mode === 'create' ? (
            tabs[0]?.panel
          ) : (
            <StudioDetailTabs<NewsDetailTabId>
              tabs={tabs}
              value={props.activeTab}
              onValueChange={props.handleTabChange}
              ariaLabel={pt('tabs.ariaLabel')}
              mobileSelectLabel={pt('tabs.mobileLabel')}
              keepMounted
              preloadOnIntent
            />
          )}
        </form>
      </FormProvider>
      <StudioDestructiveActionDialog
        open={deleteDialogOpen}
        title={pt('actions.deleteConfirmTitle')}
        description={pt('actions.deleteConfirm', {
          title: methods.getValues('title') || pt('editor.editTitle'),
        })}
        confirmLabel={deleteLabel}
        pendingLabel={pt('actions.deleting')}
        cancelLabel={pt('actions.back')}
        pending={deletePending}
        errorMessage={deleteErrorMessage}
        onConfirm={() => void onDelete()}
        onCancel={() => {
          setDeleteErrorMessage(null);
          setDeleteDialogOpen(false);
        }}
      />
    </StudioDetailPageTemplate>
  );
};
