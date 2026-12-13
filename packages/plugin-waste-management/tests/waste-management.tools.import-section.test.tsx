import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WasteHazardousImportPreviewStep } from '../src/waste-management.tools.hazardous-import.js';
import { WasteToolsImportSection } from '../src/waste-management.tools.import-section.js';
import { uploadWasteManagementImportSource } from '../src/waste-management.api.js';
import { wasteManagementPluginTranslationsDETools } from '../src/plugin.translations.de.tools.js';
import { wasteManagementPluginTranslationsENTools } from '../src/plugin.translations.en.tools.js';
import {
  createImportFileChangeHandler,
  isPreviewRequiredImportProfile,
  locationTourPickupDateProfileId,
  resolveImportFileAccept,
  resolveSelectedImportProfile,
  WasteToolsWizardStepList,
} from '../src/waste-management.tools.import-section.parts.js';
import {
  getReachableStep,
  transitionToReachableStep,
} from '../src/waste-management.tools.import-wizard-state.js';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    params,
    to,
  }: {
    children: React.ReactNode;
    params?: { jobId?: string };
    to: string;
  }) => <a href={params?.jobId ? to.replace('$jobId', params.jobId) : to}>{children}</a>,
}));

const {
  downloadImportTemplateMock,
  downloadImportPreviewErrorsMock,
  uploadImportSourceMock,
  localeState,
} = vi.hoisted(() => ({
  downloadImportTemplateMock: vi.fn(),
  downloadImportPreviewErrorsMock: vi.fn(),
  uploadImportSourceMock: vi.fn(
    async () => 'plugin-operation-input:00000000-0000-4000-8000-000000000001'
  ),
  localeState: { current: 'en' },
}));

const previewHazardous = vi.hoisted(() => vi.fn());
vi.mock('../src/waste-management.api.operations.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/waste-management.api.operations.js')>(),
  previewWasteHazardousImport: previewHazardous,
}));

vi.mock('../src/waste-management.api.js', async () => ({
  ...(await vi.importActual<typeof import('../src/waste-management.api.js')>(
    '../src/waste-management.api.js'
  )),
  uploadWasteManagementImportSource: uploadImportSourceMock,
}));

vi.mock('@sva/plugin-sdk', () => ({
  usePluginTranslation: () => (key: string, values?: Record<string, unknown>) => {
    if (key === 'tools.imports.delimiterSemicolon' || key === 'tools.imports.delimiterComma') {
      const imports = (
        localeState.current === 'en'
          ? wasteManagementPluginTranslationsENTools
          : wasteManagementPluginTranslationsDETools
      ).tools.imports;
      return key === 'tools.imports.delimiterSemicolon'
        ? imports.delimiterSemicolon
        : imports.delimiterComma;
    }
    return values ? `${key}:${JSON.stringify(values)}` : key;
  },
}));

vi.mock('../src/waste-management.page.support.js', async () => {
  const actual = await vi.importActual<typeof import('../src/waste-management.page.support.js')>(
    '../src/waste-management.page.support.js'
  );

  return {
    ...actual,
    downloadImportTemplate: downloadImportTemplateMock,
    downloadImportPreviewErrors: downloadImportPreviewErrorsMock,
  };
});

const importCatalog = [
  {
    profileId: 'waste-management.ortsbezogene-tourtermine',
    displayName: 'Tourzuordnungen nach Fraktionen',
    description: 'Importiert Tourzuordnungen.',
    sourceFormats: ['text/csv'],
    requiredColumns: [{ key: 'Ort', required: true, example: 'Musterstadt' }],
    optionalColumns: [{ key: 'Region', required: false, example: 'Nord' }],
    templateDelimiter: ';',
    templateHeaders: ['Ort', 'Straße', 'Hausmüll', 'Papier'],
    templateSampleRows: [['Musterstadt', 'Hauptstraße', 'HM.3.3', 'PPK.7.2']],
  },
  {
    profileId: 'waste-management.geografie-abholorte',
    displayName: 'Geografie und Abholpunkte',
    description: 'Importiert Geografie.',
    sourceFormats: [
      'text/csv',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    requiredColumns: [{ key: 'region_id', required: true, example: 'region-1' }],
    optionalColumns: [],
  },
] as const;

const previewResult = {
  detectedDelimiter: ';',
  delimiter: ';',
  fractionNames: ['Hausmüll', 'Papier'],
  existingFractions: ['Papier'],
  validRowCount: 4,
  invalidRowCount: 1,
  newFractions: ['Hausmüll'],
  existingTours: ['PPK.7.2'],
  newTours: ['Restmüll Nord'],
  summary: {
    fractions: { created: 1, existing: 2 },
    regions: { created: 0, existing: 1 },
    cities: { created: 0, existing: 1 },
    streets: { created: 0, existing: 1 },
    houseNumbers: { created: 0, existing: 1 },
    locations: { created: 2, existing: 2 },
    assignments: { created: 2, existing: 0 },
  },
  errors: [{ rowNumber: 3, column: 'Ort', message: 'Pflichtfeld fehlt', value: '' }],
} as const;

const renderImportSection = () => {
  const callbacks = {
    onRunPreview: vi.fn(),
    onStartImport: vi.fn(),
  };

  const Wrapper = () => {
    const [importProfileId, setImportProfileId] = React.useState<
      'waste-management.ortsbezogene-tourtermine' | 'waste-management.geografie-abholorte'
    >('waste-management.ortsbezogene-tourtermine');
    const [importSourceFormat, setImportSourceFormat] = React.useState<
      'text/csv' | 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    >('text/csv');
    const [importBlobRef, setImportBlobRef] = React.useState('');
    const [importDryRun, setImportDryRun] = React.useState(false);
    const [delimiterOverride, setDelimiterOverride] = React.useState<
      undefined | ';' | ',' | '\t' | '|'
    >(undefined);
    const [previewReady, setPreviewReady] = React.useState(false);

    return (
      <WasteToolsImportSection
        importCatalog={importCatalog}
        importProfileId={importProfileId}
        importSourceFormat={importSourceFormat}
        importBlobRef={importBlobRef}
        importDryRun={importDryRun}
        delimiterOverride={delimiterOverride}
        previewResult={previewReady ? previewResult : null}
        previewReady={previewReady}
        running={false}
        canOpenJobDetails={true}
        onImportProfileIdChange={(value) => setImportProfileId(value as typeof importProfileId)}
        onImportSourceFormatChange={(value) =>
          setImportSourceFormat(value as typeof importSourceFormat)
        }
        onImportBlobRefChange={setImportBlobRef}
        onImportDryRunChange={setImportDryRun}
        onDelimiterOverrideChange={setDelimiterOverride}
        onRunPreview={() => {
          callbacks.onRunPreview();
          setPreviewReady(true);
        }}
        onStartImport={callbacks.onStartImport}
      />
    );
  };

  return { ...render(<Wrapper />), callbacks };
};

describe('WasteToolsImportSection', () => {
  afterEach(() => {
    localeState.current = 'en';
    cleanup();
    vi.restoreAllMocks();
    downloadImportTemplateMock.mockReset();
    downloadImportPreviewErrorsMock.mockReset();
  });

  it('shows localized delimiter options while keeping their CSV values', () => {
    for (const [locale, semicolon, comma] of [
      ['en', 'Semicolon (;)', 'Comma (,)'],
      ['de', 'Semikolon (;)', 'Komma (,)'],
    ] as const) {
      localeState.current = locale;
      const view = renderImportSection();
      fireEvent.click(
        screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' })
      );

      expect((screen.getByRole('option', { name: semicolon }) as HTMLOptionElement).value).toBe(
        ';'
      );
      expect((screen.getByRole('option', { name: comma }) as HTMLOptionElement).value).toBe(',');
      expect(
        (screen.getByRole('option', { name: 'tools.imports.delimiterAuto' }) as HTMLOptionElement)
          .value
      ).toBe('');
      view.unmount();
    }
  });

  it('guides the tour-date import through a wizard and blocks the final import before preview', async () => {
    const { callbacks } = renderImportSection();

    expect(screen.getAllByText('tools.imports.wizard.steps.profile.title').length).toBeGreaterThan(
      0
    );
    expect(screen.queryByRole('button', { name: 'tools.actions.startImport' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(['csv'], 'termine.csv', { type: 'text/csv' })],
      },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'tools.actions.previewImport' }));

    await waitFor(() => {
      expect(callbacks.onRunPreview).toHaveBeenCalledTimes(1);
    });

    expect(screen.getByText('tools.imports.previewTitle')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'tools.actions.startImport' })).toBeTruthy();
  });

  it('allows toggling dry-run mode before continuing with the import', () => {
    renderImportSection();

    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));
    const dryRunCheckbox = screen.getByRole('checkbox', {
      name: 'tools.imports.dryRunLabel',
    }) as HTMLInputElement;
    expect(dryRunCheckbox.checked).toBe(false);

    fireEvent.click(dryRunCheckbox);
    expect(dryRunCheckbox.checked).toBe(true);
  });

  it('handles failed file uploads without triggering the preview callback', async () => {
    vi.mocked(uploadWasteManagementImportSource).mockRejectedValueOnce(new Error('upload failed'));

    const { callbacks } = renderImportSection();
    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(['csv'], 'kaputt.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => {
      expect(vi.mocked(uploadWasteManagementImportSource)).toHaveBeenCalled();
    });
    expect(callbacks.onRunPreview).not.toHaveBeenCalled();
  });

  it('walks non-preview profiles through confirmation, supports source-format changes, and resets for a new import after success', async () => {
    const callbacks = {
      onStartImport: vi.fn(),
    };

    const Wrapper = () => {
      const [importProfileId, setImportProfileId] = React.useState<
        'waste-management.ortsbezogene-tourtermine' | 'waste-management.geografie-abholorte'
      >('waste-management.geografie-abholorte');
      const [importSourceFormat, setImportSourceFormat] = React.useState<
        'text/csv' | 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      >('text/csv');
      const [importBlobRef, setImportBlobRef] = React.useState('');
      const [lastJob, setLastJob] = React.useState<{ id: string; status: string } | null>(null);

      return (
        <WasteToolsImportSection
          importCatalog={importCatalog}
          importProfileId={importProfileId}
          importSourceFormat={importSourceFormat}
          importBlobRef={importBlobRef}
          importDryRun={false}
          delimiterOverride={undefined}
          previewResult={null}
          previewReady={false}
          running={false}
          lastJob={lastJob as never}
          canOpenJobDetails={true}
          onImportProfileIdChange={(value) => setImportProfileId(value as typeof importProfileId)}
          onImportSourceFormatChange={(value) =>
            setImportSourceFormat(value as typeof importSourceFormat)
          }
          onImportBlobRefChange={setImportBlobRef}
          onImportDryRunChange={() => undefined}
          onDelimiterOverrideChange={() => undefined}
          onRunPreview={async () => null}
          onStartImport={async () => {
            callbacks.onStartImport();
            const job = {
              id: 'job-77',
              status: 'queued',
              jobTypeId: 'waste-management.import-data',
            };
            setLastJob(job);
            return job as never;
          }}
        />
      );
    };

    render(<Wrapper />);

    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));
    fireEvent.change(screen.getByLabelText('tools.imports.sourceFormatLabel'), {
      target: { value: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    });

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [
          new File(['xlsx'], 'orte.xlsx', {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
        ],
      },
    });

    await waitFor(() => {
      expect(
        screen.getAllByText('tools.imports.wizard.steps.validation.title').length
      ).toBeGreaterThan(0);
    });

    const confirmationButtons = screen.getAllByRole('button', {
      name: 'tools.imports.wizard.actions.continueToConfirmation',
    });
    const confirmationButton = confirmationButtons[0];
    expect(confirmationButton).toBeTruthy();
    if (!confirmationButton) {
      throw new Error('expected confirmation button');
    }
    fireEvent.click(confirmationButton);
    expect(screen.getByText('tools.imports.wizard.confirmTitle')).toBeTruthy();
    const startImportButtons = screen.getAllByRole('button', { name: 'tools.actions.startImport' });
    const startImportButton = startImportButtons[0];
    expect(startImportButton).toBeTruthy();
    if (!startImportButton) {
      throw new Error('expected start import button');
    }
    fireEvent.click(startImportButton);

    await waitFor(() => {
      expect(callbacks.onStartImport).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText('tools.imports.wizard.resultTitle')).toBeTruthy();
    expect(screen.getAllByText('tools.progress.statuses.queued').length).toBeGreaterThan(0);
    expect(screen.queryByText('queued')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'tools.actions.openJobDetails' }).getAttribute('href')
    ).toBe('/monitoring/jobs/job-77');

    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.startNew' }));
    expect(screen.getAllByText('tools.imports.wizard.steps.profile.title').length).toBeGreaterThan(
      0
    );
  });

  it('downloads templates and preview error exports for preview-guided imports', async () => {
    const { callbacks } = renderImportSection();

    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'tools.actions.downloadTemplate' }));
    expect(downloadImportTemplateMock).toHaveBeenCalledTimes(1);

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(['csv'], 'termine.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => {
      expect(
        screen.getAllByText('tools.imports.wizard.steps.validation.title').length
      ).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'tools.actions.previewImport' }));

    await waitFor(() => {
      expect(callbacks.onRunPreview).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'tools.actions.downloadErrorFile' }));
    expect(downloadImportPreviewErrorsMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the final import action disabled when the preview contains errors', async () => {
    const { callbacks } = renderImportSection();

    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(['csv'], 'termine.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => {
      expect(
        screen.getAllByText('tools.imports.wizard.steps.validation.title').length
      ).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'tools.actions.previewImport' }));

    await waitFor(() => {
      expect(callbacks.onRunPreview).toHaveBeenCalledTimes(1);
    });

    const startImportButton = screen.getByRole('button', { name: 'tools.actions.startImport' });
    expect(startImportButton.getAttribute('disabled')).not.toBeNull();
  });

  it('returns to validation when the delimiter changes after a successful preview', async () => {
    const { callbacks } = renderImportSection();

    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(['csv'], 'termine.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => {
      expect(
        screen.getAllByText('tools.imports.wizard.steps.validation.title').length
      ).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'tools.actions.previewImport' }));

    await waitFor(() => {
      expect(callbacks.onRunPreview).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(
      screen.getByRole('button', { name: /tools\.imports\.wizard\.steps\.upload\.title/i })
    );
    fireEvent.change(screen.getByLabelText('tools.imports.delimiterLabel'), {
      target: { value: ',' },
    });

    expect(
      screen.getAllByText('tools.imports.wizard.steps.validation.title').length
    ).toBeGreaterThan(0);
    expect(screen.queryByText('tools.imports.previewTitle')).toBeNull();
  });

  it('keeps the wizard on the validation step when preview returns no result', async () => {
    const onRunPreview = vi.fn(async () => null);

    const Wrapper = () => {
      const [importBlobRef, setImportBlobRef] = React.useState('');

      return (
        <WasteToolsImportSection
          importCatalog={importCatalog}
          importProfileId="waste-management.ortsbezogene-tourtermine"
          importSourceFormat="text/csv"
          importBlobRef={importBlobRef}
          importDryRun={false}
          delimiterOverride={undefined}
          previewResult={null}
          previewReady={false}
          running={false}
          lastJob={null}
          onImportProfileIdChange={() => undefined}
          onImportSourceFormatChange={() => undefined}
          onImportBlobRefChange={setImportBlobRef}
          onImportDryRunChange={() => undefined}
          onDelimiterOverrideChange={() => undefined}
          onRunPreview={onRunPreview}
          onStartImport={async () => null}
        />
      );
    };

    render(<Wrapper />);
    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(['csv'], 'termine.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => {
      expect(
        screen.getAllByText('tools.imports.wizard.steps.validation.title').length
      ).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'tools.actions.previewImport' }));

    await waitFor(() => {
      expect(onRunPreview).toHaveBeenCalledTimes(1);
    });

    expect(
      screen.getAllByText('tools.imports.wizard.steps.validation.title').length
    ).toBeGreaterThan(0);
    expect(screen.queryByText('tools.imports.previewTitle')).toBeNull();
  });

  it('does not treat non-import jobs as import results', async () => {
    const Wrapper = () => {
      const [importBlobRef, setImportBlobRef] = React.useState('');
      const [lastJob, setLastJob] = React.useState<{
        id: string;
        status: string;
        jobTypeId: string;
      } | null>(null);

      return (
        <WasteToolsImportSection
          importCatalog={importCatalog}
          importProfileId="waste-management.geografie-abholorte"
          importSourceFormat="text/csv"
          importBlobRef={importBlobRef}
          importDryRun={false}
          delimiterOverride={undefined}
          previewResult={null}
          previewReady={false}
          running={false}
          lastJob={lastJob as never}
          onImportProfileIdChange={() => undefined}
          onImportSourceFormatChange={() => undefined}
          onImportBlobRefChange={setImportBlobRef}
          onImportDryRunChange={() => undefined}
          onDelimiterOverrideChange={() => undefined}
          onRunPreview={async () => null}
          onStartImport={async () => {
            const job = {
              id: 'job-migration',
              status: 'succeeded',
              jobTypeId: 'waste-management.apply-migrations',
            };
            setLastJob(job);
            return job as never;
          }}
        />
      );
    };

    render(<Wrapper />);
    fireEvent.click(screen.getByRole('button', { name: 'tools.imports.wizard.actions.continue' }));

    const fileInput = document.querySelector('input[type="file"]');
    if (!(fileInput instanceof HTMLInputElement)) {
      throw new Error('Expected file input');
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(['csv'], 'orte.csv', { type: 'text/csv' })],
      },
    });

    await waitFor(() => {
      expect(
        screen.getAllByText('tools.imports.wizard.steps.validation.title').length
      ).toBeGreaterThan(0);
    });

    const confirmationButtons = screen.getAllByRole('button', {
      name: 'tools.imports.wizard.actions.continueToConfirmation',
    });
    const confirmationButton = confirmationButtons[0];
    expect(confirmationButton).toBeTruthy();
    if (!confirmationButton) {
      throw new Error('expected confirmation button');
    }
    fireEvent.click(confirmationButton);
    const startImportButtons = screen.getAllByRole('button', { name: 'tools.actions.startImport' });
    const startImportButton = startImportButtons[0];
    expect(startImportButton).toBeTruthy();
    if (!startImportButton) {
      throw new Error('expected start import button');
    }
    fireEvent.click(startImportButton);

    await waitFor(() => {
      expect(screen.queryByText('tools.imports.wizard.resultTitle')).toBeNull();
    });
    expect(screen.getByText('tools.imports.wizard.confirmTitle')).toBeTruthy();
  });

  it('covers import helper branches and wizard navigation reachability', async () => {
    expect(resolveSelectedImportProfile(importCatalog, 'missing-profile')?.profileId).toBe(
      locationTourPickupDateProfileId
    );
    expect(resolveSelectedImportProfile([], 'missing-profile')).toBeNull();
    expect(resolveImportFileAccept('text/csv')).toBe('.csv,text/csv');
    expect(
      resolveImportFileAccept('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    ).toBe('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(isPreviewRequiredImportProfile(importCatalog[0])).toBe(true);
    expect(isPreviewRequiredImportProfile(importCatalog[1])).toBe(false);
    expect(isPreviewRequiredImportProfile(null)).toBe(false);

    const onImportBlobRefChange = vi.fn();
    const onAfterChange = vi.fn();
    const handler = createImportFileChangeHandler({
      onImportBlobRefChange,
      uploadFile: vi.fn(async () => 'plugin-operation-input:00000000-0000-4000-8000-000000000001'),
      onAfterChange,
    });

    handler({
      target: {
        files: [new File(['csv'], 'termine.csv', { type: 'text/csv' })],
      },
    } as React.ChangeEvent<HTMLInputElement>);

    await waitFor(() => {
      expect(onImportBlobRefChange).toHaveBeenCalledWith(
        'plugin-operation-input:00000000-0000-4000-8000-000000000001'
      );
    });
    expect(onAfterChange).toHaveBeenCalledTimes(1);

    const noFileHandler = createImportFileChangeHandler({
      onImportBlobRefChange,
      uploadFile: vi.fn(async () => 'ignored'),
      onAfterChange,
    });
    noFileHandler({ target: { files: [] } } as React.ChangeEvent<HTMLInputElement>);
    expect(onImportBlobRefChange).toHaveBeenCalledWith('');

    const onStepChange = vi.fn();
    render(
      <WasteToolsWizardStepList
        activeStep="upload"
        reachableStep="validation"
        onStepChange={onStepChange}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: /tools\.imports\.wizard\.steps\.profile\.title/i })
    );
    expect(onStepChange).toHaveBeenCalledWith('profile');
    expect(
      screen.getByRole('button', { name: /tools\.imports\.wizard\.steps\.preview\.title/i })
    ).toHaveProperty('disabled', true);
  });

  it('keeps unreachable wizard transitions on the current step', () => {
    const cases = [
      [
        {
          hasSelectedProfile: true,
          hasReadyFile: true,
          previewRequired: true,
          previewReady: true,
          hasImportResult: true,
        },
        'result',
      ],
      [
        {
          hasSelectedProfile: true,
          hasReadyFile: true,
          previewRequired: true,
          previewReady: true,
          hasImportResult: false,
        },
        'preview',
      ],
      [
        {
          hasSelectedProfile: true,
          hasReadyFile: true,
          previewRequired: false,
          previewReady: false,
          hasImportResult: false,
        },
        'preview',
      ],
      [
        {
          hasSelectedProfile: true,
          hasReadyFile: true,
          previewRequired: true,
          previewReady: false,
          hasImportResult: false,
        },
        'validation',
      ],
      [
        {
          hasSelectedProfile: true,
          hasReadyFile: false,
          previewRequired: true,
          previewReady: false,
          hasImportResult: false,
        },
        'upload',
      ],
      [
        {
          hasSelectedProfile: false,
          hasReadyFile: false,
          previewRequired: false,
          previewReady: false,
          hasImportResult: false,
        },
        'profile',
      ],
    ] as const;
    for (const [facts, expected] of cases) expect(getReachableStep(facts)).toBe(expected);
    expect(transitionToReachableStep('upload', 'preview', 'validation')).toBe('upload');
    expect(transitionToReachableStep('validation', 'profile', 'validation')).toBe('profile');
  });
});

it('requires a new Schadstoffmobil preview after resolving the pickup location', async () => {
  const blobRef = 'plugin-operation-input:00000000-0000-4000-8000-000000000001';
  const tours = [{ id: 'target', name: 'Schadstoffmobil 2027' }];
  const locations = [{ id: 'location', city: 'Musterort', street: 'Alle Straßen', cityWide: true }];
  const rows = [{ line: 2, city: 'Musterort alt', date: '2027-09-15', note: '10:00 Uhr: Markt' }];
  const base = { tours, rows, locations, errors: [], year: '2027', added: 0, removed: [], unchanged: 0 };
  previewHazardous
    .mockResolvedValueOnce({ ...base, locations: [] })
    .mockResolvedValueOnce(base)
    .mockResolvedValueOnce(base)
    .mockResolvedValueOnce({
      ...base, rows: [{ ...rows[0], locationId: 'location', added: true }], added: 1, fingerprint: 'fresh',
    });
  const onApply = vi.fn(async () => undefined);
  render(<WasteHazardousImportPreviewStep blobRef={blobRef} running={false} onApply={onApply} onBack={vi.fn()} />);
  await screen.findByRole('option', { name: 'Schadstoffmobil 2027' });
  fireEvent.change(screen.getByRole('combobox', { name: 'tools.imports.hazardous.tour' }), { target: { value: 'target' } });
  fireEvent.click(screen.getByRole('button', { name: 'tools.imports.hazardous.refresh' }));
  const select = await screen.findByRole('button', { name: /^tools.imports.hazardous.location:/ });
  expect(screen.queryByRole('button', { name: 'tools.imports.hazardous.apply' })).toBeNull();
  fireEvent.click(select);
  fireEvent.click(await screen.findByRole('option', { name: 'Musterort · Alle Straßen' }));
  fireEvent.click(select);
  fireEvent.click(await screen.findByRole('button', { name: 'tours.customDates.actions.clearLocation' }));
  fireEvent.click(screen.getByRole('button', { name: 'tools.imports.hazardous.refresh' }));
  expect(previewHazardous).toHaveBeenLastCalledWith(blobRef, { tourId: 'target', locations: {} });
  fireEvent.click(await screen.findByRole('button', { name: /^tools.imports.hazardous.location:/ }));
  fireEvent.click(await screen.findByRole('option', { name: 'Musterort · Alle Straßen' }));
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'tools.imports.hazardous.refresh' }));
  expect(previewHazardous).toHaveBeenLastCalledWith(blobRef, { tourId: 'target', locations: { '2': 'location' } });
  fireEvent.click(await screen.findByRole('button', { name: 'tools.imports.hazardous.apply' }));
  expect(onApply).toHaveBeenCalledWith({ tourId: 'target', locations: { '2': 'location' }, fingerprint: 'fresh' });
  cleanup();
});
