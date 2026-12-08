import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  Button,
  StudioDestructiveActionDialog,
  StudioJobSummaryCard,
  StudioPageTitle,
  StudioPersistentActionResult,
} from '@sva/studio-ui-react';

import { t } from '../../i18n';

type MonitoringJobDetailHeaderProps = Readonly<{
  jobId: string;
  wasteOrigin?: 'waste-tools' | 'waste-sync';
  wasteReturn?: Record<string, unknown>;
  statusLabel: string;
  statusTone: 'error' | 'success' | 'warning';
  announcement: string;
  runtimeLabel?: string;
  canCancel: boolean;
  cancelRequested: boolean;
  isCancelling: boolean;
  cancelErrorMessage?: string;
  onCancel: () => Promise<boolean>;
}>;

const MonitoringJobSummary = ({
  jobId,
  wasteOrigin,
  wasteReturn,
  statusLabel,
  statusTone,
  announcement,
  runtimeLabel,
  canCancel,
  onRequestCancel,
}: Pick<
  MonitoringJobDetailHeaderProps,
  | 'jobId'
  | 'wasteOrigin'
  | 'wasteReturn'
  | 'statusLabel'
  | 'statusTone'
  | 'announcement'
  | 'runtimeLabel'
  | 'canCancel'
> &
  Readonly<{ onRequestCancel: () => void }>) => (
  <div className="space-y-4">
    <header className="space-y-2">
      <StudioPageTitle withAccessory>{t('monitoring.jobs.detail.title')}</StudioPageTitle>
      <p className="max-w-3xl text-sm text-muted-foreground">
        {t('monitoring.jobs.detail.subtitle')}
      </p>
    </header>
    <StudioJobSummaryCard
      statusLabel={statusLabel}
      statusTone={statusTone}
      announcement={announcement}
      metadata={[
        { id: 'jobId', label: t('monitoring.jobs.labels.jobId'), value: jobId },
        ...(runtimeLabel
          ? [{ id: 'runtime', label: t('monitoring.jobs.labels.runtime'), value: runtimeLabel }]
          : []),
      ]}
      actions={
        <>
          <Button asChild variant="secondary">
            {wasteOrigin ? (
              <Link
                to="/plugins/waste-management"
                search={wasteOrigin === 'waste-tools' ? { tab: 'tools' } : (wasteReturn ?? {})}
              >
                {t('monitoring.jobs.detail.backToWaste')}
              </Link>
            ) : (
              <Link to="/monitoring/jobs">{t('monitoring.jobs.detail.back')}</Link>
            )}
          </Button>
          {canCancel ? (
            <Button type="button" variant="destructive" onClick={onRequestCancel}>
              {t('monitoring.jobs.actions.cancel')}
            </Button>
          ) : null}
        </>
      }
    />
  </div>
);

export const MonitoringJobDetailHeader = ({
  jobId,
  wasteOrigin,
  wasteReturn,
  statusLabel,
  statusTone,
  announcement,
  runtimeLabel,
  canCancel,
  cancelRequested,
  isCancelling,
  cancelErrorMessage,
  onCancel,
}: MonitoringJobDetailHeaderProps) => {
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);

  React.useEffect(() => {
    if (!canCancel) setCancelDialogOpen(false);
  }, [canCancel]);

  const requestCancellation = async () => {
    if (!canCancel) {
      setCancelDialogOpen(false);
      return;
    }
    if (await onCancel()) setCancelDialogOpen(false);
  };

  return (
    <>
      <MonitoringJobSummary
        jobId={jobId}
        wasteOrigin={wasteOrigin}
        wasteReturn={wasteReturn}
        statusLabel={statusLabel}
        statusTone={statusTone}
        announcement={announcement}
        runtimeLabel={runtimeLabel}
        canCancel={canCancel}
        onRequestCancel={() => setCancelDialogOpen(true)}
      />
      <StudioDestructiveActionDialog
        open={cancelDialogOpen}
        title={t('monitoring.jobs.cancel.title')}
        description={t('monitoring.jobs.cancel.description', { jobId })}
        confirmLabel={t('monitoring.jobs.actions.cancel')}
        pendingLabel={t('monitoring.jobs.actions.cancelling')}
        cancelLabel={t('monitoring.jobs.actions.keepRunning')}
        pending={isCancelling}
        confirmDisabled={!canCancel}
        errorMessage={cancelErrorMessage}
        onCancel={() => setCancelDialogOpen(false)}
        onConfirm={() => void requestCancellation()}
      />
      {cancelRequested ? (
        <StudioPersistentActionResult
          kind="success"
          title={t('monitoring.jobs.cancel.requestedTitle')}
          description={t('monitoring.jobs.cancel.requestedDescription')}
        />
      ) : null}
    </>
  );
};
