import { useEffect, useId, useState } from 'react';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Select, StudioField } from '@sva/studio-ui-react';
import type {
  WasteHazardousImportOptions,
  WasteHazardousImportPreview,
} from '@sva/waste-management-contracts';

import { previewWasteHazardousImport } from './waste-management.api.operations.js';
import { WasteToolsWizardFooter } from './waste-management.tools.import-section.parts.support.js';
import {
  HazardousImportDetails,
  HazardousImportLocationFields,
  HazardousImportStatus,
} from './waste-management.tools.hazardous-import-preview.js';

const useHazardousPreview = (blobRef: string) => {
  const [preview, setPreview] = useState<WasteHazardousImportPreview>();
  const [tourId, setTourId] = useState('');
  const [locations, setLocations] = useState<Readonly<Record<string, string>>>({});
  const [dirty, setDirty] = useState(false);
  const [checkedTourId, setCheckedTourId] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void previewWasteHazardousImport(blobRef, {})
      .then(
        (result) => {
          if (active) setPreview(result);
        },
        () => {
          if (active) setFailed(true);
        }
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [blobRef]);

  const refresh = async () => {
    setLoading(true);
    setFailed(false);
    try {
      setPreview(
        await previewWasteHazardousImport(blobRef, { tourId: tourId || undefined, locations })
      );
      setDirty(false);
      setCheckedTourId(tourId);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const selectTour = (value: string) => {
    setTourId(value);
    setLocations({});
    setDirty(true);
  };
  const selectLocation = (line: number, value: string) => {
    setLocations((previous) => {
      const next = { ...previous };
      if (value) next[line] = value;
      else delete next[line];
      return next;
    });
    setDirty(true);
  };
  return {
    preview,
    tourId,
    locations,
    loading,
    failed,
    refresh,
    selectTour,
    selectLocation,
    showLocationFields: Boolean(tourId) && checkedTourId === tourId,
    fingerprint: !dirty && !failed ? preview?.fingerprint : undefined,
  };
};

export const WasteHazardousImportPreviewStep = ({
  blobRef,
  running,
  onBack,
  onApply,
}: {
  readonly blobRef: string;
  readonly running: boolean;
  readonly onBack: () => void;
  readonly onApply: (options: WasteHazardousImportOptions) => Promise<void>;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const fieldId = useId();
  const {
    preview,
    tourId,
    locations,
    loading,
    failed,
    refresh,
    selectTour,
    selectLocation,
    showLocationFields,
    fingerprint,
  } = useHazardousPreview(blobRef);
  const disabled = loading || running;
  const canRefresh = !disabled && (Boolean(tourId) || failed);
  const canApply = !disabled && Boolean(tourId && fingerprint);

  return (
    <div className="space-y-5">
      <StudioField id={fieldId} label={pt('tools.imports.hazardous.tour')}>
        <Select
          id={fieldId}
          aria-label={pt('tools.imports.hazardous.tour')}
          disabled={disabled}
          value={tourId}
          onChange={(event) => selectTour(event.currentTarget.value)}
        >
          <option value="">{pt('tools.imports.hazardous.selectTour')}</option>
          {preview?.tours.map((tour) => (
            <option key={tour.id} value={tour.id}>
              {tour.name}
            </option>
          ))}
        </Select>
      </StudioField>
      <HazardousImportStatus loading={loading} failed={failed} preview={preview} />
      {showLocationFields && preview && (
        <HazardousImportLocationFields
          preview={preview}
          fieldId={fieldId}
          locations={locations}
          disabled={disabled}
          onSelect={selectLocation}
        />
      )}
      {fingerprint && preview && <HazardousImportDetails preview={preview} />}
      <WasteToolsWizardFooter
        onBack={onBack}
        backDisabled={disabled}
        primaryAction={
          fingerprint ? (
            <Button
              type="button"
              disabled={!canApply}
              onClick={() => void onApply({ tourId, locations, fingerprint })}
            >
              {pt('tools.imports.hazardous.apply')}
            </Button>
          ) : (
            <Button type="button" disabled={!canRefresh} onClick={() => void refresh()}>
              {pt('tools.imports.hazardous.refresh')}
            </Button>
          )
        }
      />
    </div>
  );
};
