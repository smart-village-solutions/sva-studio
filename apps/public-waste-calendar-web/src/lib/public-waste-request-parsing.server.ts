import { isWasteReminderTime, type WasteReminderTiming } from '@sva/waste-management-contracts';
import type {
  PublicWasteReminderSelectionItem,
  PublicWasteResolvedSelection,
  PublicWasteSelectionState,
} from './public-waste-contract.js';
import {
  isPublicWasteStreetSelectionId,
  isPublicWasteUuid,
} from './public-waste-contract.js';
import { normalizeDateOnly } from './public-waste-date-utils.js';

const readRequiredParam = (url: URL, key: string): string => {
  const value = url.searchParams.get(key)?.trim();
  if (!value || !isPublicWasteUuid(value)) {
    throw new Error(`missing_query_param:${key}`);
  }
  return value;
};

const readOptionalParam = (url: URL, key: string): string | undefined => {
  const value = url.searchParams.get(key)?.trim();
  if (!value) {
    return undefined;
  }
  if (!isPublicWasteUuid(value)) {
    throw new Error(`invalid_query_param:${key}`);
  }
  return value;
};

const readRequiredStreetParam = (url: URL, key: string): string => {
  const value = url.searchParams.get(key)?.trim();
  if (!value || !isPublicWasteStreetSelectionId(value)) {
    throw new Error(`missing_query_param:${key}`);
  }
  return value;
};

const readOptionalStreetParam = (url: URL, key: string): string | undefined => {
  const value = url.searchParams.get(key)?.trim();
  if (!value) {
    return undefined;
  }
  if (!isPublicWasteStreetSelectionId(value)) {
    throw new Error(`invalid_query_param:${key}`);
  }
  return value;
};

export const readPublicWasteSelectionState = (url: URL): PublicWasteSelectionState => ({
  regionId: readOptionalParam(url, 'regionId'),
  cityId: readOptionalParam(url, 'cityId'),
  streetId: readOptionalStreetParam(url, 'streetId'),
  houseNumberId: readOptionalParam(url, 'houseNumberId'),
});

export const readPublicWasteResolvedSelection = (url: URL): PublicWasteResolvedSelection => ({
  regionId: readOptionalParam(url, 'regionId'),
  cityId: readRequiredParam(url, 'cityId'),
  streetId: readRequiredStreetParam(url, 'streetId'),
  houseNumberId: readOptionalParam(url, 'houseNumberId'),
});

export const readPublicWasteReferenceDate = (url: URL): string =>
  normalizeDateOnly(url.searchParams.get('referenceDate')) ?? new Date().toISOString().slice(0, 10);

export const readPublicWasteFractionIds = (url: URL): readonly string[] =>
  Array.from(
    new Set(
      url.searchParams
        .getAll('fractionId')
        .map((value) => value.trim())
        .filter(Boolean)
    )
  );

export const readPublicWasteReminderItems = (
  url: URL
): readonly PublicWasteReminderSelectionItem[] =>
  url.searchParams
    .getAll('reminderItem')
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      const separatorIndex = value.indexOf('|');
      if (separatorIndex <= 0 || separatorIndex >= value.length - 1) {
        throw new Error('invalid_query_param:reminderItem');
      }

      const fractionId = value.slice(0, separatorIndex).trim();
      const slotId = value.slice(separatorIndex + 1).trim();
      if (!fractionId || !slotId) {
        throw new Error('invalid_query_param:reminderItem');
      }

      return {
        fractionId,
        slotId,
      };
    });

export const readPublicWasteReminderTimings = (
  url: URL
): ReadonlyMap<string, WasteReminderTiming> => {
  const timings = new Map<string, WasteReminderTiming>();
  for (const value of url.searchParams.getAll('reminderTiming')) {
    const [fractionId, days, time, extra] = value.split('|');
    if (
      !fractionId ||
      !days ||
      !/^\d{1,2}$/u.test(days) ||
      !time ||
      !isWasteReminderTime(time) ||
      extra !== undefined ||
      timings.has(fractionId)
    ) {
      throw new Error('invalid_query_param:reminderTiming');
    }
    timings.set(fractionId, { leadDays: Number(days), time });
  }
  return timings;
};

export const readPublicWasteCalendarName = (url: URL): string =>
  url.searchParams.get('calendarName')?.trim() || 'Abfallkalender';
