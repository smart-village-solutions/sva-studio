import { parsePoint, type StoredCoordinates } from './tour-coordinates.js';

export type TourCategory = Readonly<{
  id: string;
  name: string | null;
  active: boolean;
  editable: boolean;
}>;

export const hasEditableCategorySnapshot = (categories: readonly TourCategory[]) =>
  categories.every(
    ({ active, editable }) => typeof active === 'boolean' && typeof editable === 'boolean'
  );

export const tourAddressFields = ['street', 'addition', 'zip', 'city', 'kind'] as const;
export type TourAddress = Readonly<
  { id: string | null; geoLocation: StoredCoordinates | null } & Record<
    (typeof tourAddressFields)[number],
    string | null
  >
>;

export const tourContactFields = ['firstName', 'lastName', 'email', 'phone', 'fax'] as const;
type TourContact = Readonly<Record<(typeof tourContactFields)[number], string | null>>;

export type TourImage = Readonly<{
  id: string | null;
  contentType: string | null;
  captionText: string | null;
  copyright: string | null;
  sourceUrl: Readonly<{ url: string | null; description: string | null }> | null;
}>;

export type TourMetadata = {
  categories?: readonly TourCategory[];
  addresses?: readonly TourAddress[];
  contact?: TourContact | null;
  operatingCompany?: Readonly<{ name: string | null }> | null;
  tourImage?: TourImage | null;
};

const fieldChange = (form: FormData, key: string, initial: string | null | undefined) => {
  const submitted = form.get(key);
  if (typeof submitted !== 'string' || submitted === (initial ?? '')) return undefined;
  return submitted.trim() || null;
};

const fieldChanges = <Field extends string>(
  form: FormData,
  prefix: string,
  fields: readonly Field[],
  initial?: Partial<Record<Field, string | null>> | null
) => {
  const result: Partial<Record<Field, string | null>> = {};
  for (const field of fields) {
    const changed = fieldChange(form, `${prefix}${field}`, initial?.[field]);
    if (changed !== undefined) result[field] = changed;
  }
  return result;
};

const categoryChanges = (form: FormData, categories?: readonly TourCategory[]) => {
  if (!categories || !hasEditableCategorySnapshot(categories) || !form.has('editableCategories'))
    return undefined;
  const previous = new Set(categories.filter(({ editable }) => editable).map(({ id }) => id));
  const next = new Set(
    form.getAll('category').filter((id): id is string => typeof id === 'string')
  );
  if (next.size === previous.size && Array.from(next).every((id) => previous.has(id)))
    return undefined;
  return Array.from(next, (id) => ({ id }));
};

const addressChanges = (form: FormData, index: number, initial?: TourAddress) => {
  const prefix = `address-${index}-`;
  const fields = fieldChanges(form, prefix, tourAddressFields, initial);
  const oldLatitude = String(initial?.geoLocation?.latitude ?? '');
  const oldLongitude = String(initial?.geoLocation?.longitude ?? '');
  const latitude = fieldChange(form, `${prefix}latitude`, oldLatitude);
  const longitude = fieldChange(form, `${prefix}longitude`, oldLongitude);
  const coordinatesChanged = latitude !== undefined || longitude !== undefined;
  const nextLatitude = latitude === undefined ? oldLatitude : (latitude ?? '');
  const nextLongitude = longitude === undefined ? oldLongitude : (longitude ?? '');
  if (!coordinatesChanged && Object.keys(fields).length === 0) return undefined;
  return {
    ...(initial?.id ? { id: initial.id } : {}),
    ...fields,
    ...(coordinatesChanged
      ? {
          geoLocation:
            nextLatitude || nextLongitude ? parsePoint(nextLatitude, nextLongitude) : null,
        }
      : {}),
  };
};

const tourAddressChanges = (form: FormData, addresses?: readonly TourAddress[]) => {
  if (!addresses) return undefined;
  if (form.has('clearAddresses')) return [];
  const changes = addresses
    .map((address, index) => (address.id ? addressChanges(form, index, address) : undefined))
    .filter((address) => address !== undefined);
  const addition = addressChanges(form, addresses.length);
  if (addition) changes.push(addition);
  return changes.length > 0 ? changes : undefined;
};

export const imageChanges = (form: FormData, image: TourMetadata['tourImage'], prefix = '') => {
  if (image === undefined) return undefined;
  if (form.has(`${prefix}clearTourImage`)) return image === null ? undefined : null;
  const previousUrl = image?.sourceUrl?.url;
  const url = fieldChange(form, `${prefix}media`, previousUrl);
  const captionText = fieldChange(form, `${prefix}caption`, image?.captionText);
  const copyright = fieldChange(form, `${prefix}copyright`, image?.copyright);
  if (url === undefined && captionText === undefined && copyright === undefined) return undefined;
  if (url === null && previousUrl) return null;
  if (!image && !url) throw new Error('imageUrlInvalid');
  return {
    contentType: 'image' as const,
    ...(url ? { sourceUrl: { url } } : {}),
    ...(captionText !== undefined ? { captionText } : {}),
    ...(copyright !== undefined ? { copyright } : {}),
  };
};

export const tourMetadataChanges = (form: FormData, initial: TourMetadata) => {
  const categories = categoryChanges(form, initial.categories);
  const addresses = tourAddressChanges(form, initial.addresses);
  const contact =
    initial.contact === undefined ? {} : fieldChanges(form, '', tourContactFields, initial.contact);
  const company = initial.operatingCompany;
  const operatorName =
    company === undefined ? undefined : fieldChange(form, 'operator', company?.name);
  const tourImage = imageChanges(form, initial.tourImage);
  return {
    ...(categories !== undefined ? { categories } : {}),
    ...(addresses !== undefined ? { addresses } : {}),
    ...(Object.keys(contact).length > 0 ? { contact } : {}),
    ...(operatorName ? { operatingCompany: { name: operatorName } } : {}),
    ...(tourImage !== undefined ? { tourImage } : {}),
  };
};
