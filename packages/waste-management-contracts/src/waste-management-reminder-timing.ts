import { wasteManagementMasterDataContract } from './waste-management/master-data-contract.js';

export type WasteReminderTiming = Readonly<{
  leadDays: number;
  time: string;
}>;

export const isWasteReminderTime = (time: unknown): time is string =>
  typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(time);

export const isWasteReminderTiming = (value: unknown): value is WasteReminderTiming => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { leadDays, time } = value as Record<string, unknown>;
  return (
    typeof leadDays === 'number' &&
    Number.isInteger(leadDays) &&
    leadDays >= 0 &&
    leadDays <= wasteManagementMasterDataContract.fractionReminderLeadDayMax &&
    isWasteReminderTime(time)
  );
};

const dayMs = 86_400_000;
const berlinOffsetFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  timeZoneName: 'longOffset',
});

const getBerlinOffset = (timestamp: number): number => {
  const offset = berlinOffsetFormatter
    .formatToParts(timestamp)
    .find(({ type }) => type === 'timeZoneName')?.value;
  return -Date.parse('1970-01-01T00:00:00' + (offset?.slice(3) || 'Z'));
};

export const resolveWasteReminderInstant = (
  pickupDate: string,
  timing: WasteReminderTiming
): Date => {
  const localAlarm = Date.parse(`${pickupDate}T${timing.time}:00Z`) - timing.leadDays * dayMs;
  const earlierOffset = getBerlinOffset(localAlarm - dayMs);
  const laterOffset = getBerlinOffset(localAlarm + dayMs);
  const earlierCandidate = localAlarm - earlierOffset;
  const laterCandidate = localAlarm - laterOffset;
  // Use the first occurrence of an ambiguous time, or move a skipped time forward by the DST gap.
  return new Date(
    getBerlinOffset(earlierCandidate) === earlierOffset ||
      getBerlinOffset(laterCandidate) !== laterOffset
      ? earlierCandidate
      : laterCandidate
  );
};
