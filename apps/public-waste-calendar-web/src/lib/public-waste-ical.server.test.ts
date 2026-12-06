import { describe, expect, it } from 'vitest';

import { renderPublicWasteIcal } from './public-waste-ical.server.js';

describe('public waste iCal', () => {
  it('renders a calendar feed for upcoming pickup entries', () => {
    const ical = renderPublicWasteIcal({
      calendarName: 'Abfallkalender Musterstadt',
      calendarDescription: 'Abholort: Musterstadt, Hauptstraße 1',
      location: 'Musterstadt, Hauptstraße 1',
      events: [
        {
          uid: 'pickup-1@example.invalid',
          startDate: '20260519',
          summary: 'Bioabfall',
          description:
            'Fraktion: Bioabfall aus Küche und Garten\nTour: Regelabfuhr für die Innenstadt\nHinweis: Bitte Tonne ab 6 Uhr bereitstellen.',
        },
      ],
    });

    expect(ical).toContain('BEGIN:VCALENDAR');
    expect(ical).toContain('DESCRIPTION:Abholort: Musterstadt\\, Hauptstraße 1');
    expect(ical).toContain('X-WR-CALDESC:Abholort: Musterstadt\\, Hauptstraße 1');
    expect(ical.replace(/\r\n /g, '')).toContain(
      'DESCRIPTION:Fraktion: Bioabfall aus Küche und Garten\\nTour: Regelabfuhr für die Innenstadt\\nHinweis: Bitte Tonne ab 6 Uhr bereitstellen.'
    );
    expect(ical).toContain('SUMMARY:Bioabfall');
    expect(ical).toContain('\r\nLOCATION:Musterstadt\\, Hauptstraße 1\r\nTRANSP:TRANSPARENT\r\n');
    expect(ical).toContain('DTSTART;VALUE=DATE:20260519');
    expect(ical).toMatch(/\r\nDTSTAMP:\d{8}T\d{6}Z\r\n/);
    expect(ical.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('folds UTF-8 lines without splitting multibyte characters', () => {
    const summary = `${'a'.repeat(66)}ä${'🍃'.repeat(35)}`;
    const ical = renderPublicWasteIcal({
      calendarName: 'Abfallkalender',
      location: 'Musterstadt',
      events: [{ uid: 'pickup-1@example.invalid', startDate: '20260519', summary }],
    });

    expect(ical).toContain(`SUMMARY:${'a'.repeat(66)}\r\n ä`);
    for (const line of ical.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    }
    expect(Buffer.from(ical, 'utf8').toString('utf8').replace(/\r\n /g, '')).toContain(
      `SUMMARY:${summary}\r\n`
    );
  });

  it('normalizes carriage returns in calendar and event descriptions before escaping', () => {
    const ical = renderPublicWasteIcal({
      calendarName: 'Abfallkalender Musterstadt',
      calendarDescription: 'Abholort:\r\nMusterstadt\rHauptstraße 1',
      location: 'Musterstadt\r\nHauptstraße 1',
      events: [
        {
          uid: 'pickup-1@example.invalid',
          startDate: '20260519',
          summary: 'Bioabfall',
          description: 'Fraktion: Bioabfall\r\nTour: Innenstadt\rHinweis: Bereitstellen',
        },
      ],
    });

    expect(ical).toContain('DESCRIPTION:Abholort:\\nMusterstadt\\nHauptstraße 1');
    expect(ical).toContain('X-WR-CALDESC:Abholort:\\nMusterstadt\\nHauptstraße 1');
    expect(ical).toContain(
      'DESCRIPTION:Fraktion: Bioabfall\\nTour: Innenstadt\\nHinweis: Bereitstellen'
    );
    expect(ical).toContain('LOCATION:Musterstadt\\nHauptstraße 1');
    expect(ical).not.toContain('\rHauptstraße 1');
    expect(ical).not.toContain('\rTour: Innenstadt');
  });

  it.each([
    [1, '-PT6H'],
    [2, '-P1DT6H'],
  ])('renders an evening display alarm %i days before pickup', (triggerDaysBefore, trigger) => {
    const ical = renderPublicWasteIcal({
      calendarName: 'Abfallkalender Musterstadt',
      location: 'Musterstadt',
      events: [
        {
          uid: 'pickup-1@example.invalid',
          startDate: '20260519',
          summary: 'Bioabfall',
          alarms: [{ triggerDaysBefore }],
        },
      ],
    });

    expect(ical).toContain('BEGIN:VALARM');
    expect(ical).toContain('ACTION:DISPLAY');
    expect(ical).toContain('DTSTART;VALUE=DATE:20260519\r\n');
    expect(ical).toContain(`TRIGGER:${trigger}\r\n`);
    expect(ical).toContain('DESCRIPTION:Erinnerung: Bioabfall');
  });

  it.each([
    ['20260519', 0, '09:00', '20260519T070000Z'],
    ['20260107', 2, '09:00', '20260105T080000Z'],
    ['20260330', 1, '02:30', '20260329T013000Z'],
    ['20261026', 1, '02:30', '20261025T003000Z'],
  ])(
    'renders the chosen Berlin alarm for %s with %i days of lead time',
    (startDate, leadDays, time, expected) => {
      const ical = renderPublicWasteIcal({
        calendarName: 'Abfallkalender',
        location: 'Musterstadt',
        events: [
          {
            uid: 'pickup-1',
            startDate,
            summary: 'Bioabfall',
            alarms: [{ triggerDaysBefore: leadDays, time }],
          },
        ],
      });

      expect(ical).toContain('DTSTART;VALUE=DATE:' + startDate + '\r\n');
      expect(ical).toContain('TRIGGER;VALUE=DATE-TIME:' + expected + '\r\n');
    }
  );
});
