import { applyTemplate, templateDraft } from '../src/events.templates.js';
import { seriesDays } from '../src/events.date-only.js';
import { describe, expect, it } from 'vitest';

import {
  createDefaultEventsDetailFormValues,
  mapEventItemToDetailFormValues,
  mapEventsDetailFormValuesToInput,
} from '../src/events.detail-form.js';
import { hasEventOrganizerContent } from '../src/events.detail-form-structured-serializers.js';
import type { EventContentItem } from '../src/events.types.js';

describe('events.detail-form', () => {
  const importedItem = (overrides: Partial<EventContentItem> = {}): EventContentItem => ({
    id: 'event-1',
    title: 'Flohmarkt',
    contentType: 'events.event-record',
    status: 'published',
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-02T10:00:00.000Z',
    dates: [{ dateStart: '2026-09-05' }],
    ...overrides,
  });

  it('keeps the active series, exceptions and linked venue after reopening', () => {
    const values = mapEventItemToDetailFormValues(
      importedItem({
        recurring: true,
        repeat: false,
        pointOfInterestId: '42',
        recurringExceptions: ['2026-09-05'],
      })
    );
    expect(values.basis.repeat).toBe(true);
    expect(mapEventsDetailFormValuesToInput(values)).toMatchObject({
      recurring: 'true',
      pointOfInterestId: '42',
      recurringExceptions: ['2026-09-05'],
    });
  });

  it('maps participation values into the form and back without change', () => {
    const values = mapEventItemToDetailFormValues(
      importedItem({ registrationRequired: true, maximumAttendees: 120 })
    );

    expect(values.content).toMatchObject({ registrationRequired: true, maximumAttendees: '120' });
    expect(mapEventsDetailFormValuesToInput(values)).toMatchObject({
      registrationRequired: true,
      maximumAttendees: 120,
    });
  });

  it('sends cleared participation values explicitly so stored values can be removed', () => {
    const values = createDefaultEventsDetailFormValues();

    expect(mapEventsDetailFormValuesToInput(values)).toMatchObject({
      registrationRequired: false,
      maximumAttendees: null,
    });
    expect(
      mapEventsDetailFormValuesToInput({
        ...values,
        content: { ...values.content, maximumAttendees: ' 2.5 ' },
      }).maximumAttendees
    ).toBe(2.5);
  });

  it('normalizes Mainserver recurrence values instead of failing on save', () => {
    const values = mapEventItemToDetailFormValues(
      importedItem({
        recurring: true,
        recurringType: 0,
        recurringInterval: 3,
        recurringWeekdays: [0, 6],
      })
    );

    expect(values.basis).toMatchObject({
      recurring: 'true',
      recurringType: '0',
      recurringInterval: '3',
      recurringWeekdays: ['0', '6'],
    });
    expect(mapEventsDetailFormValuesToInput(values)).toMatchObject({
      recurring: 'true',
      recurringType: '0',
      recurringInterval: '3',
      recurringWeekdays: ['0', '6'],
    });
    expect(mapEventItemToDetailFormValues(importedItem({ recurring: false })).basis.recurring).toBe(
      ''
    );
  });

  it('removes an emptied price row whose only hidden value is the groupPrice default', () => {
    const values = mapEventItemToDetailFormValues(
      importedItem({ priceInformations: [{ name: 'Alt', amount: 5, groupPrice: false }] })
    );
    const [price] = values.content.priceInformations;

    expect(
      mapEventsDetailFormValuesToInput({
        ...values,
        content: {
          ...values.content,
          priceInformations: [{ ...price, name: '', amount: undefined }],
        },
      })
    ).not.toHaveProperty('priceInformations');
  });

  it('keeps an imported price row with only hidden values on an unrelated edit', () => {
    const values = mapEventItemToDetailFormValues(
      importedItem({ priceInformations: [{ groupPrice: true, minAdultCount: 2 }] })
    );

    expect(
      mapEventsDetailFormValuesToInput({ ...values, title: 'Neuer Titel' }).priceInformations
    ).toEqual([{ groupPrice: true, minAdultCount: 2 }]);
  });

  it('keeps a stored media id only as a reference of a filled entry', () => {
    const values = mapEventItemToDetailFormValues(
      importedItem({
        mediaContents: [{ id: 'media-1', sourceUrl: { url: 'https://example.test/a.jpg' } }],
      })
    );

    expect(mapEventsDetailFormValuesToInput(values).mediaContents).toEqual([
      { id: 'media-1', sourceUrl: { url: 'https://example.test/a.jpg' } },
    ]);
    expect(
      mapEventsDetailFormValuesToInput({
        ...values,
        content: { ...values.content, mediaContents: [{ id: 'media-1' } as never] },
      })
    ).not.toHaveProperty('mediaContents');
  });

  it('sends every field of a Biletado-imported event back on an unchanged save', () => {
    // Field shape the n8n Biletado import writes (see runbook); all values are synthetic.
    const values = mapEventItemToDetailFormValues(
      importedItem({
        title: 'Hofflohmarkt',
        description: '<p>Kurztext</p>\n<p>Beschreibung</p>',
        externalId: 'biletado-0815',
        tags: ['Markt', 'Familie'],
        registrationRequired: true,
        maximumAttendees: 40,
        dates: [
          { dateStart: '2026-09-05', dateEnd: '2026-09-05', timeStart: '10:00', timeEnd: '14:00' },
        ],
        categories: [{ name: 'Märkte' }],
        addresses: [
          { addition: 'Stadthof', street: 'Hofweg 3', zip: '12345', city: 'Musterstadt' },
        ],
        contacts: [
          { firstName: 'Erika Muster', email: 'kontakt@example.test', phone: '01234 5678' },
        ],
        urls: [
          { url: 'https://tickets.example.test/0815', description: 'Buchung / Anmeldung' },
          { url: 'https://stadthof.example.test', description: 'Website des Veranstaltungsorts' },
        ],
        mediaContents: [
          {
            id: 'media-1',
            contentType: 'image',
            captionText: 'Hofflohmarkt',
            sourceUrl: { url: 'https://media.example.test/hof.jpg' },
          },
        ],
        organizer: { name: 'Kulturverein Musterstadt' },
        priceInformations: [
          { name: 'Erwachsene', amount: 5, category: 'Erwachsene', description: 'Erwachsene' },
        ],
      })
    );

    expect(mapEventsDetailFormValuesToInput(values)).toEqual({
      title: 'Hofflohmarkt',
      description: '<p>Kurztext</p>\n<p>Beschreibung</p>',
      externalId: 'biletado-0815',
      tags: ['Markt', 'Familie'],
      registrationRequired: true,
      maximumAttendees: 40,
      dates: [
        { dateStart: '2026-09-05', dateEnd: '2026-09-05', timeStart: '10:00', timeEnd: '14:00' },
      ],
      categoryName: 'Märkte',
      categories: [{ name: 'Märkte' }],
      addresses: [{ addition: 'Stadthof', street: 'Hofweg 3', zip: '12345', city: 'Musterstadt' }],
      contacts: [{ firstName: 'Erika Muster', email: 'kontakt@example.test', phone: '01234 5678' }],
      urls: [
        { url: 'https://tickets.example.test/0815', description: 'Buchung / Anmeldung' },
        { url: 'https://stadthof.example.test', description: 'Website des Veranstaltungsorts' },
      ],
      mediaContents: [
        {
          id: 'media-1',
          contentType: 'image',
          captionText: 'Hofflohmarkt',
          sourceUrl: { url: 'https://media.example.test/hof.jpg' },
        },
      ],
      organizer: { name: 'Kulturverein Musterstadt' },
      priceInformations: [
        { name: 'Erwachsene', amount: 5, category: 'Erwachsene', description: 'Erwachsene' },
      ],
      // Editor defaults for settings the import does not write.
      repeat: false,
      recurringWeekdays: [],
      visible: true,
    });
  });

  it('keeps Mainserver price attributes without editor fields on save', () => {
    const price = {
      name: 'Familie',
      amount: 20,
      groupPrice: true,
      ageFrom: 0,
      ageTo: 99,
      minAdultCount: 1,
      maxAdultCount: 2,
      minChildrenCount: 1,
      maxChildrenCount: 4,
    };
    const values = mapEventItemToDetailFormValues(importedItem({ priceInformations: [price] }));

    expect(mapEventsDetailFormValuesToInput(values).priceInformations).toEqual([price]);
  });

  it('creates hidden content and serializes only an explicit visibility choice', () => {
    const values = createDefaultEventsDetailFormValues();
    expect(values.settings.visible).toBe(false);
    expect(mapEventsDetailFormValuesToInput(values).visible).toBe(false);
    values.settings.visible = true;
    expect(mapEventsDetailFormValuesToInput(values).visible).toBe(true);
  });

  it('omits the organizer when all organizer fields contain only default placeholders', () => {
    expect(
      mapEventsDetailFormValuesToInput(createDefaultEventsDetailFormValues())
    ).not.toHaveProperty('organizer');
  });

  it('treats incomplete organizer coordinates as entered organizer content', () => {
    expect(
      hasEventOrganizerContent({
        address: { geoLocation: { latitude: '51.4', longitude: '' } },
      })
    ).toBe(true);
    expect(
      hasEventOrganizerContent({
        address: { geoLocation: { latitude: '', longitude: 'not-a-number' } },
      })
    ).toBe(true);
  });

  it('maps an event item into the fixed tab form model without dropping structured sections', () => {
    expect(
      mapEventItemToDetailFormValues({
        id: 'event-1',
        contentType: 'events.event-record',
        status: 'published',
        createdAt: '2026-06-11T10:00:00.000Z',
        updatedAt: '2026-06-11T10:00:00.000Z',
        title: 'Stadtfest',
        description: 'Innenstadt',
        externalId: 'event-ext-1',
        keywords: 'stadt,fest',
        categoryName: 'Kultur',
        categories: [{ name: 'Kultur' }, { name: 'Open Air' }],
        dates: [
          {
            dateStart: '2026-06-11T10:00:00.000Z',
            timeDescription: 'ab 10 Uhr',
            weekday: 'Mittwoch',
          },
        ],
        addresses: [
          {
            addition: 'Rathausplatz',
            street: 'Marktplatz 1',
            city: 'Bochum',
            geoLocation: { latitude: 51.4818, longitude: 7.2162 },
          },
        ],
        mediaContents: [
          {
            sourceUrl: { url: 'https://example.test/header.jpg', description: 'Headerdatei' },
            captionText: 'Headerbild',
          },
        ],
        contacts: [{ firstName: 'Erika', email: 'kontakt@example.test' }],
        organizer: {
          name: 'Stadt Bochum',
          address: {
            street: 'Rathausplatz 1',
            city: 'Bochum',
            geoLocation: { latitude: 51.4819, longitude: 7.2165 },
          },
        },
        priceInformations: [{ category: 'Erwachsene', amount: 12 }],
        accessibilityInformation: { description: 'Stufenlos zugänglich' },
        pointOfInterestId: 'poi-1',
        repeat: true,
        recurringType: 1,
        recurringWeekdays: [0],
        visible: false,
        tags: ['sommer', 'familie'],
      } satisfies EventContentItem)
    ).toMatchObject({
      title: 'Stadtfest',
      basis: {
        categories: ['Kultur', 'Open Air'],
        pointOfInterestId: 'poi-1',
        repeat: true,
        recurringType: '1',
        recurringWeekdays: ['0'],
      },
      content: {
        dates: [{ dateStart: '2026-06-11', timeDescription: 'ab 10 Uhr', weekday: 'Mittwoch' }],
        description: 'Innenstadt',
        addresses: [
          {
            addition: 'Rathausplatz',
            street: 'Marktplatz 1',
            city: 'Bochum',
            geoLocation: { latitude: '51.4818', longitude: '7.2162' },
          },
        ],
        contacts: [{ firstName: 'Erika', email: 'kontakt@example.test' }],
        organizer: {
          name: 'Stadt Bochum',
          address: {
            street: 'Rathausplatz 1',
            city: 'Bochum',
            geoLocation: { latitude: '51.4819', longitude: '7.2165' },
          },
        },
        priceInformations: [{ category: 'Erwachsene', amount: 12 }],
        accessibilityInformation: { description: 'Stufenlos zugänglich' },
      },
      settings: {
        externalId: 'event-ext-1',
        keywords: 'stadt,fest',
        visible: false,
        tags: 'sommer, familie',
      },
    });
  });

  it('serializes the expanded editor model back into the event input without placeholder rows', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: '  Stadtfest  ',
        basis: {
          categories: [' Kultur ', ' Open Air ', 'Kultur'],
          pointOfInterestId: ' poi-7 ',
          repeat: true,
          recurring: ' weekly ',
          recurringType: ' weekday ',
          recurringInterval: ' 2 ',
          recurringWeekdays: [' mo ', '', 'di'],
        },
        content: {
          description: '  Innenstadt  ',
          dates: [
            {
              weekday: ' Montag ',
              dateStart: '2026-07-01',
              timeDescription: ' ganztägig ',
              useOnlyTimeDescription: true,
            },
            {
              weekday: '',
            },
          ],
          addresses: [
            {
              addition: ' Markt ',
              street: ' Hauptstraße 1 ',
              city: ' Bochum ',
              geoLocation: { latitude: '51.4818', longitude: '7.2162' },
            },
            { street: '' },
          ],
          urls: [{ url: 'https://example.test/event', description: ' Programm ' }, { url: '' }],
          mediaContents: [
            {
              sourceUrl: { url: 'https://example.test/event.jpg', description: ' Titelbild ' },
              captionText: ' Bühne ',
              copyright: ' Stadt ',
              contentType: 'image',
              width: '1200',
              height: '630',
            },
            {
              sourceUrl: { url: '', description: '' },
              captionText: '',
              copyright: '',
              contentType: '',
              width: '',
              height: '',
            },
          ],
          contacts: [
            {
              firstName: ' Erika ',
              email: 'event@example.test',
              webUrls: [{ url: 'https://example.test/kontakt' }],
            },
            { firstName: '' },
          ],
          organizer: {
            name: ' Stadt Bochum ',
            address: {
              street: ' Rathausplatz 1 ',
              city: ' Bochum ',
              geoLocation: { latitude: '51.4820', longitude: '7.2166' },
            },
            contact: { phone: ' 0123 ' },
          },
          priceInformations: [
            { category: 'Erwachsene', amount: 10, description: ' Abendkasse ' },
            {},
          ],
          accessibilityInformation: {
            description: ' Stufenlos ',
            types: ' rollstuhl ',
            urls: [
              { url: 'https://example.test/barrierefreiheit', description: ' Details ' },
              { url: '' },
            ],
          },
        },
        settings: {
          visible: false,
          externalId: ' ext-7 ',
          keywords: ' sommer ',
          tags: ' familie, kultur , ',
        },
      })
    ).toEqual({
      title: 'Stadtfest',
      description: 'Innenstadt',
      categoryName: 'Kultur',
      categories: [{ name: 'Kultur' }, { name: 'Open Air' }],
      externalId: 'ext-7',
      keywords: 'sommer',
      dates: [
        {
          weekday: 'Montag',
          dateStart: '2026-07-01',
          timeDescription: 'ganztägig',
          useOnlyTimeDescription: true,
        },
      ],
      addresses: [
        {
          addition: 'Markt',
          street: 'Hauptstraße 1',
          city: 'Bochum',
          geoLocation: { latitude: 51.4818, longitude: 7.2162 },
        },
      ],
      urls: [{ url: 'https://example.test/event', description: 'Programm' }],
      mediaContents: [
        {
          sourceUrl: { url: 'https://example.test/event.jpg', description: 'Titelbild' },
          captionText: 'Bühne',
          copyright: 'Stadt',
          contentType: 'image',
          width: 1200,
          height: 630,
        },
      ],
      contacts: [
        {
          firstName: 'Erika',
          email: 'event@example.test',
          webUrls: [{ url: 'https://example.test/kontakt' }],
        },
      ],
      organizer: {
        name: 'Stadt Bochum',
        address: {
          street: 'Rathausplatz 1',
          city: 'Bochum',
          geoLocation: { latitude: 51.482, longitude: 7.2166 },
        },
        contact: { phone: '0123' },
      },
      priceInformations: [{ category: 'Erwachsene', amount: 10, description: 'Abendkasse' }],
      accessibilityInformation: {
        description: 'Stufenlos',
        types: 'rollstuhl',
        urls: [{ url: 'https://example.test/barrierefreiheit', description: 'Details' }],
      },
      pointOfInterestId: 'poi-7',
      repeat: true,
      recurring: 'weekly',
      recurringType: 'weekday',
      recurringInterval: '2',
      recurringWeekdays: ['mo', 'di'],
      tags: ['familie', 'kultur'],
      visible: false,
    });
  });

  it('serializes all optional nested event fields when they are present', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: 'Workshop',
        basis: {
          categories: [],
          pointOfInterestId: '',
          repeat: false,
          recurring: '',
          recurringType: '',
          recurringInterval: '',
          recurringWeekdays: [],
        },
        content: {
          description: '',
          dates: [
            {
              weekday: ' Dienstag ',
              dateStart: '2026-08-01',
              dateEnd: '2026-08-02',
              timeStart: '10:00',
              timeEnd: '12:00',
              timeDescription: '',
              useOnlyTimeDescription: false,
            },
          ],
          addresses: [
            {
              addition: '',
              street: ' Nebenstraße 2 ',
              zip: ' 44787 ',
              city: ' Bochum ',
              kind: ' venue ',
              geoLocation: { latitude: 'not-a-number', longitude: '7.2162' },
            },
          ],
          urls: [],
          mediaContents: [],
          contacts: [
            {
              firstName: '',
              lastName: ' Mustermann ',
              phone: ' 0234 ',
              fax: ' 0235 ',
              email: '',
              webUrls: [],
            },
          ],
          organizer: {
            name: '',
            contact: {
              firstName: ' Max ',
              lastName: ' Muster ',
              phone: '',
              fax: '',
              email: ' max@example.test ',
              webUrls: [{ url: 'https://example.test/team', description: ' Team ' }],
            },
          },
          priceInformations: [
            {
              name: ' Regulär ',
              amount: Number.NaN,
              description: '',
              category: '',
            },
          ],
          accessibilityInformation: {
            description: '',
            types: '',
            urls: [],
          },
        },
        settings: {
          visible: true,
          externalId: '',
          keywords: '',
          tags: '',
        },
      })
    ).toEqual({
      mediaContents: [],
      title: 'Workshop',
      dates: [
        {
          weekday: 'Dienstag',
          dateStart: '2026-08-01',
          dateEnd: '2026-08-02',
          timeStart: '10:00',
          timeEnd: '12:00',
        },
      ],
      addresses: [
        {
          street: 'Nebenstraße 2',
          zip: '44787',
          city: 'Bochum',
          kind: 'venue',
        },
      ],
      contacts: [
        {
          lastName: 'Mustermann',
          phone: '0234',
          fax: '0235',
        },
      ],
      organizer: {
        contact: {
          firstName: 'Max',
          lastName: 'Muster',
          email: 'max@example.test',
          webUrls: [{ url: 'https://example.test/team', description: 'Team' }],
        },
      },
      priceInformations: [{ name: 'Regulär' }],
      repeat: false,
      recurringWeekdays: [],
      visible: true,
    });
  });

  it('maps sparse event items to editor defaults without leaking invalid geo values', () => {
    expect(
      mapEventItemToDetailFormValues({
        id: 'event-2',
        contentType: 'events.event-record',
        status: 'draft',
        createdAt: '2026-06-11T10:00:00.000Z',
        updatedAt: '2026-06-11T10:00:00.000Z',
        title: 'Kurzmeldung',
        categoryName: 'Nachbarschaft',
        addresses: [{ geoLocation: { latitude: Number.NaN, longitude: Number.POSITIVE_INFINITY } }],
        organizer: {},
      } satisfies EventContentItem)
    ).toMatchObject({
      basis: {
        categories: ['Nachbarschaft'],
        repeat: false,
        recurringWeekdays: [],
      },
      content: {
        dates: [
          {
            dateStart: '',
            dateEnd: '',
            useOnlyTimeDescription: false,
          },
        ],
        addresses: [
          {
            addition: '',
            street: '',
            zip: '',
            city: '',
            kind: '',
            geoLocation: { latitude: '', longitude: '' },
          },
        ],
        urls: [{ url: '', description: '' }],
        mediaContents: [],
        contacts: [
          {
            firstName: '',
            lastName: '',
            phone: '',
            fax: '',
            email: '',
            webUrls: [{ url: '', description: '' }],
          },
        ],
        organizer: {
          address: {
            geoLocation: { latitude: '', longitude: '' },
          },
        },
        priceInformations: [{ category: '', description: '', amount: undefined }],
        accessibilityInformation: {
          description: '',
          types: '',
          urls: [{ url: '', description: '' }],
        },
      },
      settings: {
        visible: true,
        tags: '',
      },
    });
  });

  describe('optional date details round trip', () => {
    const importedItem = {
      id: 'event-imported',
      contentType: 'events.event-record',
      status: 'published',
      createdAt: '2026-06-11T10:00:00.000Z',
      updatedAt: '2026-06-11T10:00:00.000Z',
      title: 'Importierter Termin',
      dates: [
        {
          dateStart: '2026-06-11',
          timeStart: '18:00',
          weekday: 'Donnerstag',
          timeDescription: 'Einlass ab 18 Uhr',
          useOnlyTimeDescription: true,
        },
        { dateStart: '2026-06-12', weekday: 'Montag' },
      ],
    } satisfies EventContentItem;

    it('keeps weekday, time note and output option on an unchanged save', () => {
      expect(
        mapEventsDetailFormValuesToInput(mapEventItemToDetailFormValues(importedItem)).dates
      ).toEqual([
        {
          dateStart: '2026-06-11',
          timeStart: '18:00',
          weekday: 'Donnerstag',
          timeDescription: 'Einlass ab 18 Uhr',
          useOnlyTimeDescription: true,
        },
        { dateStart: '2026-06-12', weekday: 'Montag' },
      ]);
    });

    it('keeps the optional details when only date, time or another field changes', () => {
      const values = mapEventItemToDetailFormValues(importedItem);
      const [firstDate, ...otherDates] = values.content.dates ?? [];
      values.title = 'Neuer Titel';
      values.content.dates = [
        { ...firstDate, dateStart: '2026-06-18', timeStart: '19:30' },
        ...otherDates,
      ];

      expect(mapEventsDetailFormValuesToInput(values)).toMatchObject({
        title: 'Neuer Titel',
        dates: [
          {
            dateStart: '2026-06-18',
            timeStart: '19:30',
            weekday: 'Donnerstag',
            timeDescription: 'Einlass ab 18 Uhr',
            useOnlyTimeDescription: true,
          },
          { dateStart: '2026-06-12', weekday: 'Montag' },
        ],
      });
    });

    it('saves dates without optional details unchanged', () => {
      const values = createDefaultEventsDetailFormValues();
      values.title = 'Ohne Zusatzangaben';
      values.content.dates = [{ ...values.content.dates?.[0], dateStart: '2026-06-11' }];

      expect(mapEventsDetailFormValuesToInput(values).dates).toEqual([{ dateStart: '2026-06-11' }]);
    });
  });

  it('keeps the stored calendar day when legacy ISO timestamps are normalized to date-only values', () => {
    expect(
      mapEventItemToDetailFormValues({
        id: 'event-legacy-late',
        contentType: 'events.event-record',
        status: 'published',
        createdAt: '2026-06-11T10:00:00.000Z',
        updatedAt: '2026-06-11T10:00:00.000Z',
        title: 'Spättermin',
        dates: [{ dateStart: '2026-06-11T23:30:00.000Z', dateEnd: '2026-06-12T23:45:00.000Z' }],
      } satisfies EventContentItem).content.dates
    ).toEqual([
      expect.objectContaining({
        dateStart: '2026-06-11',
        dateEnd: '2026-06-12',
      }),
    ]);
  });

  it('serializes defensively when optional collections are absent at runtime', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: 'Defensiv',
        basis: {
          categories: undefined,
          pointOfInterestId: '',
          repeat: false,
          recurring: '',
          recurringType: '',
          recurringInterval: '',
          recurringWeekdays: undefined,
        },
        content: {
          description: '',
          dates: undefined,
          addresses: undefined,
          urls: undefined,
          mediaContents: undefined,
          contacts: undefined,
          organizer: {},
          priceInformations: undefined,
          accessibilityInformation: { description: '', types: '', urls: undefined },
        },
        settings: {
          visible: true,
          externalId: '',
          keywords: '',
          tags: '',
        },
      } as never)
    ).toEqual({
      title: 'Defensiv',
      dates: [],
      addresses: [],
      repeat: false,
      recurringWeekdays: [],
      visible: true,
    });
  });

  it('filters nullish media entries from runtime payloads', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: 'Defensiv',
        basis: {
          categories: [],
          pointOfInterestId: '',
          repeat: false,
          recurring: '',
          recurringType: '',
          recurringInterval: '',
          recurringWeekdays: [],
        },
        content: {
          description: '',
          dates: [],
          addresses: [],
          urls: [],
          mediaContents: [null, undefined],
          contacts: [],
          organizer: {},
          priceInformations: [],
          accessibilityInformation: { description: '', types: '', urls: [] },
        },
        settings: {
          visible: true,
          externalId: '',
          keywords: '',
          tags: '',
        },
      } as never)
    ).toEqual({
      title: 'Defensiv',
      dates: [],
      addresses: [],
      repeat: false,
      recurringWeekdays: [],
      visible: true,
    });
  });

  it('preserves false and zero while omitting null, empty, incomplete, and non-finite values', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: '  Grenzwerte  ',
        basis: {
          categories: [' Erste ', '', 'Zweite', 'Erste'],
          pointOfInterestId: null,
          repeat: false,
          recurring: null,
          recurringType: '',
          recurringInterval: undefined,
          recurringWeekdays: [' 4 ', ' ', '0', '4'],
        },
        content: {
          description: null,
          dates: [null, { useOnlyTimeDescription: false }, { useOnlyTimeDescription: true }],
          addresses: [
            { geoLocation: { latitude: '0', longitude: '0' } },
            { geoLocation: { latitude: '0', longitude: 'nicht-endlich' } },
            null,
          ],
          urls: null,
          mediaContents: null,
          contacts: [],
          organizer: {},
          priceInformations: [{ amount: 0 }, { amount: Number.POSITIVE_INFINITY }],
          accessibilityInformation: { description: null, types: undefined, urls: null },
        },
        settings: {
          visible: false,
          externalId: null,
          keywords: undefined,
          tags: '   ',
        },
      } as never)
    ).toEqual({
      title: 'Grenzwerte',
      pointOfInterestId: null,
      categoryName: 'Erste',
      categories: [{ name: 'Erste' }, { name: 'Zweite' }],
      dates: [{ useOnlyTimeDescription: true }],
      addresses: [{ geoLocation: { latitude: 0, longitude: 0 } }],
      priceInformations: [{ amount: 0 }],
      repeat: false,
      recurringWeekdays: ['0', '4'],
      visible: false,
    });
  });

  it('serializes media dimensions, source urls, and compatibility content types without reordering entries', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: 'Mediengrenzen',
        basis: {
          categories: [],
          pointOfInterestId: '',
          repeat: false,
          recurring: '',
          recurringType: '',
          recurringInterval: '',
          recurringWeekdays: [],
        },
        content: {
          description: '',
          dates: [],
          addresses: [],
          urls: [],
          mediaContents: [
            {
              captionText: ' Erstes ',
              copyright: '',
              contentType: ' IMAGE ',
              sourceUrl: { url: ' http://example.test/legacy.jpg ', description: ' Altbestand ' },
              width: '0',
              height: 'Infinity',
            },
            {
              captionText: '',
              copyright: '',
              contentType: 'application/pdf',
              sourceUrl: { url: '', description: 'ohne URL' },
              width: '',
              height: 'NaN',
            },
            {
              captionText: ' Drittes ',
              copyright: ' Rechte ',
              contentType: 'VIDEO',
              sourceUrl: { url: 'https://example.test/video', description: '' },
              width: 640,
              height: Number.NaN,
            },
          ],
          contacts: [],
          organizer: {},
          priceInformations: [],
          accessibilityInformation: { description: '', types: '', urls: [] },
        },
        settings: { visible: true, externalId: '', keywords: '', tags: '' },
      } as never)
    ).toEqual({
      title: 'Mediengrenzen',
      dates: [],
      addresses: [],
      mediaContents: [
        {
          captionText: 'Erstes',
          contentType: 'image',
          sourceUrl: { url: 'http://example.test/legacy.jpg', description: 'Altbestand' },
          width: 0,
        },
        {
          captionText: 'Drittes',
          copyright: 'Rechte',
          contentType: 'video',
          sourceUrl: { url: 'https://example.test/video' },
          width: 640,
        },
      ],
      repeat: false,
      recurringWeekdays: [],
      visible: true,
    });
  });

  it('preserves all-day, local-time, and offset-bearing date strings exactly and in order', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: 'Zeitgrenzen',
        basis: {
          categories: [],
          pointOfInterestId: '',
          repeat: false,
          recurring: '',
          recurringType: '',
          recurringInterval: '',
          recurringWeekdays: [],
        },
        content: {
          description: '',
          dates: [
            {
              weekday: ' Samstag ',
              dateStart: '2026-10-24',
              dateEnd: '2026-10-25',
              timeDescription: ' ganztägig ',
              useOnlyTimeDescription: true,
            },
            {
              dateStart: '2026-03-29T00:30:00+01:00',
              dateEnd: '2026-03-29T04:30:00+02:00',
              timeStart: ' 01:30 ',
              timeEnd: '03:30+02:00',
              useOnlyTimeDescription: false,
            },
          ],
          addresses: [],
          urls: [],
          mediaContents: [],
          contacts: [],
          organizer: {},
          priceInformations: [],
          accessibilityInformation: { description: '', types: '', urls: [] },
        },
        settings: { visible: true, externalId: '', keywords: '', tags: '' },
      })
    ).toEqual({
      mediaContents: [],
      title: 'Zeitgrenzen',
      dates: [
        {
          weekday: 'Samstag',
          dateStart: '2026-10-24',
          dateEnd: '2026-10-25',
          timeDescription: 'ganztägig',
          useOnlyTimeDescription: true,
        },
        {
          dateStart: '2026-03-29T00:30:00+01:00',
          dateEnd: '2026-03-29T04:30:00+02:00',
          timeStart: ' 01:30 ',
          timeEnd: '03:30+02:00',
        },
      ],
      addresses: [],
      repeat: false,
      recurringWeekdays: [],
      visible: true,
    });
  });

  it('preserves the order of repeated editorial values and passes compatibility url values through', () => {
    expect(
      mapEventsDetailFormValuesToInput({
        title: 'Reihenfolge',
        basis: {
          categories: [],
          pointOfInterestId: '',
          repeat: true,
          recurring: 'legacy-custom',
          recurringType: 'legacy-type',
          recurringInterval: 'legacy-interval',
          recurringWeekdays: [],
        },
        content: {
          description: '',
          dates: [],
          addresses: [{ city: 'Zuerst' }, { city: 'Danach' }],
          urls: [
            { url: 'ftp://legacy.example.test/first', description: ' Eins ' },
            { url: 'not-a-url', description: ' Zwei ' },
          ],
          mediaContents: [],
          contacts: [{ firstName: 'Zuerst' }, { firstName: 'Danach' }],
          organizer: {},
          priceInformations: [{ name: 'Zuerst' }, { name: 'Danach' }],
          accessibilityInformation: { description: '', types: '', urls: [] },
        },
        settings: { visible: true, externalId: '', keywords: '', tags: 'dritter, erster, zweiter' },
      })
    ).toEqual({
      mediaContents: [],
      title: 'Reihenfolge',
      dates: [],
      addresses: [{ city: 'Zuerst' }, { city: 'Danach' }],
      contacts: [{ firstName: 'Zuerst' }, { firstName: 'Danach' }],
      urls: [
        { url: 'ftp://legacy.example.test/first', description: 'Eins' },
        { url: 'not-a-url', description: 'Zwei' },
      ],
      priceInformations: [{ name: 'Zuerst' }, { name: 'Danach' }],
      repeat: true,
      recurring: 'legacy-custom',
      recurringType: 'legacy-type',
      recurringInterval: 'legacy-interval',
      recurringWeekdays: [],
      tags: ['dritter', 'erster', 'zweiter'],
      visible: true,
    });
  });
});

it('sends an explicitly empty image list so removing the final image survives saving', () => {
  const values = createDefaultEventsDetailFormValues();
  values.content.mediaContents = [];
  expect(mapEventsDetailFormValuesToInput(values)).toHaveProperty('mediaContents', []);
});

it('offers only matching series days including clamped month ends', () => {
  expect(seriesDays('2027-01-06', '2027-02-03', '1', '1', ['2'])).toEqual([
    '2027-01-06',
    '2027-01-13',
    '2027-01-20',
    '2027-01-27',
    '2027-02-03',
  ]);
  expect(seriesDays('2027-01-31', '2027-03-31', '2', '1', [])).toEqual([
    '2027-01-31',
    '2027-02-28',
    '2027-03-28',
  ]);
  expect(seriesDays('2027-01-06', '2027-02-03', '0', '0', [])).toEqual([]);
});

it('copies a template independently without concrete dates, status or source identity', () => {
  const values = mapEventItemToDetailFormValues({
    id: '42',
    title: 'Lesung',
    description: 'Text',
    createdAt: '',
    updatedAt: '',
    contentType: 'events.event-record',
    status: 'published',
    visible: true,
    externalId: 'external',
    pointOfInterestId: '7',
    dates: [{ dateStart: '2027-01-01', timeStart: '14:30' }],
    categories: [{ name: 'Kultur' }],
  });
  const draft = templateDraft(values, []);
  const first = applyTemplate(draft);
  first.values.basis.categories.push('Musik');
  const second = applyTemplate(draft);
  expect(second.values).toMatchObject({
    title: 'Lesung',
    basis: { categories: ['Kultur'], pointOfInterestId: '7' },
    content: { description: 'Text', dates: [{ dateStart: '', dateEnd: '', timeStart: '14:30' }] },
    settings: { visible: false, externalId: '' },
  });
});
