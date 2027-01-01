import { z } from 'zod';

import type { MainserverDetailResult, SvaMainserverEventItem } from '../../types.js';
import type { SvaMainserverEventFragment } from '../../generated/events-poi.js';

import {
  accessibilityInformationSchema,
  addressSchema,
  categorySchema,
  contactSchema,
  dateSchema,
  dataProviderSchema,
  locationSchema,
  mapAccessibilityInformation,
  mapAddress,
  mapCategory,
  mapContact,
  mapDate,
  mapDataProvider,
  mapLocation,
  mapMediaContent,
  mapOperatingCompany,
  mapPrice,
  mapRepeatDuration,
  mapWebUrl,
  mediaContentSchema,
  operatingCompanySchema,
  priceSchema,
  repeatDurationSchema,
} from './mappers-shared.js';
import { defined, optionalNumber, optionalString, toSvaMainserverError } from './shared.js';
import { parseResilientDetail } from './resilient-detail-mapper.js';

const eventItemSchema = z.object({
  payload: z.unknown(),
  id: z.string().min(1),
  title: z.string().nullish(),
  description: z.string().nullish(),
  externalId: z.string().nullish(),
  keywords: z.string().nullish(),
  parentId: z.number().nullish(),
  registrationRequired: z.boolean().nullish(),
  maximumAttendees: z.number().int().nonnegative().nullish(),
  dates: z.array(dateSchema).nullish(),
  listDate: z.string().nullish(),
  sortDate: z.string().nullish(),
  repeat: z.boolean().nullish(),
  repeatDuration: repeatDurationSchema.nullish(),
  recurringSource: dateSchema.nullish(),
  recurringExceptions: z.array(z.string()).nullish(),
  pointOfInterestId: z.string().nullish(),
  recurring: z.boolean().nullish(),
  recurringType: z.number().nullish(),
  recurringInterval: z.number().nullish(),
  recurringWeekdays: z.array(z.number()).nullish(),
  category: categorySchema.nullish(),
  categories: z.array(categorySchema).nullish(),
  addresses: z.array(addressSchema).nullish(),
  location: locationSchema.nullish(),
  contacts: z.array(contactSchema).nullish(),
  urls: z
    .array(
      z.object({
        id: z.string().nullish(),
        url: z.string().nullish(),
        description: z.string().nullish(),
      })
    )
    .nullish(),
  mediaContents: z.array(mediaContentSchema).nullish(),
  organizer: operatingCompanySchema.nullish(),
  priceInformations: z.array(priceSchema).nullish(),
  accessibilityInformation: accessibilityInformationSchema.nullish(),
  tagList: z.array(z.string()).nullish(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
  visible: z.boolean().nullish(),
  dataProvider: dataProviderSchema.nullish(),
});

export const mapEventItemDetail = (
  item: SvaMainserverEventFragment | null | undefined
): MainserverDetailResult<SvaMainserverEventItem> => {
  const parsed = parseResilientDetail<z.infer<typeof eventItemSchema>>(eventItemSchema, item, {
    hardFields: ['id'],
    fieldAliases: { tagList: 'tags' },
    listFields: {
      dates: dateSchema,
      recurringWeekdays: z.number(),
      categories: categorySchema,
      addresses: addressSchema,
      contacts: contactSchema,
      urls: z.object({
        id: z.string().nullish(),
        url: z.string().nullish(),
        description: z.string().nullish(),
      }),
      mediaContents: mediaContentSchema,
      priceInformations: priceSchema,
      tagList: z.string(),
    },
  });
  if (!parsed) {
    throw toSvaMainserverError({
      code: 'invalid_response',
      message: 'Ungültige Event-Antwort des SVA-Mainservers.',
      statusCode: 502,
    });
  }

  const categories = (parsed.data.categories ?? []).map(mapCategory).filter(defined);
  const category = mapCategory(parsed.data.category ?? {});
  const createdAt = parsed.data.createdAt ?? parsed.data.listDate ?? new Date(0).toISOString();
  const parentId = optionalNumber(parsed.data.parentId);
  const maximumAttendees = optionalNumber(parsed.data.maximumAttendees);
  const recurringType = optionalNumber(parsed.data.recurringType);
  const recurringInterval = optionalNumber(parsed.data.recurringInterval);
  const repeatDuration = mapRepeatDuration(parsed.data.repeatDuration);
  const location = mapLocation(parsed.data.location);
  const organizer = mapOperatingCompany(parsed.data.organizer);
  const accessibilityInformation = mapAccessibilityInformation(
    parsed.data.accessibilityInformation
  );
  const dataProvider = mapDataProvider(parsed.data.dataProvider);

  return {
    data: {
      ...(parsed.data.payload !== undefined ? { payload: parsed.data.payload } : {}),
      id: parsed.data.id,
      title: parsed.data.title ?? '',
      contentType: 'events.event-record',
      status: 'published',
      ...(optionalString(parsed.data.description)
        ? { description: optionalString(parsed.data.description) }
        : {}),
      ...(optionalString(parsed.data.externalId)
        ? { externalId: optionalString(parsed.data.externalId) }
        : {}),
      ...(optionalString(parsed.data.keywords)
        ? { keywords: optionalString(parsed.data.keywords) }
        : {}),
      ...(parentId !== undefined ? { parentId } : {}),
      ...(defined(parsed.data.registrationRequired)
        ? { registrationRequired: parsed.data.registrationRequired }
        : {}),
      ...(maximumAttendees !== undefined ? { maximumAttendees } : {}),
      dates: parsed.data.recurringSource
        ? [mapDate(parsed.data.recurringSource)]
        : (parsed.data.dates ?? []).map(mapDate),
      ...(parsed.data.pointOfInterestId
        ? { pointOfInterestId: parsed.data.pointOfInterestId }
        : {}),
      ...(parsed.data.recurringExceptions
        ? { recurringExceptions: parsed.data.recurringExceptions }
        : {}),
      ...(optionalString(parsed.data.listDate)
        ? { listDate: optionalString(parsed.data.listDate) }
        : {}),
      ...(optionalString(parsed.data.sortDate)
        ? { sortDate: optionalString(parsed.data.sortDate) }
        : {}),
      ...(defined(parsed.data.repeat) ? { repeat: parsed.data.repeat } : {}),
      ...(repeatDuration ? { repeatDuration } : {}),
      ...(defined(parsed.data.recurring) ? { recurring: parsed.data.recurring } : {}),
      ...(recurringType !== undefined ? { recurringType } : {}),
      ...(recurringInterval !== undefined ? { recurringInterval } : {}),
      recurringWeekdays: parsed.data.recurringWeekdays ?? [],
      ...(category ? { categoryName: category.name } : {}),
      ...(category?.id ? { categoryId: category.id } : {}),
      categories,
      addresses: (parsed.data.addresses ?? []).map(mapAddress).filter(defined),
      ...(location ? { location } : {}),
      contacts: (parsed.data.contacts ?? []).map(mapContact).filter(defined),
      urls: (parsed.data.urls ?? []).map(mapWebUrl).filter(defined),
      mediaContents: (parsed.data.mediaContents ?? []).map(mapMediaContent),
      ...(organizer ? { organizer } : {}),
      priceInformations: (parsed.data.priceInformations ?? []).map(mapPrice),
      ...(accessibilityInformation ? { accessibilityInformation } : {}),
      tags: parsed.data.tagList ?? [],
      visible: parsed.data.visible !== false,
      createdAt,
      updatedAt: parsed.data.updatedAt ?? createdAt,
      ...(dataProvider ? { dataProvider } : {}),
    },
    deviations: parsed.deviations,
  };
};

export const mapEventItem = (
  item: SvaMainserverEventFragment | null | undefined
): SvaMainserverEventItem => mapEventItemDetail(item).data;

export const mapOptionalEventItem = (
  item: SvaMainserverEventFragment | null | undefined
): SvaMainserverEventItem => {
  if (!item) {
    throw toSvaMainserverError({
      code: 'not_found',
      message: 'Event wurde nicht gefunden.',
      statusCode: 404,
    });
  }
  return mapEventItem(item);
};
