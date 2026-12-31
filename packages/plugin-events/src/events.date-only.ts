import { formatCalendarDate } from '@sva/plugin-sdk';

const dateOnlyPattern = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/;
const isoDatePrefixPattern = /^(?<date>\d{4}-\d{2}-\d{2})(?:T|$)/;

const editorDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const formatDateOnlyParts = (date: Date): string => {
  const parts = editorDateFormatter.formatToParts(date);
  const readPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';

  return `${readPart('year')}-${readPart('month')}-${readPart('day')}`;
};

const isValidDateOnlyParts = (year: number, month: number, day: number): boolean => {
  if (
    [year, month, day].some((entry) => Number.isInteger(entry) === false) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
};

const extractIsoDatePrefix = (value: string): string => {
  const match = isoDatePrefixPattern.exec(value);
  return match?.groups?.date ?? '';
};

export const fromDateOnlyInputValue = (value: string): string => {
  if (value.length === 0) {
    return '';
  }

  const match = dateOnlyPattern.exec(value);
  if (!match?.groups) {
    return '';
  }

  const year = Number(match.groups.year);
  const month = Number(match.groups.month);
  const day = Number(match.groups.day);

  return isValidDateOnlyParts(year, month, day) ? value : '';
};

export const isValidDateOnlyValue = (value?: string): boolean => {
  if (!value) {
    return true;
  }

  return fromDateOnlyInputValue(value).length > 0;
};

export const toDateOnlyInputValue = (value?: string): string => {
  if (!value) {
    return '';
  }

  const normalizedDateOnly = fromDateOnlyInputValue(value);
  if (normalizedDateOnly) {
    return normalizedDateOnly;
  }

  const normalizedIsoDatePrefix = fromDateOnlyInputValue(extractIsoDatePrefix(value));
  if (normalizedIsoDatePrefix) {
    return normalizedIsoDatePrefix;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : formatDateOnlyParts(parsed);
};

export const formatDateOnlyForEditor = formatCalendarDate;

/** ISO calendar arithmetic mirrors the Mainserver's Monday offsets and month-end clamping. */
export function seriesDays(
  start: string,
  end: string,
  type: string,
  interval: string,
  weekdays: readonly string[]
) {
  const step = Number(interval);
  if (!validSeriesRange(start, end, type, step)) return [];
  const cursor = new Date(start);
  const span = (Date.parse(end) - cursor.getTime()) / 86400000;
  if (span < 0 || span > 3660) return [];
  const result: string[] = [];
  const offset = (cursor.getUTCDay() + 6) % 7;
  while (cursor.getTime() <= Date.parse(end)) {
    const day = (cursor.getUTCDay() + 6) % 7;
    const week = Math.floor(((cursor.getTime() - Date.parse(start)) / 86400000 + offset) / 7);
    if (type !== '1' || (week % step === 0 && weekdays.includes(String(day))))
      result.push(cursor.toISOString().slice(0, 10));
    if (type === '0' || type === '1')
      cursor.setUTCDate(cursor.getUTCDate() + (type === '0' ? step : 1));
    else {
      const number = cursor.getUTCDate();
      cursor.setUTCMonth(cursor.getUTCMonth() + step * (type === '2' ? 1 : 12), 1);
      const last = new Date(
        Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)
      ).getUTCDate();
      cursor.setUTCDate(Math.min(number, last));
    }
  }
  return result;
}

function validSeriesRange(start: string, end: string, type: string, step: number) {
  return !(
    !fromDateOnlyInputValue(start) ||
    !fromDateOnlyInputValue(end) ||
    !Number.isInteger(step) ||
    step < 1 ||
    step > 3660 ||
    !['0', '1', '2', '3'].includes(type)
  );
}
