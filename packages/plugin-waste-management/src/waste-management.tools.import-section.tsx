import type { StudioJobResponse } from '@sva/plugin-sdk';
import type { WasteHazardousImportOptions, WasteManagementImportSourceFormat } from '@sva/waste-management-contracts';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { wasteManagementOperationsContract } from '@sva/waste-management-contracts';
import { useEffect, useId, useMemo, useState } from 'react';
import type {
  PreviewWasteLocationTourPickupDateImportResult,
  StartWasteManagementImportInput,
} from './waste-management.api.js';
import {
  downloadImportPreviewErrors,
  downloadImportTemplate,
} from './waste-management.page.support.js';
import { WasteHazardousImportPreviewStep } from './waste-management.tools.hazardous-import.js';
import { uploadWasteManagementImportSource } from './waste-management.api.js';
import {
  createImportFileChangeHandler,
  isPreviewRequiredImportProfile,
  resolveSelectedImportProfile,
  WasteToolsPreviewStep,
  WasteToolsProfileStep,
  WasteToolsResultStep,
  WasteToolsUploadStep,
  WasteToolsValidationStep,
  WasteToolsWizardLayout,
} from './waste-management.tools.import-section.parts.js';
import {
  getReachableStep,
  transitionToReachableStep,
  type WasteToolsWizardStepId,
} from './waste-management.tools.import-wizard-state.js';

type ImportCatalogEntry = ReturnType<
  typeof import('./waste-management.api.js').getWasteManagementImportCatalog
>[number];
const getStepTitleKey = (step: WasteToolsWizardStepId) =>
  `tools.imports.wizard.steps.${step}.title`;
const getStepDescriptionKey = (step: WasteToolsWizardStepId) =>
  `tools.imports.wizard.steps.${step}.description`;
const isImportResultJob = (
  job: StudioJobResponse['data'] | null
): job is StudioJobResponse['data'] =>
  job?.jobTypeId === wasteManagementOperationsContract.jobTypeIds.importData;

export const WasteToolsImportSection = ({
  importCatalog,
  importProfileId,
  importSourceFormat,
  importBlobRef,
  importDryRun,
  delimiterOverride,
  previewResult,
  previewReady,
  running,
  lastJob,
  canOpenJobDetails = false,
  onImportProfileIdChange,
  onImportSourceFormatChange,
  onImportBlobRefChange,
  onImportDryRunChange,
  onDelimiterOverrideChange,
  onRunPreview,
  onStartImport,
}: {
  readonly importCatalog: readonly ImportCatalogEntry[];
  readonly importProfileId: StartWasteManagementImportInput['importProfileId'] | '';
  readonly importSourceFormat: StartWasteManagementImportInput['sourceFormat'];
  readonly importBlobRef: string;
  readonly importDryRun: boolean;
  readonly delimiterOverride: StartWasteManagementImportInput['delimiterOverride'];
  readonly previewResult: PreviewWasteLocationTourPickupDateImportResult | null;
  readonly previewReady: boolean;
  readonly running: boolean;
  readonly lastJob?: StudioJobResponse['data'] | null;
  readonly canOpenJobDetails?: boolean;
  readonly onImportProfileIdChange: (
    value: StartWasteManagementImportInput['importProfileId']
  ) => void;
  readonly onImportSourceFormatChange: (value: WasteManagementImportSourceFormat) => void;
  readonly onImportBlobRefChange: (value: string) => void;
  readonly onImportDryRunChange: (value: boolean) => void;
  readonly onDelimiterOverrideChange: (
    value: StartWasteManagementImportInput['delimiterOverride']
  ) => void;
  readonly onRunPreview: () => Promise<PreviewWasteLocationTourPickupDateImportResult | null>;
  readonly onStartImport: (hazardous?: WasteHazardousImportOptions) => Promise<StudioJobResponse['data'] | null>;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const fileInputId = useId();
  const [wizardStep, setWizardStep] = useState<WasteToolsWizardStepId>('profile');
  const [importResultJob, setImportResultJob] = useState<StudioJobResponse['data'] | null>(
    isImportResultJob(lastJob ?? null) ? (lastJob ?? null) : null
  );
  const selectedImportProfile = resolveSelectedImportProfile(importCatalog, importProfileId);
  const previewRequired = isPreviewRequiredImportProfile(selectedImportProfile);
  const reachableStep = getReachableStep({
    hasSelectedProfile: selectedImportProfile !== null,
    hasReadyFile: importBlobRef.startsWith('plugin-operation-input:'),
    previewRequired,
    previewReady,
    hasImportResult: Boolean(importResultJob?.id),
  });
  const canContinueFromUpload = importBlobRef.startsWith('plugin-operation-input:');
  const previewHasBlockingErrors = previewRequired && (previewResult?.errors.length ?? 0) > 0;
  const canStartImport =
    canContinueFromUpload && (!previewRequired || (previewReady && !previewHasBlockingErrors));

  useEffect(() => {
    if (previewReady) setWizardStep('preview');
  }, [previewReady]);
  useEffect(() => {
    if (isImportResultJob(lastJob ?? null)) setImportResultJob(lastJob ?? null);
  }, [lastJob]);
  const goTo = (step: WasteToolsWizardStepId) =>
    setWizardStep((current) => transitionToReachableStep(current, step, reachableStep));
  const handleProfileSelection = (value: StartWasteManagementImportInput['importProfileId']) => {
    onImportProfileIdChange(value);
    setWizardStep('upload');
  };
  const handleSourceFormatChange = (value: WasteManagementImportSourceFormat) => {
    onImportSourceFormatChange(value);
    setWizardStep('upload');
  };
  const handleDelimiterOverrideChange = (
    value: StartWasteManagementImportInput['delimiterOverride']
  ) => {
    onDelimiterOverrideChange(value);
    if (wizardStep === 'preview' || wizardStep === 'result') setWizardStep('validation');
  };
  const handleImportFileChange = useMemo(
    () =>
      createImportFileChangeHandler({
        onImportBlobRefChange,
        uploadFile: (file) => uploadWasteManagementImportSource(file, importSourceFormat),
        onAfterChange: () => setWizardStep('validation'),
      }),
    [importSourceFormat, onImportBlobRefChange]
  );
  const handleRunPreview = async () => {
    if (await onRunPreview()) setWizardStep('preview');
  };
  const handleStartImport = async (hazardous?: WasteHazardousImportOptions) => {
    const job = await onStartImport(hazardous);
    if (isImportResultJob(job)) {
      setImportResultJob(job);
      setWizardStep('result');
    }
  };
  const handleStartNewImport = () => {
    setImportResultJob(null);
    onImportBlobRefChange('');
    onDelimiterOverrideChange(undefined);
    setWizardStep('profile');
  };

  const renderStep = () => {
    if (!selectedImportProfile) return null;
    switch (wizardStep) {
      case 'profile':
        return (
          <WasteToolsProfileStep
            importCatalog={importCatalog}
            selectedProfileId={selectedImportProfile.profileId}
            onSelect={handleProfileSelection}
            onContinue={() => setWizardStep('upload')}
          />
        );
      case 'upload':
        return (
          <WasteToolsUploadStep
            profile={selectedImportProfile}
            importSourceFormat={importSourceFormat}
            fileInputId={fileInputId}
            importBlobRef={importBlobRef}
            importDryRun={importDryRun}
            delimiterOverride={delimiterOverride}
            canContinue={canContinueFromUpload}
            onImportSourceFormatChange={handleSourceFormatChange}
            onImportDryRunChange={onImportDryRunChange}
            onDelimiterOverrideChange={handleDelimiterOverrideChange}
            onImportFileChange={handleImportFileChange}
            onDownloadTemplate={() =>
              void downloadImportTemplate(selectedImportProfile, importSourceFormat)
            }
            onBack={() => setWizardStep('profile')}
            onContinue={() => setWizardStep('validation')}
          />
        );
      case 'validation':
        return (
          <WasteToolsValidationStep
            profile={selectedImportProfile}
            previewRequired={previewRequired}
            running={running}
            canContinue={canContinueFromUpload}
            onBack={() => setWizardStep('upload')}
            onPreview={() => void handleRunPreview()}
            onContinue={() => setWizardStep('preview')}
          />
        );
      case 'preview':
        if (selectedImportProfile.profileId === wasteManagementOperationsContract.importProfileIds.hazardousCollectionDates) {
          return (
            <WasteHazardousImportPreviewStep
              key={importBlobRef}
              blobRef={importBlobRef}
              running={running}
              onBack={() => setWizardStep('validation')}
              onApply={handleStartImport}
            />
          );
        }
        return (
          <WasteToolsPreviewStep
            profile={selectedImportProfile}
            previewRequired={previewRequired}
            previewResult={previewResult}
            running={running}
            canStartImport={canStartImport}
            onBack={() => setWizardStep('validation')}
            onDownloadErrors={() => {
              if (previewResult) downloadImportPreviewErrors(previewResult);
            }}
            onStartImport={() => void handleStartImport()}
          />
        );
      case 'result':
        return (
          <WasteToolsResultStep
            jobId={importResultJob?.id}
            status={importResultJob?.status}
            canOpenJobDetails={canOpenJobDetails}
            onStartNewImport={handleStartNewImport}
          />
        );
    }
  };

  return (
    <details className="rounded-lg border border-border-subtle bg-card p-4">
      <summary className="cursor-pointer rounded-sm text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {pt('tools.imports.title')}
      </summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-muted-foreground">{pt('tools.imports.description')}</p>

        <WasteToolsWizardLayout
          activeStep={wizardStep}
          reachableStep={reachableStep}
          onStepChange={goTo}
          title={pt(getStepTitleKey(wizardStep))}
          description={pt(getStepDescriptionKey(wizardStep))}
        >
          {renderStep()}
        </WasteToolsWizardLayout>
      </div>
    </details>
  );
};
