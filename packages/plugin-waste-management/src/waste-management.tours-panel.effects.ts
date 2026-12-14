import { useEffect, useRef } from 'react';
import type { WasteTourRecord } from '@sva/waste-management-contracts';
import { useNavigate } from '@tanstack/react-router';

import {
  mapTourToDuplicateForm,
  mapTourWithPickupDatesToForm,
} from './waste-management.tours.shared.js';
import type { WasteManagementSearchParams } from './search-params.js';
import type { WasteManagementSchedulingOverview } from './waste-management.api.js';
import { toEditTourSearch } from './waste-management.tours-list-view.navigation.js';

type WasteViewModel = {
  readonly lastOutcome: 'create-success' | 'update-success' | null;
  readonly overview: { readonly tours: readonly WasteTourRecord[] } | null;
  readonly schedulingOverview: WasteManagementSchedulingOverview | null;
  readonly schedulingLoadState: 'loading' | 'ready' | 'error';
  readonly tourForm: { readonly id: string };
  readonly selectedTour: WasteTourRecord | null;
  readonly setDialogOpen: (open: boolean) => void;
  readonly setDialogMode: (mode: 'create' | 'edit') => void;
  readonly resetTourForm: () => void;
  readonly setTourForm: (form: ReturnType<typeof mapTourWithPickupDatesToForm>) => void;
  readonly setLastOutcome: (outcome: 'create-success' | 'update-success' | null) => void;
  readonly setSelectedTour: (tour: WasteTourRecord | null) => void;
};

const useLatestRef = <T>(value: T) => {
  const ref = useRef(value);

  useEffect(() => {
    ref.current = value;
  }, [value]);

  return ref;
};

const navigateToToursList = (
  navigate: ReturnType<typeof useNavigate>,
  search: WasteManagementSearchParams
): void => {
  void navigate({
    to: '/plugins/waste-management',
    search: { ...search, toursView: 'list', tourId: undefined },
    replace: true,
  });
};

export const useWasteToursSuccessRedirect = ({
  controller,
  navigate,
  search,
}: {
  readonly controller: WasteViewModel;
  readonly navigate: ReturnType<typeof useNavigate>;
  readonly search: WasteManagementSearchParams;
}) => {
  const latestSearchRef = useLatestRef(search);
  const createdTourId =
    search.toursView === 'create' && controller.lastOutcome === 'create-success'
      ? controller.selectedTour?.id
      : undefined;

  useEffect(() => {
    if (!createdTourId) return;
    void navigate({
      to: '/plugins/waste-management',
      search: toEditTourSearch(latestSearchRef.current, createdTourId),
      replace: true,
    });
  }, [createdTourId, latestSearchRef, navigate]);
};

export const useWasteToursEditRouteHydration = ({
  controller,
  navigate,
  search,
}: {
  readonly controller: WasteViewModel;
  readonly navigate: ReturnType<typeof useNavigate>;
  readonly search: WasteManagementSearchParams;
}) => {
  const hydratedTourIdRef = useRef<string | null>(null);
  const latestSearchRef = useLatestRef(search);
  const latestControllerRef = useLatestRef({
    setDialogMode: controller.setDialogMode,
    setTourForm: controller.setTourForm,
    setSelectedTour: controller.setSelectedTour,
  });
  useEffect(() => {
    if (search.toursView !== 'edit') {
      hydratedTourIdRef.current = null;
      return;
    }

    if (!search.tourId) {
      navigateToToursList(navigate, latestSearchRef.current);
      return;
    }

    if (!controller.overview || controller.schedulingLoadState === 'loading') {
      return;
    }

    const routeTour = controller.overview?.tours.find((tour) => tour.id === search.tourId);

    if (!routeTour) {
      navigateToToursList(navigate, latestSearchRef.current);
      return;
    }

    const latestController = latestControllerRef.current;
    latestController.setDialogMode('edit');
    latestController.setSelectedTour(routeTour);

    if (hydratedTourIdRef.current === routeTour.id) {
      return;
    }

    latestController.setTourForm(
      mapTourWithPickupDatesToForm(
        routeTour,
        controller.schedulingOverview?.locationTourPickupDates ?? []
      )
    );
    hydratedTourIdRef.current = routeTour.id;
    controller.setLastOutcome(null);
  }, [
    controller.overview,
    controller.schedulingLoadState,
    controller.schedulingOverview,
    controller.setLastOutcome,
    latestControllerRef,
    latestSearchRef,
    navigate,
    search.tourId,
    search.toursView,
  ]);
};

export const useWasteToursCreateRouteHydration = ({
  controller,
  search,
}: {
  readonly controller: WasteViewModel;
  readonly search: WasteManagementSearchParams;
}) => {
  const hydratedSourceIdRef = useRef<string | null>(null);
  const latestControllerRef = useLatestRef(controller);

  useEffect(() => {
    if (search.toursView !== 'create' || search.duplicateFromTourId) return;
    const latestController = latestControllerRef.current;
    if (latestController.lastOutcome === 'create-success') return;
    latestController.setDialogMode('create');
    latestController.setSelectedTour(null);
    latestController.resetTourForm();
  }, [latestControllerRef, search.duplicateFromTourId, search.toursView]);

  useEffect(() => {
    if (search.toursView !== 'create' || !search.duplicateFromTourId) {
      hydratedSourceIdRef.current = null;
      return;
    }
    if (!controller.overview || hydratedSourceIdRef.current === search.duplicateFromTourId) {
      return;
    }

    const sourceTour = controller.overview.tours.find(
      (tour) => tour.id === search.duplicateFromTourId
    );
    if (!sourceTour) return;

    const latestController = latestControllerRef.current;
    latestController.setDialogMode('create');
    latestController.setSelectedTour(null);
    latestController.setTourForm(mapTourToDuplicateForm(sourceTour));
    hydratedSourceIdRef.current = sourceTour.id;
  }, [controller.overview, latestControllerRef, search.duplicateFromTourId, search.toursView]);
};
