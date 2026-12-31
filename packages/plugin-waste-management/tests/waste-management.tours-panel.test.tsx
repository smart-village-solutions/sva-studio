import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WasteToursPanel } from '../src/waste-management.tours-panel.js';
import { normalizeWasteManagementSearchParams } from '../src/search-params.js';

const navigateMock = vi.fn();
const controllerMock = vi.hoisted(() => ({
  loading: false,
  error: null,
  lastOutcome: 'create-success' as 'create-success' | 'update-success' | null,
  selectedTour: null as { id: string } | null,
  overview: null as null | {
    tours: readonly {
      id: string;
      name: string;
      wasteFractionIds: readonly string[];
      status: 'draft' | 'published' | 'archived';
      createdAt: string;
      updatedAt: string;
      description?: string | null;
      recurrence?: string | null;
      firstDate?: string | null;
      endDate?: string | null;
      customDates?: readonly { date: string; description?: string | null }[] | null;
    }[];
  },
  schedulingOverview: null,
  tourForm: { id: 'tour-form-1' },
  setDialogOpen: vi.fn(),
  setDialogMode: vi.fn(),
  resetTourForm: vi.fn(),
  setTourForm: vi.fn(),
  setLastOutcome: vi.fn(),
  setSelectedTour: vi.fn(),
  onSubmitAssignments: vi.fn().mockResolvedValue(true),
}));

vi.mock('@sva/plugin-sdk', () => ({
  usePluginTranslation: () => (key: string) => key,
}));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
}));

vi.mock('@sva/studio-ui-react', () => ({
  StudioErrorState: ({ children }: { readonly children: React.ReactNode }) => <div>{children}</div>,
  StudioLoadingState: ({ children }: { readonly children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

vi.mock('../src/use-waste-tours-view-model.js', () => ({
  useWasteToursViewModel: () => controllerMock,
}));

vi.mock('../src/waste-management.ui-access.js', () => ({
  captureWasteTourAssignmentWriteAccess: (key: string) =>
    key === 'authorized' ? () => true : null,
}));

vi.mock('../src/waste-management.tours-dialogs-panel.js', () => ({
  WasteToursDialogs: () => <div>dialogs</div>,
}));

vi.mock('../src/waste-management.tours-assignments-page.js', () => ({
  TourAssignmentsPage: ({
    onBack,
    onSubmit,
  }: {
    onBack: () => void;
    onSubmit: (changes: ReadonlyMap<string, boolean>) => Promise<boolean>;
  }) => (
    <>
      <button type="button" onClick={onBack}>
        Return to tour
      </button>
      <button type="button" onClick={() => void onSubmit(new Map([['location-1', true]]))}>
        Save assignments
      </button>
    </>
  ),
}));

vi.mock('../src/waste-management.tours-panel.views.js', () => ({
  WasteToursFormView: () => <div>form</div>,
  WasteToursListView: () => <div>list</div>,
}));

describe('WasteToursPanel', () => {
  afterEach(cleanup);

  beforeEach(() => {
    navigateMock.mockReset();
    controllerMock.setDialogOpen.mockReset();
    controllerMock.setDialogMode.mockReset();
    controllerMock.resetTourForm.mockReset();
    controllerMock.setTourForm.mockReset();
    controllerMock.setLastOutcome.mockReset();
    controllerMock.setSelectedTour.mockReset();
    controllerMock.onSubmitAssignments.mockClear();
    controllerMock.loading = false;
    controllerMock.error = null;
    controllerMock.lastOutcome = 'create-success';
    controllerMock.selectedTour = null;
    controllerMock.overview = null;
    controllerMock.schedulingOverview = null;
    controllerMock.tourForm = { id: 'tour-form-1' };
  });

  it('keeps the creation view open after creating a waste tour', () => {
    controllerMock.selectedTour = { id: 'new-tour' };
    render(
      <WasteToursPanel
        search={{
          tab: 'tours',
          masterDataTab: 'fractions',
          fractionsView: 'list',
          toursView: 'create',
          locationsView: 'list',
          schedulingView: 'list',
          q: 'Bio',
          page: 2,
          pageSize: 25,
          status: 'all',
          shiftContext: 'all',
          fractionsSortBy: 'name',
          fractionsSortDirection: 'asc',
        }}
      />
    );

    expect(screen.getByText('form')).toBeTruthy();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('keeps the edit view open after saving an existing tour', () => {
    controllerMock.lastOutcome = 'update-success';
    controllerMock.overview = {
      tours: [
        {
          id: 'existing-tour',
          name: 'Bio',
          wasteFractionIds: [],
          status: 'draft',
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    render(
      <WasteToursPanel
        search={normalizeWasteManagementSearchParams({
          tab: 'tours',
          toursView: 'edit',
          tourId: 'existing-tour',
        })}
      />
    );
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('returns from assignments to the same tour and preserves list filters', () => {
    controllerMock.lastOutcome = null;
    controllerMock.overview = {
      tours: [
        {
          id: 'existing-tour',
          name: 'Bio',
          wasteFractionIds: [],
          status: 'draft',
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    render(
      <WasteToursPanel
        assignmentContextKey="authorized"
        search={normalizeWasteManagementSearchParams({
          tab: 'tours',
          toursView: 'assignments',
          tourId: 'existing-tour',
          q: 'Bio',
          page: 2,
        })}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Return to tour' }));
    expect(navigateMock).toHaveBeenCalledWith({
      to: '/plugins/waste-management',
      search: expect.objectContaining({
        toursView: 'edit',
        tourId: 'existing-tour',
        q: 'Bio',
        page: 2,
      }),
      replace: true,
    });
  });

  it('saves assignments in place', async () => {
    controllerMock.lastOutcome = null;
    controllerMock.overview = {
      tours: [
        {
          id: 'existing-tour',
          name: 'Bio',
          wasteFractionIds: [],
          status: 'draft',
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    render(
      <WasteToursPanel
        assignmentContextKey="authorized"
        search={normalizeWasteManagementSearchParams({
          tab: 'tours',
          toursView: 'assignments',
          tourId: 'existing-tour',
        })}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save assignments' }));
    await waitFor(() => {
      expect(controllerMock.onSubmitAssignments).toHaveBeenCalledWith(
        'existing-tour',
        new Map([['location-1', true]]),
        expect.any(Function)
      );
    });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('hydrates the edit form from the route tour id after a reload', () => {
    controllerMock.lastOutcome = null;
    controllerMock.overview = {
      tours: [
        {
          id: 'tour-99',
          name: 'Tour 99',
          wasteFractionIds: [],
          status: 'published',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    };
    controllerMock.tourForm = { id: 'stale-form-id' };

    render(
      <WasteToursPanel
        search={{
          tab: 'tours',
          masterDataTab: 'fractions',
          fractionsView: 'list',
          toursView: 'edit',
          locationsView: 'list',
          schedulingView: 'list',
          q: '',
          page: 1,
          pageSize: 25,
          status: 'all',
          shiftContext: 'all',
          fractionsSortBy: 'name',
          fractionsSortDirection: 'asc',
          tourId: 'tour-99',
        }}
      />
    );

    expect(controllerMock.setDialogMode).toHaveBeenCalledWith('edit');
    expect(controllerMock.setSelectedTour).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'tour-99',
      })
    );
    expect(controllerMock.setTourForm).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'tour-99',
        name: 'Tour 99',
      })
    );
  });

  it('hydrates a duplicated tour after opening its create route directly', () => {
    controllerMock.lastOutcome = null;
    controllerMock.overview = {
      tours: [
        {
          id: 'tour-99',
          name: 'Bio Nord',
          wasteFractionIds: ['fraction-bio'],
          recurrence: 'custom',
          customDates: [{ date: '2027-01-05' }],
          status: 'published',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    };

    render(
      <WasteToursPanel
        search={{
          tab: 'tours',
          masterDataTab: 'fractions',
          fractionsView: 'list',
          toursView: 'create',
          locationsView: 'list',
          schedulingView: 'list',
          q: '',
          page: 1,
          pageSize: 25,
          status: 'all',
          shiftContext: 'all',
          fractionsSortBy: 'name',
          fractionsSortDirection: 'asc',
          duplicateFromTourId: 'tour-99',
        }}
      />
    );

    expect(controllerMock.setTourForm).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Bio Nord (Kopie)',
        wasteFractionIds: ['fraction-bio'],
        recurrence: 'custom',
        customDates: [{ date: '2027-01-05' }],
        status: 'draft',
      })
    );
  });

  it('navigates back to the list when an edit route is missing the tour id', () => {
    controllerMock.lastOutcome = null;
    controllerMock.overview = {
      tours: [
        {
          id: 'tour-99',
          name: 'Tour 99',
          wasteFractionIds: [],
          status: 'published',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    };

    render(
      <WasteToursPanel
        search={{
          tab: 'tours',
          masterDataTab: 'fractions',
          fractionsView: 'list',
          toursView: 'edit',
          locationsView: 'list',
          schedulingView: 'list',
          q: '',
          page: 1,
          pageSize: 25,
          status: 'all',
          shiftContext: 'all',
          fractionsSortBy: 'name',
          fractionsSortDirection: 'asc',
          tourId: undefined,
        }}
      />
    );

    expect(navigateMock).toHaveBeenCalledWith({
      to: '/plugins/waste-management',
      search: expect.objectContaining({ toursView: 'list', tourId: undefined }),
      replace: true,
    });
    expect(controllerMock.setDialogMode).not.toHaveBeenCalled();
    expect(controllerMock.setTourForm).not.toHaveBeenCalled();
  });

  it('rehydrates the edit form when the retained form already targets the route tour id', () => {
    controllerMock.lastOutcome = null;
    controllerMock.overview = {
      tours: [
        {
          id: 'tour-99',
          name: 'Tour 99',
          wasteFractionIds: [],
          status: 'published',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    };
    controllerMock.tourForm = { id: 'tour-99' };

    render(
      <WasteToursPanel
        search={{
          tab: 'tours',
          masterDataTab: 'fractions',
          fractionsView: 'list',
          toursView: 'edit',
          locationsView: 'list',
          schedulingView: 'list',
          q: '',
          page: 1,
          pageSize: 25,
          status: 'all',
          shiftContext: 'all',
          fractionsSortBy: 'name',
          fractionsSortDirection: 'asc',
          tourId: 'tour-99',
        }}
      />
    );

    expect(controllerMock.setDialogMode).toHaveBeenCalledWith('edit');
    expect(controllerMock.setTourForm).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'tour-99', name: 'Tour 99' })
    );
  });

  it('navigates back to the list when the route tour id no longer exists', () => {
    controllerMock.lastOutcome = null;
    controllerMock.overview = {
      tours: [
        {
          id: 'tour-99',
          name: 'Tour 99',
          wasteFractionIds: [],
          status: 'published',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    };

    render(
      <WasteToursPanel
        search={{
          tab: 'tours',
          masterDataTab: 'fractions',
          fractionsView: 'list',
          toursView: 'edit',
          locationsView: 'list',
          schedulingView: 'list',
          q: '',
          page: 1,
          pageSize: 25,
          status: 'all',
          shiftContext: 'all',
          fractionsSortBy: 'name',
          fractionsSortDirection: 'asc',
          tourId: 'tour-missing',
        }}
      />
    );

    expect(navigateMock).toHaveBeenCalledWith({
      to: '/plugins/waste-management',
      search: expect.objectContaining({ toursView: 'list', tourId: undefined }),
      replace: true,
    });
    expect(controllerMock.setDialogMode).not.toHaveBeenCalled();
    expect(controllerMock.setTourForm).not.toHaveBeenCalled();
  });
});
