import * as wasteOutput from '@sva/waste-management-contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PublicWasteReminderSignupError } from '../server/public-waste-email-reminders.server.js';
import { calculatePublicWasteCalendarEntries } from './public-waste-calendar-occurrences.js';
import {
  handlePublicWasteCalendarRequest,
  handlePublicWasteIcalRequest,
  handlePublicWasteLocationsRequest,
  handlePublicWastePdfRequest,
  handlePublicWasteRegionsRequest,
  handlePublicWasteReminderSignupRequest,
  handlePublicWasteSelectionRequest,
} from './public-waste-endpoints.server.js';
import { createPublicWasteRepository } from './public-waste-repository.server.js';

describe('public waste endpoints', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the next selection step as json', async () => {
    const response = await handlePublicWasteSelectionRequest({
      repository: {
        listSelectionOptions: vi.fn().mockResolvedValue({
          step: 'city',
          options: [{ id: 'c-1', label: 'Musterstadt' }],
        }),
      },
      request: new Request(
        'https://example.invalid/public-waste/selection?regionId=11111111-1111-4111-8111-111111111111'
      ),
    });

    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toEqual({
      status: 'incomplete',
      step: 'city',
      options: [{ id: 'c-1', label: 'Musterstadt' }],
    });
  });

  it('returns the public collection location catalog as json', async () => {
    const items = [
      {
        id: 'region-1:city-1:all:~',
        municipality: { id: 'region-1', name: 'Karstädt' },
        district: { id: 'city-1', name: 'Birkholz' },
        streetOrCollectionDistrict: { id: 'all', name: 'Alle Straßen' },
        houseNumber: { id: 'all', label: 'Alle Hausnummern' },
        mappingComplete: true,
        missingFields: [],
        calendarQuery: { regionId: 'region-1', cityId: 'city-1', streetId: 'all' },
      },
    ];
    const response = await handlePublicWasteLocationsRequest({
      repository: {
        listPublicLocations: vi.fn().mockResolvedValue(items),
      },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toEqual({ items });
  });

  it('returns readable slugs for publicly selectable regions', async () => {
    const response = await handlePublicWasteRegionsRequest({
      repository: {
        listPublicRegions: vi.fn().mockResolvedValue([
          { id: 'region-1', label: 'Amt Bad Wilsnack/Weisen' },
          { id: 'region-2', label: 'Groß Pankow (Prignitz)' },
        ]),
      },
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      items: [
        {
          id: 'region-1',
          label: 'Amt Bad Wilsnack/Weisen',
          slug: 'amt-bad-wilsnack-weisen',
        },
        {
          id: 'region-2',
          label: 'Groß Pankow (Prignitz)',
          slug: 'gross-pankow-prignitz',
        },
      ],
    });
  });

  it('does not publish ambiguous or empty region slugs', async () => {
    const response = await handlePublicWasteRegionsRequest({
      repository: {
        listPublicRegions: vi.fn().mockResolvedValue([
          { id: 'region-1', label: 'Groß Pankow' },
          { id: 'region-2', label: 'Gross Pankow' },
          { id: 'region-3', label: '---' },
          { id: 'region-4', label: 'Amt Meyenburg' },
        ]),
      },
    });

    await expect(response.json()).resolves.toEqual({
      items: [{ id: 'region-4', label: 'Amt Meyenburg', slug: 'amt-meyenburg' }],
    });
  });

  it('returns the resolved calendar model as json', async () => {
    const response = await handlePublicWasteCalendarRequest({
      repository: {
        loadCalendarEntriesForDates: vi.fn().mockResolvedValue(
          new Map([
            [
              '2026-05-18',
              [
                {
                  id: 'pickup-1',
                  date: '2026-05-19',
                  fractionId: 'bio',
                  fractionLabel: 'Bioabfall',
                  note: null,
                },
              ],
            ],
          ])
        ),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
        loadReminderOptions: vi.fn().mockImplementation(async ({ channel }) =>
          channel === 'email'
            ? [
                {
                  id: 'bio',
                  label: 'Bioabfall',
                  color: '#008800',
                  slots: [{ id: 'bio:first', maxLeadDays: 2, defaultLeadDays: 1 }],
                },
              ]
            : [
                {
                  id: 'bio',
                  label: 'Bioabfall',
                  color: '#008800',
                  slots: [{ id: 'bio:calendar:first', maxLeadDays: 2, defaultLeadDays: 1 }],
                },
              ]
        ),
      },
      request: new Request(
        'https://example.invalid/public-waste/calendar?regionId=11111111-1111-4111-8111-111111111111&cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&houseNumberId=44444444-4444-4444-8444-444444444444&referenceDate=2026-05-18'
      ),
      reminderConfig: {
        enabled: true,
        publicSignupEnabled: true,
        transportId: 'mail-1',
        publicBaseUrl: 'https://example.invalid',
        doiConfirmPath: '/erinnerungen/bestaetigen',
        unsubscribePath: '/erinnerungen/abmelden',
        fromName: 'Abfallwirtschaft',
        fromEmail: 'abfall@example.invalid',
        privacyPolicyUrl: 'https://example.invalid/datenschutz',
        imprintUrl: 'https://example.invalid/impressum',
        consentLabel: 'Ich stimme der Verarbeitung meiner Daten zu.',
        consentVersion: 'v1',
        doiSubjectTemplate: 'Bitte E-Mail-Adresse bestätigen',
        doiIntroText: 'Bestätigen Sie Ihre Adresse.',
        doiButtonLabel: 'Jetzt bestätigen',
        reminderSubjectTemplate: 'Erinnerung',
        reminderIntroTemplate: 'Nicht vergessen.',
        unsubscribeLinkLabel: 'Abmelden',
        unsubscribeSuccessHeadline: 'Abgemeldet',
        unsubscribeSuccessBody: 'Sie erhalten keine weiteren E-Mails.',
        maxSubscriptionsPerEmailAndLocation: 3,
        signupRateLimitPerIpPerHour: 10,
        signupRateLimitPerEmailPerHour: 3,
        doiTokenTtlHours: 24,
        pendingSubscriptionTtlHours: 48,
        materializationLookaheadDays: 7,
      },
    });

    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toMatchObject({
      nextPickupDate: '2026-05-19',
      selectionSummary: 'Musterstadt, Hauptstraße 1',
      reminderSignup: {
        enabled: true,
        consentLabel: 'Ich stimme der Verarbeitung meiner Daten zu.',
        privacyPolicyUrl: 'https://example.invalid/datenschutz',
        fractions: [
          {
            id: 'bio',
            label: 'Bioabfall',
            slots: [{ id: 'bio:first', maxLeadDays: 2, defaultLeadDays: 1 }],
          },
        ],
      },
      calendarReminderOptions: {
        fractions: [
          {
            id: 'bio',
            label: 'Bioabfall',
            slots: [{ id: 'bio:calendar:first', maxLeadDays: 2, defaultLeadDays: 1 }],
          },
        ],
      },
    });
  });

  it('advertises full PDF years while keeping the rolling calendar entries unchanged', async () => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            link_id: 'link-1',
            location_id: 'location-1',
            tour_id: 'tour-1',
            tour_name: 'Sonderabfuhr',
            tour_custom_dates: [{ date: '2027-12-01' }],
            fraction_id: 'bio',
            fraction_label: 'Bioabfall',
          },
        ],
      })
      .mockResolvedValue({ rowCount: 0, rows: [] });
    const repository = createPublicWasteRepository({ schemaName: 'waste', execute });
    const response = await handlePublicWasteCalendarRequest({
      repository: {
        ...repository,
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
        loadReminderOptions: vi.fn().mockResolvedValue([]),
      },
      request: new Request(
        'https://example.invalid/public-waste/calendar?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&referenceDate=2026-11-20'
      ),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      nextPickupDate: null,
      listEntries: [],
      fractionOptions: [],
      pdfAvailability: [{ year: 2027, fractionOptions: [{ id: 'bio', label: 'Bioabfall' }] }],
    });
    expect(execute).toHaveBeenCalledTimes(5);
  });

  it('returns a binary pdf for the resolved selection and chosen fractions', async () => {
    const loadBrandingImage = vi.fn().mockResolvedValue({
      width: 2,
      height: 1,
      rgbData: new Uint8Array([255, 255, 255, 0, 0, 0]),
    });
    const response = await handlePublicWastePdfRequest({
      repository: {
        loadCalendarEntries: vi.fn().mockResolvedValue([
          {
            id: 'pickup-1',
            date: '2026-05-19',
            fractionId: 'bio',
            fractionLabel: 'Bioabfall',
            fractionDescription:
              '<p>Küchen- &amp; Gartenabfälle <strong>ohne Kunststoffbeutel</strong>.</p>',
            fractionShortLabel: 'BIO',
            tourName: 'Tour Nord',
            tourDescription: '<p>Behälter am Straßenrand bereitstellen.</p>',
            note: '<p>Bitte Tonne ab 6 Uhr bereitstellen.</p><script>alert("xss")</script>',
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
      },
      request: new Request(
        'https://example.invalid/public-waste/pdf?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&houseNumberId=44444444-4444-4444-8444-444444444444&year=2026&fractionId=bio'
      ),
      loadPdfStaticConfig: vi.fn().mockResolvedValue({
        brandingAssetUrl: 'https://cdn.example/logo.svg',
        contactBlock: 'Abfallberatung 03395 / 1234',
      }),
      loadBrandingImage,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/pdf');
    expect(response.headers.get('content-disposition')).toContain(
      'abfallkalender-2026-musterstadt-hauptstra-e-1.pdf'
    );
    const pdfText = Buffer.from(await response.arrayBuffer()).toString('latin1');
    expect(pdfText).toContain('Abfallkalender 2026');
    expect(pdfText).not.toContain('Küchen- & Gartenabfälle ohne Kunststoffbeutel.');
    expect(pdfText).toContain('Tour Nord - Behälter am Straßenrand bereitstellen.');
    expect(pdfText).toContain('19.05.2026 Tour Nord');
    expect(pdfText).not.toContain('Tour: Tour Nord');
    expect(pdfText).toContain('Bitte Tonne ab 6 Uhr bereitstellen.');
    expect(pdfText).not.toContain('<p>');
    expect(pdfText).not.toContain('&amp;');
    expect(pdfText).not.toContain('alert');
    expect(pdfText).toContain('Abfallberatung 03395 / 1234');
    expect(pdfText).toContain('/Subtype /Image');
    expect(loadBrandingImage).toHaveBeenCalledWith({
      assetUrl: 'https://cdn.example/logo.svg',
      requestUrl:
        'https://example.invalid/public-waste/pdf?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&houseNumberId=44444444-4444-4444-8444-444444444444&year=2026&fractionId=bio',
    });
    expect(pdfText).not.toContain('Stand ');
    expect(pdfText).not.toContain('Alle wirksamen Fraktionen und Verschiebungen sind enthalten.');
  });

  it.each([
    { streetId: 'all', location: 'Alle Straßen' },
    { streetId: '33333333-3333-4333-8333-333333333333', location: 'Bergstraße' },
  ])(
    'includes every distinct stop in the PDF for all six fractions ($location)',
    async ({ streetId, location }) => {
      const fractionIds = ['sm', 'bio', 'paper', 'glass', 'residual', 'packaging'];
      const collection = {
        date: '2026-09-08',
        fractionId: 'sm',
        fractionLabel: 'Schadstoffmobil',
        fractionShortLabel: 'SM',
        tourName: 'Schadstoffmobil',
      };
      const firstStop = { ...collection, id: 'sm-1', note: '09:00 Uhr, Rathausplatz.' };
      const response = await handlePublicWastePdfRequest({
        repository: {
          loadCalendarEntries: vi.fn().mockResolvedValue([
            ...fractionIds.slice(1).map((fractionId, index) => ({
              id: `pickup-${index}`,
              date: `2026-09-0${index + 1}`,
              fractionId,
              fractionLabel: fractionId,
              isShifted: index === 0,
              note: null,
            })),
            firstStop,
            { ...firstStop, id: 'sm-1-projected' },
            { ...collection, id: 'sm-2', note: '10:00 Uhr, Feuerwehr.' },
            { ...collection, id: 'sm-3', note: '11:00 Uhr, Betriebshof.' },
            { ...collection, id: 'sm-prev', date: '2025-09-08', note: 'Termin im Vorjahr.' },
          ]),
          loadSelectionSummary: vi.fn().mockResolvedValue(`Musterstadt, ${location}`),
        },
        request: new Request(
          `https://example.invalid/public-waste/pdf?cityId=22222222-2222-4222-8222-222222222222&streetId=${streetId}&year=2026` +
            fractionIds.map((fractionId) => `&fractionId=${fractionId}`).join('')
        ),
        loadPdfStaticConfig: vi.fn().mockResolvedValue({}),
      });

      expect(response.status).toBe(200);
      const pdfText = Buffer.from(await response.arrayBuffer()).toString('latin1');
      expect(
        pdfText.match(/08\.09\.2026 Schadstoffmobil - 09:00 Uhr, Rathausplatz\./g)
      ).toHaveLength(1);
      expect(pdfText).toContain('08.09.2026 Schadstoffmobil - 10:00 Uhr, Feuerwehr.');
      expect(pdfText).toContain('08.09.2026 Schadstoffmobil - 11:00 Uhr, Betriebshof.');
      expect(pdfText).not.toContain('Termin im Vorjahr.');
    }
  );

  it('uses the same resolved calendar entries for web and PDF before export filters', async () => {
    const entries = [
      {
        id: 'pickup-bio',
        date: '2026-05-19',
        fractionId: 'bio',
        fractionLabel: 'Bioabfall',
        fractionShortLabel: 'BIO',
        note: null,
      },
      {
        id: 'pickup-paper',
        date: '2026-05-20',
        fractionId: 'paper',
        fractionLabel: 'Papier',
        fractionShortLabel: 'PAP',
        note: null,
      },
    ];
    const loadCalendarEntries = vi.fn().mockResolvedValue(entries);
    const loadCalendarEntriesForDates = vi
      .fn()
      .mockResolvedValue(new Map([['2026-01-01', entries]]));
    const loadSelectionSummary = vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1');
    const selectionQuery =
      'cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&houseNumberId=44444444-4444-4444-8444-444444444444';

    const webResponse = await handlePublicWasteCalendarRequest({
      repository: {
        loadCalendarEntriesForDates,
        loadSelectionSummary,
        loadReminderOptions: vi.fn().mockResolvedValue([]),
      },
      request: new Request(
        `https://example.invalid/public-waste/calendar?${selectionQuery}&referenceDate=2026-01-01`
      ),
    });
    const webPayload = (await webResponse.json()) as { readonly listEntries: readonly unknown[] };

    const buildDocumentSpy = vi.spyOn(wasteOutput, 'buildWasteCalendarPdfDocument');
    const pdfResponse = await handlePublicWastePdfRequest({
      repository: { loadCalendarEntries, loadSelectionSummary },
      request: new Request(
        `https://example.invalid/public-waste/pdf?${selectionQuery}&year=2026&fractionId=bio`
      ),
      loadPdfStaticConfig: vi.fn().mockResolvedValue({}),
    });

    expect(webPayload.listEntries).toEqual(entries);
    expect(pdfResponse.status).toBe(200);
    expect(loadCalendarEntriesForDates).toHaveBeenCalledWith({
      selection: {
        cityId: '22222222-2222-4222-8222-222222222222',
        streetId: '33333333-3333-4333-8333-333333333333',
        houseNumberId: '44444444-4444-4444-8444-444444444444',
      },
      referenceDates: ['2026-01-01', '2025-12-31', '2026-12-31', '2027-12-31'],
    });
    expect(loadCalendarEntries).toHaveBeenCalledWith({
      selection: {
        cityId: '22222222-2222-4222-8222-222222222222',
        streetId: '33333333-3333-4333-8333-333333333333',
        houseNumberId: '44444444-4444-4444-8444-444444444444',
      },
      referenceDate: '2026-12-31',
    });
    expect(buildDocumentSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        pickups: [
          expect.objectContaining({
            date: '2026-05-19',
            fractions: [expect.objectContaining({ id: 'bio', shortLabel: 'BIO' })],
          }),
        ],
      })
    );
  });

  it('includes a pickup advanced from January in the PDF for the previous year', async () => {
    const buildDocumentSpy = vi.spyOn(wasteOutput, 'buildWasteCalendarPdfDocument');
    const response = await handlePublicWastePdfRequest({
      repository: {
        loadCalendarEntries: (query) =>
          Promise.resolve(
            calculatePublicWasteCalendarEntries({
              ...query,
              linkedTours: [
                {
                  linkId: 'link-1',
                  locationId: 'location-1',
                  tour: {
                    id: 'tour-1',
                    name: 'Biotour',
                    recurrence: 'weekly',
                    firstDate: '2027-01-02',
                    endDate: '2027-01-02',
                    fractions: [{ id: 'bio', label: 'Bioabfall' }],
                  },
                },
              ],
              tourDateShifts: [
                {
                  id: 'shift-1',
                  tourId: 'tour-1',
                  originalDate: '2027-01-02',
                  actualDate: '2026-12-31',
                  hasYear: true,
                },
              ],
              globalDateShifts: [],
            })
          ),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
      },
      request: new Request(
        'https://example.invalid/public-waste/pdf?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&year=2026&fractionId=bio'
      ),
      loadPdfStaticConfig: vi.fn().mockResolvedValue({}),
    });

    expect(response.status).toBe(200);
    expect(buildDocumentSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        year: 2026,
        pickups: [
          expect.objectContaining({
            date: '2026-12-31',
            fractions: [expect.objectContaining({ id: 'bio', isShifted: true })],
          }),
        ],
      })
    );
  });

  it('deduplicates fractions per pickup date before rendering the pdf payload', async () => {
    const buildDocumentSpy = vi.spyOn(wasteOutput, 'buildWasteCalendarPdfDocument');

    await handlePublicWastePdfRequest({
      repository: {
        loadCalendarEntries: vi.fn().mockResolvedValue([
          {
            id: 'pickup-1',
            date: '2026-05-19',
            fractionId: 'bio',
            fractionLabel: 'Bioabfall',
            fractionShortLabel: 'BIO',
            note: null,
          },
          {
            id: 'pickup-2',
            date: '2026-05-19',
            fractionId: 'bio',
            fractionLabel: 'Bioabfall',
            fractionShortLabel: 'BIO',
            isShifted: true,
            note: null,
          },
          {
            id: 'pickup-3',
            date: '2026-05-19',
            fractionId: 'paper',
            fractionLabel: 'Papier',
            fractionShortLabel: 'PAP',
            note: null,
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
      },
      request: new Request(
        'https://example.invalid/public-waste/pdf?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&year=2026&fractionId=bio&fractionId=paper'
      ),
      loadPdfStaticConfig: vi.fn().mockResolvedValue({}),
    });

    expect(buildDocumentSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        legendHints: [],
        pickups: [
          {
            date: '2026-05-19',
            fractions: [
              expect.objectContaining({
                id: 'bio',
                isShifted: true,
              }),
              expect.objectContaining({
                id: 'paper',
              }),
            ],
          },
        ],
      })
    );
  });

  it('omits the same cancelled pickup from the web calendar, PDF and iCal', async () => {
    const loadCalendarEntries = ({ selection }: Pick<Parameters<typeof calculatePublicWasteCalendarEntries>[0], 'selection'>) =>
      Promise.resolve(calculatePublicWasteCalendarEntries({
        selection, referenceDate: '2026-06-01',
        linkedTours: [{
          linkId: 'link', locationId: 'location', tour: {
            id: 'tour', name: 'Bio', recurrence: 'weekly',
            firstDate: '2026-06-18', endDate: '2026-06-25',
            fractions: [{ id: 'bio', label: 'Bioabfall' }],
          },
        }],
        tourDateShifts: [
          { id: 'shift', tourId: 'tour', originalDate: '2026-06-18', actualDate: '2026-06-19', hasYear: true },
          { id: 'cancel', tourId: 'tour', originalDate: '2026-06-18', actualDate: null, hasYear: true },
        ],
        globalDateShifts: [],
      }));
    const repository = {
      loadCalendarEntries,
      loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt'),
      loadReminderOptions: vi.fn().mockResolvedValue([]),
    };
    const selection = 'cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&houseNumberId=44444444-4444-4444-8444-444444444444';
    const buildDocument = vi.spyOn(wasteOutput, 'buildWasteCalendarPdfDocument');
    const [web, pdf, ical] = await Promise.all([
      handlePublicWasteCalendarRequest({
        repository: {
          ...repository,
          loadCalendarEntriesForDates: async ({ selection, referenceDates }) =>
            new Map(await Promise.all(referenceDates.map(async (date) =>
              [date, await loadCalendarEntries({ selection })] as const
            ))),
        },
        request: new Request(`https://example.invalid/public-waste/calendar?${selection}&referenceDate=2026-06-01`),
      }),
      handlePublicWastePdfRequest({
        repository, request: new Request(`https://example.invalid/public-waste/pdf?${selection}&year=2026&fractionId=bio`),
        loadPdfStaticConfig: vi.fn().mockResolvedValue({}),
      }),
      handlePublicWasteIcalRequest({
        repository, request: new Request(`https://example.invalid/public-waste/calendar.ics?${selection}`),
      }),
    ]);
    expect(web.status).toBe(200);
    expect(pdf.status).toBe(200);
    expect(ical.status).toBe(200);
    expect((await web.json() as { listEntries: Array<{ date: string }> }).listEntries.map((entry) => entry.date))
      .toEqual(['2026-06-25']);
    expect(buildDocument).toHaveBeenCalledWith(expect.objectContaining({
      pickups: [expect.objectContaining({ date: '2026-06-25' })],
    }));
    const feed = await ical.text();
    expect(feed).toContain('DTSTART;VALUE=DATE:20260625');
    expect(feed).not.toMatch(/DTSTART;VALUE=DATE:2026061[89]/);
  });

  it('returns an iCal feed for the resolved calendar request', async () => {
    const response = await handlePublicWasteIcalRequest({
      repository: {
        loadCalendarEntries: vi.fn().mockResolvedValue([
          {
            id: 'pickup-1',
            date: '2026-05-19',
            fractionId: 'bio',
            fractionLabel: 'Bioabfall',
            fractionDescription: '<p>Bioabfall aus Küche &amp; Garten.</p>',
            tourDescription: '<p><strong>Regelabfuhr</strong> für die Innenstadt.</p>',
            note: '<p>Bitte Tonne ab 6 Uhr bereitstellen.</p><ul><li>Keine Säcke</li></ul><p><a href="https://example.org/hinweise">Mehr Infos</a></p><script>alert(1)</script>',
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
        loadReminderOptions: vi.fn().mockResolvedValue([]),
      },
      request: new Request(
        'https://example.invalid/public-waste/calendar.ics?regionId=11111111-1111-4111-8111-111111111111&cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&houseNumberId=44444444-4444-4444-8444-444444444444&calendarName=Musterstadt'
      ),
    });

    expect(response.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="abfallkalender.ics"');
    const body = (await response.text()).replace(/\r\n /g, '');
    expect(body).toContain('DESCRIPTION:Abholort: Musterstadt\\, Hauptstraße 1');
    expect(body).toContain(
      'DESCRIPTION:Fraktion: Bioabfall aus Küche & Garten.\\nTour: Regelabfuhr für die Innenstadt.\\nHinweis: Bitte Tonne ab 6 Uhr bereitstellen.\\n\\n- Keine Säcke\\n\\nMehr Infos [https://example.org/hinweise]'
    );
    expect(body).not.toContain('<p>');
    expect(body).not.toContain('<script>');
    expect(body).not.toContain('alert(1)');
  });

  it('keeps the public default iCal as an all-fractions feed without calendar alarms', async () => {
    const input = {
      repository: {
        loadCalendarEntries: vi.fn().mockResolvedValue([
          {
            id: 'tour-1:2026-05-19:location-1',
            date: '2026-05-19',
            fractionId: 'bio',
            fractionLabel: 'Bioabfall',
            note: null,
          },
          {
            id: 'tour-2:2026-05-20:location-1',
            date: '2026-05-20',
            fractionId: 'paper',
            fractionLabel: 'Papier',
            note: null,
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
        loadReminderOptions: vi.fn().mockResolvedValue([]),
      },
      request: new Request(
        'https://example.invalid/public-waste/calendar.ics?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&calendarName=Musterstadt'
      ),
    };

    const response = await handlePublicWasteIcalRequest(input);
    const body = await response.text();
    const uids = body.match(/^UID:[a-f0-9]{64}\r$/gm) ?? [];
    expect(uids).toHaveLength(2);
    expect(new Set(uids).size).toBe(2);
    const repeatedResponse = await handlePublicWasteIcalRequest(input);
    expect((await repeatedResponse.text()).match(/^UID:[a-f0-9]{64}\r$/gm)).toEqual(uids);
    expect(body).toContain('SUMMARY:Bioabfall');
    expect(body).toContain('SUMMARY:Papier');
    expect(body.match(/\r\nLOCATION:Musterstadt\\, Hauptstraße 1\r\n/g)).toHaveLength(2);
    expect(body.match(/\r\nTRANSP:TRANSPARENT\r\n/g)).toHaveLength(2);
    expect(body).not.toContain('BEGIN:VALARM');
  });

  it('suppresses duplicate event description texts across fraction, tour and note parts', async () => {
    const response = await handlePublicWasteIcalRequest({
      repository: {
        loadCalendarEntries: vi.fn().mockResolvedValue([
          {
            id: 'pickup-1',
            date: '2026-05-19',
            fractionId: 'bio',
            fractionLabel: 'Bioabfall',
            fractionDescription: '<p>Bereitstellung am Vorabend.</p>',
            tourDescription: '<strong>Bereitstellung am Vorabend.</strong>',
            note: 'Bereitstellung am Vorabend.',
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
        loadReminderOptions: vi.fn().mockResolvedValue([]),
      },
      request: new Request(
        'https://example.invalid/public-waste/calendar.ics?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&calendarName=Musterstadt'
      ),
    });

    const body = await response.text();
    expect(body).toContain('DESCRIPTION:Fraktion: Bereitstellung am Vorabend.');
    expect(body).not.toContain('\\nTour: Bereitstellung am Vorabend.');
    expect(body).not.toContain('\\nHinweis: Bereitstellung am Vorabend.');
  });

  it.each([
    ['', 'TRIGGER:-P1DT6H', 200],
    ['&reminderTiming=bio|0|09:00', 'TRIGGER;VALUE=DATE-TIME:20260519T070000Z', 200],
    ['&reminderTiming=bio|4|09:00', '', 400],
    ['&reminderTiming=bio|0|24:00', '', 400],
    ['&reminderTiming=paper|0|09:00', '', 400],
    ['&reminderTiming=bio|bio:calendar:second|0|09:00', '', 400],
    ['&reminderItem=bio|bio:calendar:first', '', 400],
    [
      '&reminderItem=bio|bio:calendar:second&reminderTiming=bio|bio:calendar:second|3|09:00',
      '',
      400,
    ],
    [
      '&reminderItem=bio|bio:calendar:second&reminderTiming=bio|bio:calendar:first|0|09:00&reminderTiming=bio|bio:calendar:second|1|17:45',
      'TRIGGER;VALUE=DATE-TIME:20260519T070000Z',
      200,
      'TRIGGER;VALUE=DATE-TIME:20260518T154500Z',
    ],
  ])('validates reminder timing (%s)', async (timing, trigger, status, secondTrigger?: string) => {
    const response = await handlePublicWasteIcalRequest({
      repository: {
        loadCalendarEntries: vi.fn().mockResolvedValue([
          {
            id: 'pickup-1',
            date: '2026-05-19',
            fractionId: 'bio',
            fractionLabel: 'Bioabfall',
            note: null,
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Musterstadt, Hauptstraße 1'),
        loadReminderOptions: vi.fn().mockResolvedValue([
          {
            id: 'bio',
            label: 'Bioabfall',
            slots: [
              { id: 'bio:calendar:first', maxLeadDays: 3, defaultLeadDays: 2 },
              { id: 'bio:calendar:second', maxLeadDays: 2, defaultLeadDays: 1 },
            ],
          },
        ]),
      },
      request: new Request(
        'https://example.invalid/public-waste/calendar.ics?cityId=22222222-2222-4222-8222-222222222222&streetId=33333333-3333-4333-8333-333333333333&calendarName=Musterstadt&fractionId=bio&reminderItem=bio|bio:calendar:first' + timing
      ),
    });

    expect(response.status).toBe(status);
    if (trigger) {
      const body = await response.text();
      expect(body.match(/BEGIN:VALARM/gu)).toHaveLength(secondTrigger ? 2 : 1);
      if (secondTrigger) expect(body).toContain(secondTrigger + '\r\n');
      expect(body).toContain(trigger + '\r\n');
      expect(body).toContain('DESCRIPTION:Erinnerung: Bioabfall');
    }
  });

  it('accepts the catch-all street sentinel for resolved calendar requests', async () => {
    const loadCalendarEntriesForDates = vi.fn().mockResolvedValue(new Map());
    const loadSelectionSummary = vi.fn().mockResolvedValue('Musterstadt, Alle Straßen');

    const response = await handlePublicWasteCalendarRequest({
      repository: {
        loadCalendarEntriesForDates,
        loadSelectionSummary,
        loadReminderOptions: vi.fn().mockResolvedValue([]),
      },
      request: new Request(
        'https://example.invalid/public-waste/calendar?cityId=22222222-2222-4222-8222-222222222222&streetId=all&referenceDate=2026-05-18'
      ),
    });

    expect(response.status).toBe(200);
    expect(loadCalendarEntriesForDates).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: expect.objectContaining({
          streetId: 'all',
        }),
      })
    );
  });

  it('returns a generic invalid_request payload for malformed selection queries', async () => {
    const response = await handlePublicWasteSelectionRequest({
      repository: {
        listSelectionOptions: vi.fn(),
      },
      request: new Request('https://example.invalid/public-waste/selection?regionId=not-a-uuid'),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'Ungültige Anfrage.',
    });
  });

  it.each([
    { timing: undefined, status: 200 },
    { timing: { leadDays: 0, time: '09:00' }, status: 200 },
    { timing: { leadDays: 3, time: '09:00' }, status: 400 },
    { timing: { leadDays: 1, time: '24:00' }, status: 400 },
    { timing: { leadDays: 0.5, time: '09:00' }, status: 400 },
  ])('validates e-mail signup timing $timing', async ({ timing, status }) => {
    const submitReminderSignup = vi.fn().mockResolvedValue({
      status: 'pending',
      headline: 'Bestätigungslink versendet',
      message: 'Bitte prüfen Sie Ihr E-Mail-Postfach.',
    });

    const response = await handlePublicWasteReminderSignupRequest({
      repository: {
        loadReminderOptions: vi.fn().mockResolvedValue([
          {
            id: 'bio',
            label: 'Bioabfall',
            slots: [{ id: 'bio:first', maxLeadDays: 2, defaultLeadDays: 1 }],
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Perleberg, Ackerstr. 12'),
      },
      request: new Request('https://example.invalid/api/public-waste/reminder-signups', {
        method: 'POST',
        body: JSON.stringify({
          selection: {
            cityId: '22222222-2222-4222-8222-222222222222',
            streetId: '33333333-3333-4333-8333-333333333333',
          },
          email: 'person@example.invalid',
          items: [{ fractionId: 'bio', slotId: 'bio:first', ...(timing ? { timing } : {}) }],
          consentAccepted: true,
        }),
        headers: {
          'content-type': 'application/json',
        },
      }),
      reminderConfig: {
        enabled: true,
        publicSignupEnabled: true,
        transportId: 'mail-1',
        publicBaseUrl: 'https://example.invalid',
        doiConfirmPath: '/erinnerungen/bestaetigen',
        unsubscribePath: '/erinnerungen/abmelden',
        fromName: 'Abfallwirtschaft',
        fromEmail: 'abfall@example.invalid',
        privacyPolicyUrl: 'https://example.invalid/datenschutz',
        imprintUrl: 'https://example.invalid/impressum',
        consentLabel: 'Ich stimme der Verarbeitung meiner Daten zu.',
        consentVersion: 'v1',
        doiSubjectTemplate: 'Bitte E-Mail-Adresse bestätigen',
        doiIntroText: 'Bestätigen Sie Ihre Adresse.',
        doiButtonLabel: 'Jetzt bestätigen',
        reminderSubjectTemplate: 'Erinnerung',
        reminderIntroTemplate: 'Nicht vergessen.',
        unsubscribeLinkLabel: 'Abmelden',
        unsubscribeSuccessHeadline: 'Abgemeldet',
        unsubscribeSuccessBody: 'Sie erhalten keine weiteren E-Mails.',
        maxSubscriptionsPerEmailAndLocation: 3,
        signupRateLimitPerIpPerHour: 10,
        signupRateLimitPerEmailPerHour: 3,
        doiTokenTtlHours: 24,
        pendingSubscriptionTtlHours: 48,
        materializationLookaheadDays: 7,
      },
      submitReminderSignup,
    });

    expect(response.status).toBe(status);
    if (status === 400) {
      expect(submitReminderSignup).not.toHaveBeenCalled();
      return;
    }
    await expect(response.json()).resolves.toEqual({
      status: 'pending',
      headline: 'Bestätigungslink versendet',
      message: 'Bitte prüfen Sie Ihr E-Mail-Postfach.',
    });
    expect(submitReminderSignup).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          email: 'person@example.invalid',
          items: [{ fractionId: 'bio', slotId: 'bio:first', ...(timing ? { timing } : {}) }],
        }),
      })
    );
  });

  it('returns 429 when the reminder signup is rate limited', async () => {
    const submitReminderSignup = vi.fn().mockRejectedValue(
      new PublicWasteReminderSignupError({
        code: 'rate_limited',
        message: 'Zu viele Anfragen in kurzer Zeit. Bitte versuchen Sie es später erneut.',
        status: 429,
        retryAfterSeconds: 3600,
      })
    );

    const response = await handlePublicWasteReminderSignupRequest({
      repository: {
        loadReminderOptions: vi.fn().mockResolvedValue([
          {
            id: 'bio',
            label: 'Bioabfall',
            slots: [{ id: 'bio:first', maxLeadDays: 2, defaultLeadDays: 1 }],
          },
        ]),
        loadSelectionSummary: vi.fn().mockResolvedValue('Perleberg, Ackerstr. 12'),
      },
      request: new Request('https://example.invalid/api/public-waste/reminder-signups', {
        method: 'POST',
        body: JSON.stringify({
          selection: {
            cityId: '22222222-2222-4222-8222-222222222222',
            streetId: '33333333-3333-4333-8333-333333333333',
          },
          email: 'person@example.invalid',
          items: [{ fractionId: 'bio', slotId: 'bio:first' }],
          consentAccepted: true,
        }),
        headers: {
          'content-type': 'application/json',
        },
      }),
      reminderConfig: {
        enabled: true,
        publicSignupEnabled: true,
        transportId: 'mail-1',
        publicBaseUrl: 'https://example.invalid',
        doiConfirmPath: '/erinnerungen/bestaetigen',
        unsubscribePath: '/erinnerungen/abmelden',
        fromName: 'Abfallwirtschaft',
        fromEmail: 'abfall@example.invalid',
        privacyPolicyUrl: 'https://example.invalid/datenschutz',
        imprintUrl: 'https://example.invalid/impressum',
        consentLabel: 'Ich stimme der Verarbeitung meiner Daten zu.',
        consentVersion: 'v1',
        doiSubjectTemplate: 'Bitte E-Mail-Adresse bestätigen',
        doiIntroText: 'Bestätigen Sie Ihre Adresse.',
        doiButtonLabel: 'Jetzt bestätigen',
        reminderSubjectTemplate: 'Erinnerung',
        reminderIntroTemplate: 'Nicht vergessen.',
        unsubscribeLinkLabel: 'Abmelden',
        unsubscribeSuccessHeadline: 'Abgemeldet',
        unsubscribeSuccessBody: 'Sie erhalten keine weiteren E-Mails.',
        maxSubscriptionsPerEmailAndLocation: 3,
        signupRateLimitPerIpPerHour: 10,
        signupRateLimitPerEmailPerHour: 3,
        doiTokenTtlHours: 24,
        pendingSubscriptionTtlHours: 48,
        materializationLookaheadDays: 7,
      },
      submitReminderSignup,
    });

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('3600');
  });
});
