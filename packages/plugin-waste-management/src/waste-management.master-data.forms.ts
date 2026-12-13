import type {
  WasteCityRecord,
  WasteCollectionLocationRecord,
  WasteFractionRecord,
  WasteFractionReminderConfig,
  WasteHouseNumberRecord,
  WasteLocalizedTextRecord,
  WasteRegionRecord,
  WasteStreetRecord,
} from '@sva/waste-management-contracts';

import type {
  CreateWasteManagementCityInput,
  CreateWasteManagementCollectionLocationInput,
  CreateWasteManagementFractionInput,
  CreateWasteManagementHouseNumberInput,
  CreateWasteManagementLocationTourLinksBulkInput,
  CreateWasteManagementRegionInput,
  CreateWasteManagementStreetInput,
  UpdateWasteManagementCityInput,
  UpdateWasteManagementCollectionLocationInput,
  UpdateWasteManagementFractionInput,
  UpdateWasteManagementHouseNumberInput,
  UpdateWasteManagementRegionInput,
  UpdateWasteManagementStreetInput,
} from './waste-management.api.js';
import {
  createDefaultReminderChannels,
  normalizeFractionReminderConfig,
} from './waste-management.master-data.fraction-reminder-config.js';
import {
  compactOptionalString,
  createId,
  normalizeLocalizedTextRecord,
} from './waste-management.master-data.form-helpers.js';
import type { CoverageAssignment } from './waste-management.location-fraction-coverage.js';

export type FractionFormState = {
  readonly id: string;
  readonly name: string;
  readonly pdfShortLabel: string;
  readonly translations: WasteLocalizedTextRecord;
  readonly containerSize: string;
  readonly color: string;
  readonly description: string;
  readonly active: boolean;
  readonly reminderConfig: WasteFractionReminderConfig;
};

export type RegionFormState = { readonly id: string; readonly name: string };
export type CityFormState = {
  readonly id: string;
  readonly name: string;
  readonly postalCode: string;
  readonly regionId: string;
};
export type StreetFormState = {
  readonly id: string;
  readonly name: string;
  readonly cityId: string;
};
export type HouseNumberFormState = {
  readonly id: string;
  readonly number: string;
  readonly streetId: string;
};

export type CollectionLocationFormState = {
  readonly id: string;
  readonly regionId: string;
  readonly cityId: string;
  readonly streetId: string;
  readonly houseNumberId: string;
  readonly active: boolean;
};

export type LocationTourLinkBulkFormState = {
  readonly tourId: string;
  readonly coverageAssignment?: CoverageAssignment;
};
const normalizeFractionShortLabel = (value: string): string => value.trim().toUpperCase();

export const wasteMasterDataFormDefaults = {
  createFraction: (): FractionFormState => ({
    id: createId(),
    name: '',
    pdfShortLabel: '',
    translations: {},
    containerSize: '',
    color: '#4f6d7a',
    description: '',
    active: true,
    reminderConfig: {
      reminderCount: 'none',
      channels: createDefaultReminderChannels(),
    },
  }),
  createRegion: (): RegionFormState => ({ id: createId(), name: '' }),
  createCity: (): CityFormState => ({ id: createId(), name: '', postalCode: '', regionId: '' }),
  createStreet: (): StreetFormState => ({ id: createId(), name: '', cityId: '' }),
  createHouseNumber: (): HouseNumberFormState => ({ id: createId(), number: '', streetId: '' }),
  createCollectionLocation: (): CollectionLocationFormState => ({
    id: createId(),
    regionId: '',
    cityId: '',
    streetId: '',
    houseNumberId: '',
    active: true,
  }),
  createBulkAssignments: (): LocationTourLinkBulkFormState => ({ tourId: '' }),
};

export const wasteMasterDataFormMappers = {
  fractionToForm: (fraction: WasteFractionRecord): FractionFormState => ({
    id: fraction.id,
    name: fraction.name,
    pdfShortLabel: fraction.pdfShortLabel ?? '',
    translations: fraction.translations ?? {},
    containerSize: fraction.containerSize ?? '',
    color: fraction.color,
    description: fraction.description ?? '',
    active: fraction.active,
    reminderConfig: normalizeFractionReminderConfig(fraction.id, fraction.reminderConfig),
  }),
  regionToForm: (region: WasteRegionRecord): RegionFormState => ({
    id: region.id,
    name: region.name,
  }),
  cityToForm: (city: WasteCityRecord): CityFormState => ({
    id: city.id,
    name: city.name,
    postalCode: city.postalCode ?? '',
    regionId: city.regionId ?? '',
  }),
  streetToForm: (street: WasteStreetRecord): StreetFormState => ({
    id: street.id,
    name: street.name,
    cityId: street.cityId,
  }),
  houseNumberToForm: (houseNumber: WasteHouseNumberRecord): HouseNumberFormState => ({
    id: houseNumber.id,
    number: houseNumber.number,
    streetId: houseNumber.streetId,
  }),
  collectionLocationToForm: (
    location: WasteCollectionLocationRecord
  ): CollectionLocationFormState => ({
    id: location.id,
    regionId: location.regionId ?? '',
    cityId: location.cityId,
    streetId: location.streetId ?? '',
    houseNumberId: location.houseNumberId ?? '',
    active: location.active,
  }),
};

const toFractionReminderInput = (
  form: FractionFormState
): Pick<CreateWasteManagementFractionInput, 'reminderConfig'> => ({
  reminderConfig: normalizeFractionReminderConfig(form.id, form.reminderConfig),
});

export const wasteMasterDataInputMappers = {
  toCreateFractionInput: (form: FractionFormState): CreateWasteManagementFractionInput => ({
    id: form.id,
    name: form.name.trim(),
    pdfShortLabel: normalizeFractionShortLabel(form.pdfShortLabel),
    translations: normalizeLocalizedTextRecord(form.translations),
    containerSize: compactOptionalString(form.containerSize),
    color: form.color.trim(),
    description: compactOptionalString(form.description),
    active: form.active,
    ...toFractionReminderInput(form),
  }),
  toUpdateFractionInput: (form: FractionFormState): UpdateWasteManagementFractionInput => ({
    name: form.name.trim(),
    pdfShortLabel: normalizeFractionShortLabel(form.pdfShortLabel),
    translations: normalizeLocalizedTextRecord(form.translations),
    containerSize: compactOptionalString(form.containerSize),
    color: form.color.trim(),
    description: compactOptionalString(form.description),
    active: form.active,
    ...toFractionReminderInput(form),
  }),
  toCreateRegionInput: (form: RegionFormState): CreateWasteManagementRegionInput => ({
    id: form.id,
    name: form.name.trim(),
  }),
  toUpdateRegionInput: (form: RegionFormState): UpdateWasteManagementRegionInput => ({
    name: form.name.trim(),
  }),
  toCreateCityInput: (form: CityFormState): CreateWasteManagementCityInput => ({
    id: form.id,
    name: form.name.trim(),
    postalCode: compactOptionalString(form.postalCode),
    regionId: compactOptionalString(form.regionId),
  }),
  toUpdateCityInput: (form: CityFormState): UpdateWasteManagementCityInput => ({
    name: form.name.trim(),
    postalCode: compactOptionalString(form.postalCode) ?? null,
    regionId: compactOptionalString(form.regionId) ?? null,
  }),
  toCreateStreetInput: (form: StreetFormState): CreateWasteManagementStreetInput => ({
    id: form.id.trim(),
    name: form.name.trim(),
    cityId: form.cityId.trim(),
  }),
  toUpdateStreetInput: (form: StreetFormState): UpdateWasteManagementStreetInput => ({
    name: form.name.trim(),
    cityId: form.cityId.trim(),
  }),
  toCreateHouseNumberInput: (
    form: HouseNumberFormState
  ): CreateWasteManagementHouseNumberInput => ({
    id: form.id.trim(),
    number: form.number.trim(),
    streetId: form.streetId.trim(),
  }),
  toUpdateHouseNumberInput: (
    form: HouseNumberFormState
  ): UpdateWasteManagementHouseNumberInput => ({
    number: form.number.trim(),
    streetId: form.streetId.trim(),
  }),
  toCreateCollectionLocationInput: (
    form: CollectionLocationFormState
  ): CreateWasteManagementCollectionLocationInput => ({
    id: form.id,
    regionId: compactOptionalString(form.regionId),
    cityId: form.cityId,
    streetId: compactOptionalString(form.streetId),
    houseNumberId: compactOptionalString(form.houseNumberId),
    active: form.active,
  }),
  toUpdateCollectionLocationInput: (
    form: CollectionLocationFormState
  ): UpdateWasteManagementCollectionLocationInput => ({
    regionId: compactOptionalString(form.regionId),
    cityId: form.cityId,
    streetId: compactOptionalString(form.streetId),
    houseNumberId: compactOptionalString(form.houseNumberId),
    active: form.active,
  }),
  toCreateLocationTourLinksBulkInput: (
    form: LocationTourLinkBulkFormState,
    locationIds: readonly string[]
  ): CreateWasteManagementLocationTourLinksBulkInput => ({
    locationIds,
    tourId: form.tourId,
  }),
  resolveSingleSelectValue: (form: HTMLFormElement, fieldName: string): string => {
    const field = form.elements.namedItem(fieldName);
    const values =
      field instanceof HTMLSelectElement
        ? Array.from(field.options)
            .map((option) => option.value.trim())
            .filter(Boolean)
        : [];
    return values.length === 1 ? (values[0] ?? '') : '';
  },
};
