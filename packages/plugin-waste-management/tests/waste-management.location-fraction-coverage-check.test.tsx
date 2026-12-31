import {
  act,
  cleanup,
  fireEvent,
  render as renderDom,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { publishSessionAccessSnapshot, resetSessionAccessSnapshot } from '@sva/plugin-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Activity, useState, type ReactElement } from 'react';
import { WasteMasterDataLocationsWorkspace } from '../src/waste-management.master-data-locations-workspace.js';
import type { CoverageCheckProps } from '../src/waste-management.location-fraction-coverage-check.js';
import type { WasteMasterDataLocationsWorkspaceProps } from '../src/waste-management.master-data-locations-workspace.types.js';
import type {
  CoverageAssignment,
  CoverageTourChoices,
} from '../src/waste-management.location-fraction-coverage.js';

const loadScheduling = vi.hoisted(() => vi.fn(async () => ({
  locationTourPickupDates: [],
  tourDateShifts: [],
  globalDateShifts: [],
  holidayRules: [],
})));

vi.mock('../src/waste-management.api.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/waste-management.api.js')>()),
  getWasteManagementSchedulingOverview: loadScheduling,
}));

vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  usePluginTranslation: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
}));

const timestamp = '2026-08-09T10:00:00.000Z';
const locations = [
  { id: 'missing', cityId: 'missing', active: true, createdAt: timestamp, updatedAt: timestamp },
  { id: 'partial', cityId: 'partial', active: true, createdAt: timestamp, updatedAt: timestamp },
  { id: 'covered', cityId: 'covered', active: true, createdAt: timestamp, updatedAt: timestamp },
  { id: 'inactive', cityId: 'inactive', active: false, createdAt: timestamp, updatedAt: timestamp },
];
const fractions = [
  {
    id: 'paper',
    name: 'Papier, Pappe, Kartonagen',
    color: '#000000',
    status: 'published',
    reminderConfig: { enabled: false, channels: [], slots: [] },
    createdAt: timestamp,
    updatedAt: timestamp,
  },
];
const tours = [
  {
    id: 'partial-paper-tour',
    name: 'Papiertour erstes Halbjahr',
    wasteFractionIds: ['paper'],
    firstDate: '2027-01-01',
    endDate: '2027-06-30',
    status: 'published',
    createdAt: timestamp,
    updatedAt: timestamp,
  },
  {
    id: 'covered-paper-tour',
    name: 'Papiertour ganzjährig',
    wasteFractionIds: ['paper'],
    status: 'published',
    createdAt: timestamp,
    updatedAt: timestamp,
  },
];
const links = [
  {
    id: 'partial-link',
    locationId: 'partial',
    tourId: 'partial-paper-tour',
    createdAt: timestamp,
    updatedAt: timestamp,
  },
  {
    id: 'covered-link',
    locationId: 'covered',
    tourId: 'covered-paper-tour',
    createdAt: timestamp,
    updatedAt: timestamp,
  },
];

const prefix = 'masterData.locationsWorkspace.coverage';
const baseCities = locations.map(({ id }) => ({
  id,
  name: `Ort ${id}`,
  regionId: 'region',
  createdAt: timestamp,
  updatedAt: timestamp,
}));
const openCoverage = () =>
  fireEvent.click(screen.getByRole('button', { name: 'filters.coverage' }));
const render = (ui: ReactElement) => {
  const view = renderDom(ui);
  openCoverage();
  return view;
};
const check = () => {
  fireEvent.change(screen.getByLabelText(`${prefix}.fraction`), { target: { value: 'paper' } });
  fireEvent.change(screen.getByLabelText(`${prefix}.year`), { target: { value: '2027' } });
  fireEvent.click(screen.getByRole('button', { name: `${prefix}.check` }));
};
const choose = (location: string, label: string) => {
  fireEvent.click(
    screen.getByRole('button', { name: `${prefix}.assignTourForLocation:{"value":"${location}"}` })
  );
  fireEvent.click(screen.getByRole('option', { name: new RegExp(label) }));
};

type CoverageHarnessProps = CoverageCheckProps & {
  getLocationLabel: WasteMasterDataLocationsWorkspaceProps['getLocationLabel'];
  onOpenBulkAssignments: WasteMasterDataLocationsWorkspaceProps['onOpenBulkAssignments'];
  onOpenEditLocation: WasteMasterDataLocationsWorkspaceProps['onOpenEditLocation'];
  onSaveCoverageAssignments?: WasteMasterDataLocationsWorkspaceProps['onSaveCoverageAssignments'];
  contextKey?: string;
  streets?: WasteMasterDataLocationsWorkspaceProps['streets'];
};
const noop = () => undefined;
const WasteLocationFractionCoverageCheck = ({
  locations: auditCollectionLocations,
  cities = baseCities,
  regions = [],
  fractions,
  tours,
  links,
  streets = [],
  onOpenBulkAssignments,
  onOpenEditLocation,
  onSaveCoverageAssignments,
  contextKey = 'context',
  fractionsStatus,
  toursStatus,
  getLocationLabel,
}: CoverageHarnessProps) => (
  <WasteMasterDataLocationsWorkspace
    auditCollectionLocations={auditCollectionLocations}
    collectionLocations={[locations[2]]}
    cities={cities}
    regions={regions}
    streets={streets}
    houseNumbers={[]}
    fractions={fractions}
    fractionsStatus={fractionsStatus}
    toursStatus={toursStatus}
    availableTours={tours}
    locationTourLinks={links}
    selectedLocationIds={[]}
    allFilteredLocationsSelected={false}
    selectedCollectionLocationsCount={0}
    sortMode="city"
    sortDirection="asc"
    page={1}
    pageCount={1}
    pageSize={25}
    totalItems={1}
    onPageChange={noop}
    onPageSizeChange={noop}
    onToggleSelectAll={noop}
    onToggleLocation={noop}
    onOpenCreateRegion={noop}
    onOpenCreateCity={noop}
    onOpenCreateStreet={noop}
    onOpenCreateHouseNumber={noop}
    onOpenCreateLocation={noop}
    onOpenEditRegion={noop}
    onOpenEditCity={noop}
    onOpenEditStreet={noop}
    onOpenEditHouseNumber={noop}
    onCopyLocation={noop}
    onDeleteLocation={async () => undefined}
    onDeleteLocations={async () => undefined}
    onOpenBulkAssignments={onOpenBulkAssignments}
    onOpenEditLocation={onOpenEditLocation}
    getLocationLabel={getLocationLabel}
    coverageContextKey={onSaveCoverageAssignments ? contextKey : null}
    onSaveCoverageAssignments={onSaveCoverageAssignments}
  />
);

afterEach(() => {
  cleanup();
  loadScheduling.mockClear();
  resetSessionAccessSnapshot();
});

describe('WasteLocationFractionCoverageCheck', () => {
  it('excludes exactly Schadstoffmobil for Prignitz and clears a stale selection', () => {
    const setTenant = (instanceId: string) => publishSessionAccessSnapshot({
      instanceId,
      assignedModules: ['waste-management'],
      isResolved: true,
      permissionActions: ['waste-management.read'],
      roles: [],
    });
    setTenant('other-tenant');
    const availableFractions = [
      { ...fractions[0]!, id: 'hazard', name: 'Schadstoffmobil' },
      { ...fractions[0]!, id: 'reserve', name: 'Schadstoffmobil Reserve' },
      { ...fractions[0]!, id: 'residual', name: 'Hausmüll' },
    ];
    render(
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={availableFractions}
        tours={tours as never}
        links={links}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(point) => point.id}
      />
    );
    const prefix = 'masterData.locationsWorkspace.coverage';
    const select = screen.getByLabelText<HTMLSelectElement>(`${prefix}.fraction`);
    expect(screen.getByRole('option', { name: 'Schadstoffmobil', exact: true })).toBeTruthy();
    fireEvent.change(select, { target: { value: 'hazard' } });
    fireEvent.change(screen.getByLabelText(`${prefix}.year`), { target: { value: '2027' } });
    expect(select.value).toBe('hazard');

    act(() => setTenant('bb-prignitz'));
    expect(select.value).toBe('');
    expect(screen.queryByRole('option', { name: 'Schadstoffmobil', exact: true })).toBeNull();
    expect(screen.getByRole('option', { name: 'Schadstoffmobil Reserve' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Hausmüll' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `${prefix}.check` }));
    expect(screen.getByRole('alert').textContent).toBe(`${prefix}.required`);
    expect(loadScheduling).not.toHaveBeenCalled();

    act(() => setTenant('other-tenant'));
    expect(screen.getByRole('option', { name: 'Schadstoffmobil', exact: true })).toBeTruthy();
    expect(select.value).toBe('');
  });

  it('checks a full planning year with draft tours and allows a published-only comparison', async () => {
    const draftTour = {
      ...tours[0],
      id: 'draft-paper-2027',
      firstDate: '2027-01-07',
      endDate: '2027-12-31',
      recurrence: 'biweekly' as const,
      status: 'draft' as const,
    };
    render(
      <WasteLocationFractionCoverageCheck
        locations={[locations[2]]}
        fractions={fractions}
        tours={[draftTour]}
        links={[{ ...links[1], tourId: draftTour.id }]}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(location) => location.id}
      />
    );
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.fraction'), {
      target: { value: 'paper' },
    });
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.year'), {
      target: { value: '2027' },
    });
    expect(
      (
        screen.getByLabelText(
          'masterData.locationsWorkspace.coverage.startDate'
        ) as HTMLInputElement
      ).value
    ).toBe('01.01.2027');
    expect(
      (screen.getByLabelText('masterData.locationsWorkspace.coverage.endDate') as HTMLInputElement)
        .value
    ).toBe('31.12.2027');
    fireEvent.click(
      screen.getByRole('button', { name: 'masterData.locationsWorkspace.coverage.check' })
    );
    expect(await screen.findByText('masterData.locationsWorkspace.coverage.complete:{"value":1}')).toBeTruthy();
    expect(loadScheduling).toHaveBeenCalledOnce();
    expect(loadScheduling).toHaveBeenCalledWith({ fresh: true });
    expect(screen.getByText('masterData.locationsWorkspace.coverage.planningNotice')).toBeTruthy();
    expect(
      screen.getByText('masterData.locationsWorkspace.coverage.assignmentNotice')
    ).toBeTruthy();

    fireEvent.click(screen.getByLabelText('masterData.locationsWorkspace.coverage.includeDrafts'));
    fireEvent.click(
      screen.getByRole('button', { name: 'masterData.locationsWorkspace.coverage.check' })
    );
    expect(screen.getByText('masterData.locationsWorkspace.coverage.missing')).toBeTruthy();
    expect(loadScheduling).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.year'), {
      target: { value: '202' },
    });
    expect(
      (
        screen.getByLabelText(
          'masterData.locationsWorkspace.coverage.startDate'
        ) as HTMLInputElement
      ).value
    ).toBe('');
    expect(
      (screen.getByLabelText('masterData.locationsWorkspace.coverage.endDate') as HTMLInputElement)
        .value
    ).toBe('');
  });

  it('withholds a January coverage result when the effective schedule cannot be read', async () => {
    loadScheduling.mockRejectedValueOnce(new Error('schedule unavailable'));
    render(
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={fractions}
        tours={[{ ...tours[0], recurrence: 'biweekly' }] as never}
        links={links}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(location) => location.id}
      />
    );
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.fraction'), {
      target: { value: 'paper' },
    });
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.year'), {
      target: { value: '2027' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'masterData.locationsWorkspace.coverage.check' })
    );
    expect(
      await screen.findByText('masterData.locationsWorkspace.coverage.schedulingLoadError')
    ).toBeTruthy();
    expect(screen.queryByText('masterData.locationsWorkspace.coverage.incomplete')).toBeNull();
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'masterData.locationsWorkspace.coverage.check',
      }).disabled
    ).toBe(false);
  });

  it('retains locality counts and shows both types of findings in the table', () => {
    const recordTimestamp = { createdAt: timestamp, updatedAt: timestamp };
    const cities = [
      { id: 'complete', name: 'Neustadt', regionId: 'north', ...recordTimestamp },
      { id: 'partial', name: 'Neustadt', regionId: 'south', ...recordTimestamp },
      { id: 'unserved', name: 'Waldow', regionId: 'south', ...recordTimestamp },
    ];
    const regions = [
      { id: 'north', name: 'Nord', ...recordTimestamp },
      { id: 'south', name: 'Süd', ...recordTimestamp },
    ];
    const localPoints = [
      { ...locations[2]!, cityId: 'complete', id: 'Dorfmitte' },
      { ...locations[1]!, cityId: 'partial', id: 'Bahnhofstraße', streetId: 'Bahnhofstraße' },
      { ...locations[0]!, cityId: 'partial', id: 'Schulstraße', streetId: 'Schulstraße' },
      { ...locations[3]!, cityId: 'unserved', id: 'Inaktiver Abholpunkt' },
    ];
    render(
      <WasteLocationFractionCoverageCheck
        locations={localPoints}
        streets={['Schulstraße', 'Bahnhofstraße'].map((name) => ({
          id: name,
          cityId: 'partial',
          name,
          ...recordTimestamp,
        }))}
        cities={cities}
        regions={regions}
        fractions={fractions}
        tours={tours as never}
        links={[
          { ...links[0]!, locationId: 'Bahnhofstraße' },
          { ...links[1]!, locationId: 'Dorfmitte' },
        ]}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(point) => point.id}
      />
    );
    const prefix = 'masterData.locationsWorkspace.coverage';
    fireEvent.change(screen.getByLabelText(`${prefix}.fraction`), { target: { value: 'paper' } });
    fireEvent.change(screen.getByLabelText(`${prefix}.year`), { target: { value: '2027' } });
    fireEvent.click(screen.getByRole('button', { name: `${prefix}.check` }));
    const localitySummary = screen.getByText(`${prefix}.localityTitle`);
    fireEvent.click(localitySummary);
    const localities = within(localitySummary.parentElement ?? localitySummary);
    expect(localities.getByText('Neustadt · Nord')).toBeTruthy();
    expect(localities.getByText('Neustadt · Süd')).toBeTruthy();
    expect(
      localities.getByText(`${prefix}.localityComplete:{"assigned":1,"total":1}`)
    ).toBeTruthy();
    expect(localities.getByText(`${prefix}.localityPartial:{"assigned":0,"total":2}`)).toBeTruthy();
    expect(
      localities.getByText(`${prefix}.localityNoActiveLocations:{"assigned":0,"total":0}`)
    ).toBeTruthy();
    const table = within(
      screen.getByRole('table', { name: 'masterData.collectionLocations.title' })
    );
    expect(table.getByText('Schulstraße')).toBeTruthy();
    expect(table.getByText('Bahnhofstraße')).toBeTruthy();
    expect(table.queryByText('Dorfmitte')).toBeNull();
  });

  it('reports an empty scope without claiming full coverage', () => {
    render(
      <WasteLocationFractionCoverageCheck
        locations={[]}
        fractions={fractions}
        tours={tours}
        links={[]}
        getLocationLabel={(location) => location.id}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
      />
    );
    check();
    expect(screen.getByText(`${prefix}.noActiveLocations`).getAttribute('aria-live')).toBe(
      'polite'
    );
  });
  it.each([
    ['loading', 'masterData.locationsWorkspace.coverage.fractionsLoading'],
    ['error', 'masterData.locationsWorkspace.coverage.fractionsLoadError'],
    ['ready', 'masterData.locationsWorkspace.coverage.fractionsEmpty'],
  ] as const)(
    'shows the %s fraction state without enabling the check',
    (fractionsStatus, message) => {
      render(
        <WasteLocationFractionCoverageCheck
          locations={locations}
          fractions={[]}
          fractionsStatus={fractionsStatus}
          tours={tours}
          links={links}
          onOpenBulkAssignments={vi.fn()}
          onOpenEditLocation={vi.fn()}
          getLocationLabel={(location) => location.id}
        />
      );

      expect(screen.getByText(message)).toBeTruthy();
      expect(
        (
          screen.getByLabelText(
            'masterData.locationsWorkspace.coverage.fraction'
          ) as HTMLSelectElement
        ).disabled
      ).toBe(true);
      expect(
        (
          screen.getByRole('button', {
            name: 'masterData.locationsWorkspace.coverage.check',
          }) as HTMLButtonElement
        ).disabled
      ).toBe(true);
    }
  );

  it.each([
    ['loading', 'masterData.locationsWorkspace.coverage.toursLoading'],
    ['error', 'masterData.locationsWorkspace.coverage.toursLoadError'],
  ] as const)('shows the %s tours state without enabling the check', (toursStatus, message) => {
    render(
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={fractions}
        fractionsStatus="ready"
        toursStatus={toursStatus}
        tours={[]}
        links={links}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(location) => location.id}
      />
    );

    expect(screen.getByText(message)).toBeTruthy();
    expect(
      (
        screen.getByRole('button', {
          name: 'masterData.locationsWorkspace.coverage.check',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });

  it('uses the existing table for the entire check and restores the ordinary rows when ending it', () => {
    const onOpenEditLocation = vi.fn();
    render(
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={fractions}
        tours={tours}
        links={links}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={onOpenEditLocation}
        getLocationLabel={(location) => location.id}
      />
    );
    const match = { name: 'masterData.collectionLocations.title' };
    const tableElement = screen.getByRole('table', match);
    expect(within(tableElement).getByText('Ort covered')).toBeTruthy();

    check();

    expect(screen.getAllByRole('table')).toEqual([tableElement]);
    const table = within(tableElement);
    const city = table.getByRole('button', { name: 'masterData.locationsWorkspace.table.city' });
    expect(table.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'Ort missing',
      'Ort partial',
    ]);
    expect(table.queryByText('Ort covered')).toBeNull();
    expect(table.getByText(`${prefix}.missing`)).toBeTruthy();
    expect(table.getByText(`${prefix}.incomplete`)).toBeTruthy();
    expect(
      table.getByText(`${prefix}.range:{"startDate":"01.07.2027","endDate":"31.12.2027"}`)
    ).toBeTruthy();
    const partial = table.getByRole('row', { name: /Ort partial/ });
    expect(within(partial).getByText('Papiertour erstes Halbjahr')).toBeTruthy();
    expect(within(partial).getByText('01.01.2027 – 30.06.2027')).toBeTruthy();
    fireEvent.click(city);
    expect(city.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    expect(table.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'Ort partial',
      'Ort missing',
    ]);

    fireEvent.click(within(partial).getByRole('button', { name: 'Ort partial' }));
    expect(onOpenEditLocation).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'partial' }),
      expect.objectContaining({
        fractionId: 'paper',
        issues: [expect.objectContaining({ locationId: 'partial' })],
      })
    );

    fireEvent.click(screen.getByRole('button', { name: new RegExp(`${prefix}.allChecked`) }));
    expect(table.getByText('Ort covered')).toBeTruthy();
    expect(table.queryByText('Ort inactive')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${prefix}.endCheck` }));
    expect(screen.getAllByRole('table')).toEqual([tableElement]);
    expect(table.getByText('Ort covered')).toBeTruthy();
    expect(table.queryByText('Ort partial')).toBeNull();
  });

  it('stages different per-row tours, shows validity and refreshes the same check after saving', async () => {
    const onSave = vi.fn();
    const Harness = () => {
      const [currentLinks, setCurrentLinks] = useState(links);
      return (
        <WasteLocationFractionCoverageCheck
          locations={locations}
          fractions={fractions}
          tours={tours}
          links={currentLinks}
          onOpenBulkAssignments={vi.fn()}
          onOpenEditLocation={vi.fn()}
          getLocationLabel={(location) => location.id}
          onSaveCoverageAssignments={async (
            coverage: CoverageAssignment,
            selections: CoverageTourChoices,
            key: string
          ) => {
            onSave(coverage, selections, key);
            setCurrentLinks([
              ...currentLinks,
              ...[...selections].map(([locationId, { id, tourId }]) => ({
                id,
                locationId,
                tourId,
                createdAt: timestamp,
                updatedAt: timestamp,
              })),
            ]);
            return 'saved';
          }}
        />
      );
    };
    render(<Harness />);
    check();

    choose('missing', 'Papiertour erstes Halbjahr');
    const missingRow = screen.getByRole('row', { name: /Ort missing/ });
    expect(within(missingRow).getByText('01.01.2027 – 30.06.2027')).toBeTruthy();
    choose('partial', 'Papiertour ganzjährig');
    const save = screen.getByRole('button', { name: new RegExp(`${prefix}.saveAssignments`) });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(save);

    await waitFor(() => expect(screen.queryByRole('row', { name: /Ort partial/ })).toBeNull());
    expect(screen.getByRole('row', { name: /Ort missing/ })).toBeTruthy();
    const [coverage, selected, contextKey] = onSave.mock.calls[0];
    expect(coverage.fractionId).toBe('paper');
    expect(selected.get('missing').tourId).toBe('partial-paper-tour');
    expect(selected.get('partial').tourId).toBe('covered-paper-tour');
    expect(contextKey).toBe('context');
    expect(screen.getByLabelText<HTMLInputElement>(`${prefix}.year`).value).toBe('2027');
  });

  it('retains staged tours when the check becomes visible and clears them on a context change', () => {
    const workspace = (mode: 'visible' | 'hidden', contextKey: string) => (
      <Activity mode={mode}>
        <WasteLocationFractionCoverageCheck
          locations={locations}
          fractions={fractions}
          tours={tours}
          links={links}
          contextKey={contextKey}
          onOpenBulkAssignments={noop}
          onOpenEditLocation={noop}
          getLocationLabel={(location) => location.id}
          onSaveCoverageAssignments={async () => 'saved'}
        />
      </Activity>
    );
    const saveButton = () =>
      screen.queryByRole('button', { name: new RegExp(`${prefix}.saveAssignment`) });
    const { rerender } = render(workspace('visible', 'context'));
    check();
    choose('missing', 'Papiertour erstes Halbjahr');

    rerender(workspace('hidden', 'context'));
    rerender(workspace('visible', 'context'));

    expect(saveButton()).toBeTruthy();
    rerender(workspace('visible', 'other-context'));
    expect(saveButton()).toBeNull();
  });

  it('keeps remaining staged tours saveable when an updated check resolves a different location', async () => {
    const onSave = vi.fn<NonNullable<CoverageHarnessProps['onSaveCoverageAssignments']>>()
      .mockResolvedValue('saved');
    const workspace = (
      nextLinks: CoverageCheckProps['links'],
      toursStatus?: CoverageCheckProps['toursStatus']
    ) => (
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={fractions}
        tours={tours}
        toursStatus={toursStatus}
        links={nextLinks}
        onOpenBulkAssignments={noop}
        onOpenEditLocation={noop}
        getLocationLabel={(location) => location.id}
        onSaveCoverageAssignments={onSave}
      />
    );
    const { rerender } = render(workspace(links));
    check();
    choose('missing', 'Papiertour erstes Halbjahr');
    choose('partial', 'Papiertour ganzjährig');

    rerender(workspace(links, 'loading'));
    rerender(workspace([...links, { ...links[1], id: 'concurrent-link', locationId: 'missing' }]));

    expect(screen.queryByRole('row', { name: /Ort missing/ })).toBeNull();
    const save = screen.getByRole<HTMLButtonElement>('button', {
      name: new RegExp(`${prefix}.saveAssignment`),
    });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ issues: [expect.objectContaining({ locationId: 'partial' })] }),
      new Map([['partial', expect.objectContaining({ tourId: 'covered-paper-tour' })]]),
      'context'
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: new RegExp(`${prefix}.saveAssignment`) })).toBeNull()
    );
  });

  it('clears stale results when the coverage data reloads', () => {
    const { rerender } = render(
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={fractions}
        fractionsStatus="ready"
        toursStatus="ready"
        tours={tours}
        links={links}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(location) => `Ort ${location.id}`}
      />
    );

    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.fraction'), {
      target: { value: 'paper' },
    });
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.startDate'), {
      target: { value: '2027-01-01' },
    });
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.endDate'), {
      target: { value: '2027-12-31' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'masterData.locationsWorkspace.coverage.check' })
    );

    expect(screen.getByText('Ort missing')).toBeTruthy();

    rerender(
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={fractions}
        fractionsStatus="loading"
        toursStatus="loading"
        tours={[]}
        links={[]}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(location) => `Ort ${location.id}`}
      />
    );

    expect(screen.queryByText('Ort missing')).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: /masterData.locationsWorkspace.coverage.saveAssignments/,
      })
    ).toBeNull();
  });

  it('rejects an end date before the start date without running the check', () => {
    render(
      <WasteLocationFractionCoverageCheck
        locations={locations}
        fractions={fractions}
        tours={tours}
        links={links}
        onOpenBulkAssignments={vi.fn()}
        onOpenEditLocation={vi.fn()}
        getLocationLabel={(location) => location.id}
      />
    );

    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.fraction'), {
      target: { value: 'paper' },
    });
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.startDate'), {
      target: { value: '2027-12-31' },
    });
    fireEvent.change(screen.getByLabelText('masterData.locationsWorkspace.coverage.endDate'), {
      target: { value: '2027-01-01' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'masterData.locationsWorkspace.coverage.check' })
    );

    expect(screen.getByRole('alert').textContent).toBe(
      'masterData.locationsWorkspace.coverage.invalidDateRange'
    );
    expect(screen.queryByText('Ort missing')).toBeNull();
  });
});
