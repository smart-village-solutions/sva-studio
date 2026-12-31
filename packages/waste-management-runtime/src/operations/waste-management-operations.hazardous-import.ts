import { createHash, randomUUID } from 'node:crypto';

import { compareUtf16CodeUnits } from '@sva/core';
import {
  parseWasteHazardousImport,
  wasteManagementOperationsContract,
  wasteLocationTourPickupDateImportDefaults,
  type WasteHazardousImportLocation,
  type WasteHazardousImportOptions,
  type WasteHazardousImportPreview,
  type WasteHazardousImportRow,
} from '@sva/waste-management-contracts';

import type { WasteMasterDataRepository } from '../repositories/master-data.contract.js';
import { defaultReadBinarySource, withWasteClient } from './waste-management-operations.shared.js';
import type { WasteOperationRuntimeDeps } from './waste-management-operations.types.js';

type Repository = Pick<
  WasteMasterDataRepository,
  | 'listWasteTours'
  | 'listWasteCollectionLocations'
  | 'listWasteCities'
  | 'listWasteRegions'
  | 'listWasteStreets'
  | 'listWasteHouseNumbers'
  | 'listWasteLocationTourPickupDates'
  | 'listWasteTourAssignments'
  | 'listWasteLocationTourLinksByTourId'
>;
type ImportRow = WasteHazardousImportPreview['rows'][number];

const normalize = (value: string) => value.normalize('NFC').trim().toLocaleLowerCase('de-DE');
const normalizePlace = (value: string) => normalize(value.replace(/\s*\(\d{5}\)\s*$/, ''));
const stopKey = (date: string, note: string | null, locationId: string) =>
  JSON.stringify([date, note, locationId]);

const loadLocations = async (repository: Repository) => {
  // The repository uses one PostgreSQL connection for both preview and execution.
  const records = await repository.listWasteCollectionLocations();
  const cities = await repository.listWasteCities();
  const regions = await repository.listWasteRegions();
  const streets = await repository.listWasteStreets();
  const houseNumbers = await repository.listWasteHouseNumbers();
  const citiesById = new Map(cities.map((city) => [city.id, city]));
  const regionsById = new Map(regions.map((region) => [region.id, region.name]));
  const streetsById = new Map(streets.map((street) => [street.id, street.name]));
  const houseNumbersById = new Map(
    houseNumbers.map((houseNumber) => [houseNumber.id, houseNumber.number])
  );
  return records.flatMap((record): WasteHazardousImportLocation[] => {
    const city = citiesById.get(record.cityId);
    if (!city) return [];
    const street = streetsById.get(record.streetId ?? '');
    const houseNumber = houseNumbersById.get(record.houseNumberId ?? '');
    return [
      {
        id: record.id,
        city: city.name,
        postalCode: city.postalCode ?? /\((\d{5})\)$/.exec(city.name)?.[1],
        region: regionsById.get(record.regionId ?? city.regionId ?? ''),
        street,
        houseNumber,
        cityWide:
          record.active &&
          (!record.streetId ||
            street === wasteLocationTourPickupDateImportDefaults.allStreetsName) &&
          (!record.houseNumberId ||
            houseNumber === wasteLocationTourPickupDateImportDefaults.allHouseNumbersName),
      },
    ];
  });
};

const resolveLocation = (
  row: WasteHazardousImportRow,
  locationsByCity: ReadonlyMap<string, readonly WasteHazardousImportLocation[]>,
  locationsById: ReadonlyMap<string, WasteHazardousImportLocation>,
  selectedId: string | undefined
) => {
  if (selectedId) return locationsById.get(selectedId)?.id;
  const postalCode = row.postalCode ?? /\((\d{5})\)$/.exec(row.city)?.[1];
  const matches = (locationsByCity.get(normalizePlace(row.city)) ?? []).filter(
    (location) =>
      (!row.region || normalize(location.region ?? '') === normalize(row.region)) &&
      (!postalCode || location.postalCode === postalCode)
  );
  return matches.length === 1 ? matches[0].id : undefined;
};

export const planWasteHazardousImport = async (
  repository: Repository,
  source: Uint8Array,
  options: WasteHazardousImportOptions = {}
) => {
  const parsed = parseWasteHazardousImport(source);
  const tours = (await repository.listWasteTours())
    .filter(
      (tour) =>
        tour.status === 'draft' &&
        (tour.recurrence == null || tour.recurrence === 'custom') &&
        !tour.customRecurrenceId &&
        !tour.customDates?.length
    )
    .map(({ id, name }) => ({ id, name }));
  const preview: WasteHazardousImportPreview = {
    profileId: wasteManagementOperationsContract.importProfileIds.hazardousCollectionDates,
    tours,
    ...parsed,
    locations: [],
    added: 0,
    removed: [],
    unchanged: 0,
  };
  if (!options.tourId || !parsed.year || parsed.errors.length > 0) return { preview };
  const tour = tours.find(({ id }) => id === options.tourId);
  if (!tour) return { preview: { ...preview, errors: [{ line: 0, code: 'tour' as const }] } };

  const year = parsed.year;
  const withinYear = (item: { pickupDate: string }) => item.pickupDate.startsWith(year);
  const legacy = await repository.listWasteLocationTourPickupDates({ tourId: tour.id });
  if (legacy.some(withinYear)) {
    return { preview: { ...preview, errors: [{ line: 0, code: 'legacy' as const }] } };
  }
  const locations = await loadLocations(repository);
  const existingAssignments = await repository.listWasteTourAssignments({ tourId: tour.id });
  const links = await repository.listWasteLocationTourLinksByTourId(tour.id);
  const eligible = locations
    .filter((location) => location.cityWide)
    .sort(
      (left, right) => left.city.localeCompare(right.city, 'de') || left.id.localeCompare(right.id)
    );
  const eligibleById = new Map(eligible.map((location) => [location.id, location]));
  const eligibleByCity = new Map<string, WasteHazardousImportLocation[]>();
  for (const location of eligible) {
    const key = normalizePlace(location.city);
    const matches = eligibleByCity.get(key);
    if (matches) matches.push(location);
    else eligibleByCity.set(key, [location]);
  }
  const rows = parsed.rows.map((row): ImportRow => ({
    ...row,
    locationId: resolveLocation(row, eligibleByCity, eligibleById, options.locations?.[row.line]),
  }));
  const assignments = existingAssignments
    .filter(withinYear)
    .sort((a, b) => a.id.localeCompare(b.id));
  const referenced = new Set(assignments.flatMap((assignment) => assignment.locationIds));
  const visibleLocations = [
    ...eligible,
    ...locations.filter((location) => !location.cityWide && referenced.has(location.id)),
  ];
  if (rows.some((row) => !row.locationId))
    return { preview: { ...preview, rows, locations: visibleLocations } };

  const existingByKey = new Map<string, (typeof assignments)[number]>();
  for (const entry of assignments) {
    if (entry.locationIds.length === 1) {
      existingByKey.set(stopKey(entry.pickupDate, entry.note, entry.locationIds[0]), entry);
    }
  }
  const seen = new Set<string>();
  const retained = new Set<string>();
  const added: { row: ImportRow; locationId: string }[] = [];
  const duplicateErrors: WasteHazardousImportPreview['errors'][number][] = [];
  const diffRows = rows.map((row) => {
    const locationId = row.locationId;
    if (!locationId) return row;
    const key = stopKey(row.date, row.note, locationId);
    if (seen.has(key)) duplicateErrors.push({ line: row.line, code: 'duplicate' });
    seen.add(key);
    const current = existingByKey.get(key);
    if (current) retained.add(current.id);
    else added.push({ row, locationId });
    return { ...row, added: !current };
  });
  const removed = assignments
    .filter((entry) => !retained.has(entry.id))
    .map((entry) => ({
      id: entry.id,
      date: entry.pickupDate,
      note: entry.note,
      locationIds: [...entry.locationIds].sort(compareUtf16CodeUnits),
    }));
  const linked = new Set(links.map((link) => link.locationId));
  const newLinks = [
    ...new Set(
      rows.flatMap((row) => (row.locationId && !linked.has(row.locationId) ? [row.locationId] : []))
    ),
  ].sort(compareUtf16CodeUnits);
  const selectedLocations = [...new Set(rows.map((row) => row.locationId ?? ''))]
    .sort(compareUtf16CodeUnits)
    .map((id) => eligibleById.get(id));
  const fingerprint =
    duplicateErrors.length === 0
      ? createHash('sha256')
          .update(
            JSON.stringify([
              tour,
              diffRows,
              removed,
              [...retained].sort(compareUtf16CodeUnits),
              newLinks,
              selectedLocations,
            ])
          )
          .digest('hex')
      : undefined;
  return {
    preview: {
      ...preview,
      rows: diffRows,
      locations: visibleLocations,
      errors: duplicateErrors,
      added: added.length,
      removed,
      unchanged: retained.size,
      fingerprint,
    },
    changes: { tourId: tour.id, added, removed, newLinks },
  };
};

export const importWasteHazardousCsv = async (
  deps: WasteOperationRuntimeDeps,
  instanceId: string,
  blobRef: string,
  options: WasteHazardousImportOptions
) => {
  const source = deps.readBinarySource
    ? await deps.readBinarySource(blobRef)
    : await defaultReadBinarySource(blobRef, instanceId, deps.readPluginOperationInput);
  return withWasteClient(deps, instanceId, async ({ client, repository }) => {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    try {
      if (!options.tourId || !options.fingerprint)
        throw new Error('waste_hazardous_preview_required');
      await repository.lockWasteToursByIds([options.tourId]);
      const { preview, changes } = await planWasteHazardousImport(repository, source, options);
      if (!changes || preview.fingerprint !== options.fingerprint)
        throw new Error('waste_hazardous_preview_stale');
      for (const { id } of changes.removed) await repository.deleteWasteTourAssignment(id);
      for (const locationId of changes.newLinks) {
        await repository.upsertWasteLocationTourLink({
          id: randomUUID(),
          tourId: changes.tourId,
          locationId,
        });
      }
      for (const { row, locationId } of changes.added) {
        await repository.upsertWasteTourAssignment({
          id: randomUUID(),
          tourId: changes.tourId,
          pickupDate: row.date,
          note: row.note,
          locationIds: [locationId],
        });
      }
      await client.query('COMMIT');
      return { rowCount: preview.rows.length, createdAssignments: changes.added.length };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
};
