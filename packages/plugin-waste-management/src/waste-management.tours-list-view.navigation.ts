import type { WastePageSize } from './pagination-search-params.js';
import type { WasteTourRecord } from '@sva/waste-management-contracts';
import { useNavigate } from '@tanstack/react-router';

import type { WasteManagementSearchParams } from './search-params.js';
import { useWasteToursViewModel } from './use-waste-tours-view-model.js';
import { toWasteFractionEditSearch } from './waste-management.cross-link.navigation.js';
import {
  createDefaultTourForm,
  mapTourToDuplicateForm,
  mapTourWithPickupDatesToForm,
} from './waste-management.tours.shared.js';

type WasteViewModel = ReturnType<typeof useWasteToursViewModel>;

export const toCreateTourSearch = (
  search: WasteManagementSearchParams
): WasteManagementSearchParams => ({
  ...search,
  toursView: 'create',
  tourId: undefined,
  duplicateFromTourId: undefined,
});

export const toEditTourSearch = (
  search: WasteManagementSearchParams,
  tourId: string
): WasteManagementSearchParams => ({
  ...search,
  toursView: 'edit',
  tourId,
  duplicateFromTourId: undefined,
});

export const toTourAssignmentsSearch = (
  search: WasteManagementSearchParams,
  tourId: string
): WasteManagementSearchParams => ({
  ...search,
  tab: 'tours',
  toursView: 'assignments',
  tourId,
  duplicateFromTourId: undefined,
});

export const toToursListSearch = (
  search: WasteManagementSearchParams
): WasteManagementSearchParams => ({
  ...search,
  tab: 'tours',
  toursView: 'list',
  tourId: undefined,
  duplicateFromTourId: undefined,
});

const toDuplicateTourSearch = (
  search: WasteManagementSearchParams,
  duplicateFromTourId: string
): WasteManagementSearchParams => ({
  ...search,
  toursView: 'create',
  tourId: undefined,
  duplicateFromTourId,
});

export const toToursPageSearch = (
  search: WasteManagementSearchParams,
  page: number
): WasteManagementSearchParams => ({
  ...search,
  page,
});

export const toToursPageSizeSearch = (
  search: WasteManagementSearchParams,
  pageSize: WastePageSize
): WasteManagementSearchParams => ({
  ...search,
  page: 1,
  pageSize,
});

export const toToursQuerySearch = (
  search: WasteManagementSearchParams,
  q: string
): WasteManagementSearchParams => ({
  ...search,
  q,
  page: 1,
});

export const toToursStatusSearch = (
  search: WasteManagementSearchParams,
  status: WasteManagementSearchParams['tourStatus']
): WasteManagementSearchParams => ({
  ...search,
  tourStatus: status,
  page: 1,
});

export const toToursFiltersSearch = (
  search: WasteManagementSearchParams,
  q: string,
  status: WasteManagementSearchParams['tourStatus'],
  tourValidityPeriod: WasteManagementSearchParams['tourValidityPeriod'],
  tourWasteFractionId: WasteManagementSearchParams['tourWasteFractionId'],
  firstDateFrom: WasteManagementSearchParams['firstDateFrom'],
  firstDateTo: WasteManagementSearchParams['firstDateTo'],
  endDateFrom: WasteManagementSearchParams['endDateFrom'],
  endDateTo: WasteManagementSearchParams['endDateTo'],
  tourReview?: WasteManagementSearchParams['tourReview']
): WasteManagementSearchParams => ({
  ...search,
  q,
  tourStatus: status,
  tourValidityPeriod,
  tourWasteFractionId,
  firstDateFrom,
  firstDateTo,
  endDateFrom,
  endDateTo,
  tourReview,
  page: 1,
});

const resetToursFormState = (controller: WasteViewModel) => {
  controller.setMessage(null);
  controller.setLastOutcome(null);
};

type Navigate = ReturnType<typeof useNavigate>;

const createToursFormNavigation = (
  controller: WasteViewModel,
  search: WasteManagementSearchParams,
  navigate: Navigate
) => ({
  openCreate: () => {
    controller.setDialogMode('create');
    resetToursFormState(controller);
    controller.setTourForm(createDefaultTourForm());
    controller.setSelectedTour(null);
    void navigate({ to: '/plugins/waste-management', search: toCreateTourSearch(search) });
  },
  openEdit: (tour: WasteTourRecord) => {
    controller.setDialogMode('edit');
    resetToursFormState(controller);
    controller.setSelectedTour(tour);
    controller.setTourForm(
      mapTourWithPickupDatesToForm(
        tour,
        controller.schedulingOverview?.locationTourPickupDates ?? []
      )
    );
    void navigate({ to: '/plugins/waste-management', search: toEditTourSearch(search, tour.id) });
  },
  toDuplicate: (tour: WasteTourRecord) => {
    controller.setDialogMode('create');
    resetToursFormState(controller);
    controller.setSelectedTour(null);
    controller.setTourForm(mapTourToDuplicateForm(tour));
    void navigate({
      to: '/plugins/waste-management',
      search: toDuplicateTourSearch(search, tour.id),
    });
  },
});

const createToursPagingNavigation = (search: WasteManagementSearchParams, navigate: Navigate) => ({
  setPage: (page: number) =>
    void navigate({ to: '/plugins/waste-management', search: toToursPageSearch(search, page) }),
  syncPage: (page: number) =>
    void navigate({
      to: '/plugins/waste-management',
      search: toToursPageSearch(search, page),
      replace: true,
    }),
  setPageSize: (pageSize: WastePageSize) =>
    void navigate({
      to: '/plugins/waste-management',
      search: toToursPageSizeSearch(search, pageSize),
    }),
  setQuery: (q: string) =>
    void navigate({ to: '/plugins/waste-management', search: toToursQuerySearch(search, q) }),
  setStatus: (status: WasteManagementSearchParams['tourStatus']) =>
    void navigate({
      to: '/plugins/waste-management',
      search: toToursStatusSearch(search, status),
    }),
});

export const useWasteToursListNavigation = (
  controller: WasteViewModel,
  search: WasteManagementSearchParams
) => {
  const navigate = useNavigate();

  return {
    ...createToursFormNavigation(controller, search, navigate),
    ...createToursPagingNavigation(search, navigate),
    openAssignments: (tour: WasteTourRecord) =>
      void navigate({
        to: '/plugins/waste-management',
        search: toTourAssignmentsSearch(search, tour.id),
      }),
    openEditFraction: (wasteFractionId: string) => {
      void navigate({
        to: '/plugins/waste-management',
        search: toWasteFractionEditSearch(search, wasteFractionId),
      });
    },
    setFilters: (
      q: string,
      status: WasteManagementSearchParams['tourStatus'],
      tourValidityPeriod: WasteManagementSearchParams['tourValidityPeriod'],
      tourWasteFractionId: WasteManagementSearchParams['tourWasteFractionId'],
      firstDateFrom: WasteManagementSearchParams['firstDateFrom'],
      firstDateTo: WasteManagementSearchParams['firstDateTo'],
      endDateFrom: WasteManagementSearchParams['endDateFrom'],
      endDateTo: WasteManagementSearchParams['endDateTo'],
      tourReview?: WasteManagementSearchParams['tourReview']
    ) => {
      void navigate({
        to: '/plugins/waste-management',
        search: toToursFiltersSearch(
          search,
          q,
          status,
          tourValidityPeriod,
          tourWasteFractionId,
          firstDateFrom,
          firstDateTo,
          endDateFrom,
          endDateTo,
          tourReview
        ),
      });
    },
  };
};
