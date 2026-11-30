import type { WasteTourRecord } from './waste-management/master-data-tours.js';
import {
  WasteAnnualTourTransferError,
  type WasteAnnualTourTransferCreateInput,
  type WasteAnnualTourTransferReplacementDate,
  type WasteAnnualTourTransferSource,
} from './waste-management-annual-tour-transfer.contract.js';
import {
  isWasteAnnualDateInYear,
  wasteAnnualYearOf,
} from './waste-management-annual-tour-transfer.dates.js';
import { findWasteAnnualTourReplacementResourceIds } from './waste-management-annual-tour-transfer.mapping.js';
import { wasteAnnualRelationshipsFor } from './waste-management-annual-tour-transfer.relationships.js';
import { wasteAnnualIntervalForTour } from './waste-management-annual-tour-transfer.shift-cadence.js';

type ReplacementResourceInput = Parameters<typeof findWasteAnnualTourReplacementResourceIds>[0];

export const buildValidatedWasteAnnualFirstTargetDateMap = (input: {
  readonly firstTargetDates: WasteAnnualTourTransferCreateInput['firstTargetDates'];
  readonly relevantTours: readonly WasteTourRecord[];
  readonly targetYear: number;
  readonly allowObsoleteFirstTargetDates?: boolean;
}): ReadonlyMap<string, string> => {
  const dates = new Map<string, string>();
  const tours = new Map(input.relevantTours.map((tour) => [tour.id, tour]));
  for (const item of input.firstTargetDates ?? []) {
    const tour = tours.get(item.sourceTourId);
    const obsolete = !tour || wasteAnnualIntervalForTour(tour) === null;
    if (obsolete && input.allowObsoleteFirstTargetDates) continue;
    if (
      dates.has(item.sourceTourId) ||
      obsolete ||
      !isWasteAnnualDateInYear(item.firstDate, input.targetYear)
    ) {
      throw new WasteAnnualTourTransferError('first_target_date_invalid');
    }
    dates.set(item.sourceTourId, item.firstDate);
  }
  return dates;
};

export const findWasteAnnualTourReplacementResources = (
  input: ReplacementResourceInput
): readonly Readonly<{ sourceResourceId: string; targetYear: number }>[] => {
  const resourceIds = findWasteAnnualTourReplacementResourceIds(input);
  const shifts = wasteAnnualRelationshipsFor(input.source.tourDateShifts, input.tour.id);
  return resourceIds.map((sourceResourceId) => {
    const actualShift = shifts.find((shift) => `${shift.id}:actual` === sourceResourceId);
    const sourceDateYear = actualShift?.actualDate
      ? wasteAnnualYearOf(actualShift.actualDate)
      : null;
    return {
      sourceResourceId,
      targetYear:
        input.targetYear + (sourceDateYear === null ? 0 : sourceDateYear - input.sourceYear),
    };
  });
};

export const wasteAnnualReplacementTargetYearsFor = (
  input: ReplacementResourceInput,
  resourceIds: readonly string[]
): Readonly<Record<string, number>> => {
  const requestedIds = new Set(resourceIds);
  return Object.fromEntries(
    findWasteAnnualTourReplacementResources(input)
      .filter((resource) => requestedIds.has(resource.sourceResourceId))
      .map((resource) => [resource.sourceResourceId, resource.targetYear] as const)
  );
};

export const buildValidatedWasteAnnualReplacementMap = (input: {
  readonly instanceId: string;
  readonly sourceYear: number;
  readonly targetYear: number;
  readonly source: WasteAnnualTourTransferSource;
  readonly relevantTours: readonly WasteTourRecord[];
  readonly replacementDates: readonly WasteAnnualTourTransferReplacementDate[];
  readonly allowObsoleteReplacementDates?: boolean;
  readonly sourceForTour?: (tour: WasteTourRecord) => WasteAnnualTourTransferSource;
}): ReadonlyMap<string, string> => {
  if (input.replacementDates.length === 0) return new Map();
  const allowedResources = new Map(
    input.relevantTours
      .flatMap((tour) =>
        findWasteAnnualTourReplacementResources({
          instanceId: input.instanceId,
          sourceYear: input.sourceYear,
          targetYear: input.targetYear,
          source: input.sourceForTour?.(tour) ?? input.source,
          tour,
        })
      )
      .map((resource) => [resource.sourceResourceId, resource.targetYear] as const)
  );
  const submittedResourceIds = new Set(input.replacementDates.map((item) => item.sourceResourceId));
  if (submittedResourceIds.size !== input.replacementDates.length) {
    throw new WasteAnnualTourTransferError('replacement_date_invalid');
  }
  const invalidReplacement = input.replacementDates.find((replacement) => {
    const targetYear = allowedResources.get(replacement.sourceResourceId);
    return (
      (targetYear === undefined && !input.allowObsoleteReplacementDates) ||
      (targetYear !== undefined && !isWasteAnnualDateInYear(replacement.targetDate, targetYear))
    );
  });
  if (invalidReplacement) {
    const expectedYear = allowedResources.get(invalidReplacement.sourceResourceId);
    throw new WasteAnnualTourTransferError(
      'replacement_date_invalid',
      expectedYear === undefined
        ? undefined
        : { sourceResourceId: invalidReplacement.sourceResourceId, expectedYear }
    );
  }
  return new Map(
    input.replacementDates
      .filter((item) => allowedResources.has(item.sourceResourceId))
      .map((item) => [item.sourceResourceId, item.targetDate] as const)
  );
};
