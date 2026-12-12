import { createHash } from 'node:crypto';
import { convertRichTextHtmlToPlainText } from '@sva/core';
import { wasteManagementMasterDataContract } from '@sva/waste-management-contracts';
import type { PublicWasteReminderFractionOption } from './public-waste-contract.js';
import { loadResolvedPublicWasteCalendar } from './public-waste-api.js';
import { renderPublicWasteIcal } from './public-waste-ical.server.js';
import {
  readPublicWasteCalendarName,
  readPublicWasteFractionIds,
  readPublicWasteReminderItems,
  readPublicWasteReminderTimings,
  readPublicWasteReferenceDate,
  readPublicWasteResolvedSelection,
} from './public-waste-request-parsing.server.js';
import type { PublicWasteRepository } from './public-waste-repository.server.js';
import { INVALID_REQUEST_MESSAGE } from './public-waste-endpoints-shared.server.js';

const normalizeDateForIcal = (value: string): string => value.replaceAll('-', '');

const normalizeEventDescriptionPart = (value: string | undefined | null): string | null => {
  const normalized = value ? convertRichTextHtmlToPlainText(value) : '';
  return normalized ? normalized : null;
};

const filterCalendarEntriesByFractionIds = <
  TEntry extends {
    readonly fractionId: string;
  },
>(
  entries: readonly TEntry[],
  fractionIds: readonly string[]
): readonly TEntry[] => {
  if (fractionIds.length === 0) {
    return entries;
  }

  const allowedFractionIds = new Set(fractionIds);
  return entries.filter((entry) => allowedFractionIds.has(entry.fractionId));
};

const buildPublicWasteIcalEventDescription = (entry: {
  readonly fractionDescription?: string;
  readonly tourDescription?: string;
  readonly note: string | null;
}): string | undefined => {
  const uniqueValues = new Set<string>();
  const parts: string[] = [];
  const candidates = [
    ['Fraktion', normalizeEventDescriptionPart(entry.fractionDescription)] as const,
    ['Tour', normalizeEventDescriptionPart(entry.tourDescription)] as const,
    ['Hinweis', normalizeEventDescriptionPart(entry.note)] as const,
  ];

  for (const [label, value] of candidates) {
    if (!value || uniqueValues.has(value)) {
      continue;
    }

    uniqueValues.add(value);
    parts.push(`${label}: ${value}`);
  }

  return parts.length > 0 ? parts.join('\n') : undefined;
};

const resolveReminderSlotSelections = (
  calendarReminderFractions: readonly PublicWasteReminderFractionOption[],
  reminderItems: ReturnType<typeof readPublicWasteReminderItems>,
  reminderTimings: ReturnType<typeof readPublicWasteReminderTimings>,
  fractionIds: readonly string[]
) => {
  const allowedReminderSlots = new Map(
    calendarReminderFractions.map((fraction) => [
      fraction.id,
      new Map(fraction.slots.map((slot) => [slot.id, slot])),
    ])
  );
  const alarms = new Map<string, { triggerDaysBefore: number; time?: string }[]>();
  const seen = new Set<string>();
  for (const { fractionId, slotId } of reminderItems) {
    const slot = allowedReminderSlots.get(fractionId)?.get(slotId);
    const key = `${fractionId}|${slotId}`;
    if (!slot || seen.has(key)) {
      throw new Error('invalid_query_param:reminderItem');
    }
    seen.add(key);

    const fractionTimings = reminderTimings.get(fractionId);
    const timingKey = fractionTimings?.has('') ? '' : slotId;
    const timing = fractionTimings?.get(timingKey);
    if (
      timing &&
      ((fractionIds.length > 0 && !fractionIds.includes(fractionId)) ||
        timing.leadDays >
          Math.min(slot.maxLeadDays, wasteManagementMasterDataContract.fractionReminderLeadDayMax))
    ) {
      throw new Error('invalid_query_param:reminderTiming');
    }
    fractionTimings?.delete(timingKey);

    const fractionAlarms = alarms.get(fractionId) ?? [];
    fractionAlarms.push({
      triggerDaysBefore: timing?.leadDays ?? slot.defaultLeadDays,
      time: timing?.time,
    });
    alarms.set(fractionId, fractionAlarms);
  }
  if ([...reminderTimings.values()].some((timings) => timings.size > 0)) {
    throw new Error('invalid_query_param:reminderTiming');
  }
  return alarms;
};

export const handlePublicWasteIcalRequest = async (input: {
  readonly repository: Pick<
    PublicWasteRepository,
    'loadCalendarEntries' | 'loadSelectionSummary' | 'loadReminderOptions'
  >;
  readonly request: Request;
}): Promise<Response> => {
  try {
    const url = new URL(input.request.url);
    const selection = readPublicWasteResolvedSelection(url);
    const fractionIds = readPublicWasteFractionIds(url);
    const reminderItems = readPublicWasteReminderItems(url);
    const reminderTimings = readPublicWasteReminderTimings(url);
    const [calendar, selectionSummary, calendarReminderFractions] = await Promise.all([
      loadResolvedPublicWasteCalendar({
        repository: input.repository,
        input: {
          selection,
          referenceDate: readPublicWasteReferenceDate(url),
        },
      }),
      input.repository.loadSelectionSummary({ selection }),
      reminderItems.length > 0
        ? input.repository.loadReminderOptions({ selection, channel: 'calendar' })
        : Promise.resolve([]),
    ]);
    const filteredEntries = filterCalendarEntriesByFractionIds(calendar.listEntries, fractionIds);
    const alarmsByFraction = resolveReminderSlotSelections(
      calendarReminderFractions,
      reminderItems,
      reminderTimings,
      fractionIds
    );

    const body = renderPublicWasteIcal({
      calendarName: readPublicWasteCalendarName(url),
      calendarDescription: `Abholort: ${selectionSummary}`,
      location: selectionSummary,
      events: filteredEntries.map((entry) => {
        const description = buildPublicWasteIcalEventDescription(entry);
        return {
          uid: createHash('sha256').update(`public-waste-calendar:${entry.id}`).digest('hex'),
          startDate: normalizeDateForIcal(entry.date),
          summary: entry.fractionLabel,
          ...(description ? { description } : {}),
          alarms: alarmsByFraction.get(entry.fractionId),
        };
      }),
    });

    return new Response(body, {
      status: 200,
      headers: {
        'content-type': 'text/calendar; charset=utf-8',
        'content-disposition': 'attachment; filename="abfallkalender.ics"',
      },
    });
  } catch {
    return new Response(INVALID_REQUEST_MESSAGE, { status: 400 });
  }
};
