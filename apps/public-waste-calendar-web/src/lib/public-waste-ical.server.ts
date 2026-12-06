import { resolveWasteReminderInstant } from '@sva/waste-management-contracts';

export type PublicWasteIcalModel = {
  readonly calendarName: string;
  readonly calendarDescription?: string;
  readonly location: string;
  readonly events: readonly {
    readonly uid: string;
    readonly startDate: string;
    readonly summary: string;
    readonly description?: string;
    readonly alarms?: readonly {
      readonly triggerDaysBefore: number;
      readonly time?: string;
      readonly description?: string;
    }[];
  }[];
};

const normalizeIcalText = (value: string): string =>
  value.replaceAll('\r\n', '\n').replaceAll('\r', '\n');

const escapeIcalText = (value: string): string =>
  normalizeIcalText(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;');

const foldIcalLine = (line: string): string => {
  let folded = '';
  let lineBytes = 0;
  for (const character of line) {
    const characterBytes = Buffer.byteLength(character, 'utf8');
    if (lineBytes + characterBytes > 75) {
      folded += '\r\n ';
      lineBytes = 1;
    }
    folded += character;
    lineBytes += characterBytes;
  }
  return folded;
};

const formatUtcTimestamp = (date: Date): string =>
  date.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';

const formatAlarmTrigger = (startDate: string, leadDays: number, time?: string): string => {
  if (time === undefined) {
    // An existing link without a user-selected time schedules the alarm for 18:00.
    return `TRIGGER:-P${leadDays > 1 ? `${leadDays - 1}D` : ''}T6H`;
  }
  const date = startDate.replace(/^(\d{4})(\d{2})(\d{2})$/u, '$1-$2-$3');
  const instant = resolveWasteReminderInstant(date, { leadDays, time });
  return `TRIGGER;VALUE=DATE-TIME:${formatUtcTimestamp(instant)}`;
};

export const renderPublicWasteIcal = (input: PublicWasteIcalModel): string => {
  const timestamp = formatUtcTimestamp(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SVA Studio//Public Waste Calendar//DE',
    `X-WR-CALNAME:${escapeIcalText(input.calendarName)}`,
    ...(input.calendarDescription
      ? [
          `DESCRIPTION:${escapeIcalText(input.calendarDescription)}`,
          `X-WR-CALDESC:${escapeIcalText(input.calendarDescription)}`,
        ]
      : []),
    ...input.events.flatMap((event) => [
      'BEGIN:VEVENT',
      `UID:${escapeIcalText(event.uid)}`,
      `DTSTAMP:${timestamp}`,
      `DTSTART;VALUE=DATE:${event.startDate}`,
      `SUMMARY:${escapeIcalText(event.summary)}`,
      `LOCATION:${escapeIcalText(input.location)}`,
      'TRANSP:TRANSPARENT',
      ...(event.description ? [`DESCRIPTION:${escapeIcalText(event.description)}`] : []),
      ...(event.alarms ?? []).flatMap((alarm) => [
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        formatAlarmTrigger(event.startDate, alarm.triggerDaysBefore, alarm.time),
        `DESCRIPTION:${escapeIcalText(alarm.description ?? `Erinnerung: ${event.summary}`)}`,
        'END:VALARM',
      ]),
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcalLine).join('\r\n')}\r\n`;
};
