import { describe, expect, it } from 'vitest';

import {
  parseWasteManagementDataExchangeJson,
  serializeWasteManagementDataExchangeJson,
} from './waste-management-data-exchange-json.js';
import {
  wasteManagementDataProfileIds,
  type WasteManagementDataFieldValueType,
} from './waste-management-data-exchange.js';
import { wasteManagementDataProfiles } from './waste-management-data-profiles.js';

const exportedAt = '2026-08-16T09:00:00.000Z';

const exampleValue = (valueType: WasteManagementDataFieldValueType, key: string): unknown => {
  switch (valueType) {
    case 'boolean':
      return true;
    case 'date':
      return '2026-08-16';
    case 'integer':
      return 7;
    case 'number':
      return 7.5;
    case 'object':
      return {};
    case 'string':
      return `${key}-value`;
    case 'string-array':
      return [`${key}-value`];
  }
};

describe('Waste data exchange JSON', () => {
  it('roundtrips an explicit cancellation in version 2 and requires a shift date in version 1', () => {
    const cancellation = { entityType: 'tourDateShift', id: 'cancel-1', tourId: 'tour-1',
      originalDate: '2026-06-18', actualDate: null, hasYear: true };
    const base = {
      pluginId: 'waste-management', profileId: 'waste-management.ausweichtermine',
      exportedAt: '2026-06-01T00:00:00Z',
    };
    expect(parseWasteManagementDataExchangeJson({
      ...base, formatVersion: '2.0.0', records: [cancellation],
    })).toMatchObject({ ok: true, envelope: { records: [cancellation] } });
    expect(parseWasteManagementDataExchangeJson({
      ...base, formatVersion: '1.0.0', records: [cancellation],
    })).toMatchObject({ ok: false });
    const shift = { ...cancellation, actualDate: '2026-06-19' };
    expect(parseWasteManagementDataExchangeJson({
      ...base, formatVersion: '1.0.0', records: [shift],
    })).toMatchObject({ ok: true, envelope: { records: [shift] } });
    const { actualDate, ...incomplete } = cancellation;
    expect(parseWasteManagementDataExchangeJson({
      ...base, formatVersion: '2.0.0', records: [incomplete],
    })).toMatchObject({ ok: false });
  });

  it('roundtrips an individual profile with deterministic defaults and nulls', () => {
    const serialized = serializeWasteManagementDataExchangeJson({
      profileId: wasteManagementDataProfileIds.fractions,
      exportedAt,
      records: [
        {
          entityType: 'fraction',
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'RES',
          translations: undefined,
          color: '#112233',
          createdAt: 'sensitive-target-metadata',
        },
      ],
    });

    expect(serialized).not.toContain('createdAt');
    expect(JSON.parse(serialized)).toMatchObject({
      formatVersion: '1.0.0',
      pluginId: 'waste-management',
      profileId: wasteManagementDataProfileIds.fractions,
      records: [
        {
          entityType: 'fraction',
          id: 'fraction-1',
          active: true,
          pdfShortLabel: 'RES',
          translations: null,
          reminderConfig: {
            reminderCount: 'none',
            channels: { push: false, email: false, calendar: false },
          },
        },
      ],
    });
    expect(parseWasteManagementDataExchangeJson(serialized)).toMatchObject({ ok: true });
  });

  it('applies defaults on create but preserves missing values on update', () => {
    const envelope = {
      formatVersion: '1.0.0',
      pluginId: 'waste-management',
      profileId: wasteManagementDataProfileIds.fractions,
      exportedAt,
      records: [
        {
          entityType: 'fraction',
          id: 'fraction-1',
          name: 'Bio',
          pdfShortLabel: 'BIO',
          color: '#00aa00',
        },
      ],
    };

    const createResult = parseWasteManagementDataExchangeJson(envelope);
    expect(createResult).toMatchObject({
      ok: true,
      envelope: { records: [{ active: true }] },
    });
    expect(createResult.ok && createResult.defaultedFields).toEqual([
      'records[0].active',
      'records[0].reminderConfig',
    ]);

    const updateResult = parseWasteManagementDataExchangeJson(envelope, { applyDefaults: false });
    expect(updateResult.ok && updateResult.envelope.records[0]).not.toHaveProperty('active');
  });

  it.each([
    [true, 'published'],
    [false, 'draft'],
  ])('maps a legacy tour active=%s import to %s', (active, status) => {
    const result = parseWasteManagementDataExchangeJson({
      formatVersion: '1.0.0',
      pluginId: 'waste-management',
      profileId: wasteManagementDataProfileIds.tours,
      exportedAt,
      records: [
        {
          entityType: 'tour',
          id: 'tour-1',
          name: 'Tour 1',
          wasteFractionIds: ['fraction-1'],
          active,
        },
      ],
    });

    expect(result).toMatchObject({
      ok: true,
      envelope: { records: [{ status }] },
    });
    expect(result.ok && result.envelope.records[0]).not.toHaveProperty('active');
  });

  it('defaults a new tour without a status to draft', () => {
    const result = parseWasteManagementDataExchangeJson({
      formatVersion: '1.0.0',
      pluginId: 'waste-management',
      profileId: wasteManagementDataProfileIds.tours,
      exportedAt,
      records: [
        {
          entityType: 'tour',
          id: 'tour-1',
          name: 'Tour 1',
          wasteFractionIds: ['fraction-1'],
        },
      ],
    });

    expect(result).toMatchObject({
      ok: true,
      envelope: { records: [{ status: 'draft' }] },
      defaultedFields: ['records[0].status'],
    });
  });

  it('serializes a tour status without the legacy active field', () => {
    const serialized = serializeWasteManagementDataExchangeJson({
      profileId: wasteManagementDataProfileIds.tours,
      exportedAt,
      records: [
        {
          entityType: 'tour',
          id: 'tour-1',
          name: 'Tour 1',
          wasteFractionIds: ['fraction-1'],
          status: 'archived',
        },
      ],
    });

    expect(JSON.parse(serialized)).toMatchObject({
      formatVersion: '2.0.0',
      records: [{ status: 'archived' }],
    });
    expect(serialized).not.toContain('"active"');
  });

  it('does not accept the legacy active field in the current tour profile version', () => {
    expect(
      parseWasteManagementDataExchangeJson({
        formatVersion: '2.0.0',
        pluginId: 'waste-management',
        profileId: wasteManagementDataProfileIds.tours,
        exportedAt,
        records: [
          {
            entityType: 'tour',
            id: 'tour-1',
            name: 'Tour 1',
            wasteFractionIds: ['fraction-1'],
            active: true,
          },
        ],
      })
    ).toMatchObject({
      ok: false,
      issues: [{ code: 'unknown_field', path: 'records[0].active' }],
    });
  });

  it('rejects excluded subscriber-style and technical fields', () => {
    const result = parseWasteManagementDataExchangeJson({
      formatVersion: '1.0.0',
      pluginId: 'waste-management',
      profileId: wasteManagementDataProfileIds.fractions,
      exportedAt,
      records: [
        {
          entityType: 'fraction',
          id: 'fraction-1',
          name: 'Bio',
          pdfShortLabel: 'BIO',
          color: '#00aa00',
          createdAt: '2026-08-16T09:00:00.000Z',
          consentAcceptedAt: '2026-08-16T09:00:00.000Z',
        },
      ],
    });

    expect(result).toMatchObject({
      ok: false,
      issues: [
        { code: 'excluded_field', path: 'records[0].createdAt' },
        { code: 'unknown_field', path: 'records[0].consentAcceptedAt' },
      ],
    });
  });

  it.each([
    ['omitted', {}],
    ['null', { pdfShortLabel: null }],
  ])('accepts an optional PDF short label when it is %s', (_label, optionalFields) => {
    expect(
      parseWasteManagementDataExchangeJson(
        {
          formatVersion: '1.0.0',
          pluginId: 'waste-management',
          profileId: wasteManagementDataProfileIds.fractions,
          exportedAt,
          records: [
            {
              entityType: 'fraction',
              id: 'fraction-1',
              name: 'Bio',
              color: '#00aa00',
              ...optionalFields,
            },
          ],
        },
        { applyDefaults: false }
      )
    ).toMatchObject({
      ok: true,
    });
  });

  it('rejects a wrong profile version and duplicate stable ids', () => {
    expect(
      parseWasteManagementDataExchangeJson({
        formatVersion: '2.0.0',
        pluginId: 'waste-management',
        profileId: wasteManagementDataProfileIds.fractions,
        exportedAt,
        records: [],
      })
    ).toMatchObject({ ok: false, issues: [{ code: 'unsupported_format_version' }] });

    const record = { entityType: 'region', id: 'region-1', name: 'Nord' };
    expect(
      parseWasteManagementDataExchangeJson({
        formatVersion: '1.0.0',
        pluginId: 'waste-management',
        profileId: wasteManagementDataProfileIds.geographyCollectionLocations,
        exportedAt,
        records: [record, record],
      })
    ).toMatchObject({ ok: false, issues: [{ code: 'duplicate_record' }] });
  });

  it('rejects malformed, incomplete, and unsupported envelopes deterministically', () => {
    expect(parseWasteManagementDataExchangeJson('{')).toMatchObject({
      ok: false,
      issues: [{ code: 'invalid_envelope', path: '$', message: 'Ungültiges JSON.' }],
    });
    expect(parseWasteManagementDataExchangeJson(null)).toMatchObject({
      ok: false,
      issues: [{ code: 'invalid_envelope', message: 'JSON-Envelope fehlt.' }],
    });
    expect(parseWasteManagementDataExchangeJson({ formatVersion: '1.0.0' })).toMatchObject({
      ok: false,
      issues: [{ code: 'invalid_envelope', message: 'JSON-Envelope ist unvollständig.' }],
    });
    expect(
      parseWasteManagementDataExchangeJson({
        formatVersion: '1.0.0',
        pluginId: 'waste-management',
        profileId: 'waste-management.unknown',
        exportedAt,
        records: [],
      })
    ).toMatchObject({ ok: false, issues: [{ code: 'unsupported_profile' }] });
  });

  it('rejects unsupported serializer profiles, entities, and incomplete required data', () => {
    expect(() =>
      serializeWasteManagementDataExchangeJson({
        profileId: 'waste-management.unknown' as never,
        exportedAt,
        records: [],
      })
    ).toThrow('unknown_waste_data_profile:waste-management.unknown');
    expect(() =>
      serializeWasteManagementDataExchangeJson({
        profileId: wasteManagementDataProfileIds.fractions,
        exportedAt,
        records: [{ entityType: 'unknown' } as never],
      })
    ).toThrow('unknown_waste_entity:unknown');
    expect(() =>
      serializeWasteManagementDataExchangeJson({
        profileId: wasteManagementDataProfileIds.fractions,
        exportedAt,
        records: [{ entityType: 'fraction', id: 'fraction-1' }],
      })
    ).toThrow('invalid_waste_data_exchange:records[0].name');
  });

  it.each([
    {
      profileId: wasteManagementDataProfileIds.fractions,
      record: {
        entityType: 'fraction',
        id: 'fraction-1',
        name: 'Bio',
        pdfShortLabel: 'BIO',
        color: '#00aa00',
        translations: [],
      },
      path: 'records[0].translations',
    },
    {
      profileId: wasteManagementDataProfileIds.fractions,
      record: {
        entityType: 'fraction',
        id: 'fraction-1',
        name: 'Bio',
        pdfShortLabel: 'BIO',
        color: '#00aa00',
        reminderConfig: { reminderCount: 'once', channels: { push: true } },
      },
      path: 'records[0].reminderConfig',
    },
    {
      profileId: wasteManagementDataProfileIds.tours,
      record: {
        entityType: 'tour',
        id: 'tour-1',
        name: 'Tour 1',
        wasteFractionIds: ['fraction-1'],
        customDates: {},
      },
      path: 'records[0].customDates',
    },
    {
      profileId: wasteManagementDataProfileIds.portableSettings,
      record: { entityType: 'portableSettings', holidayStateCode: 'XX' },
      path: 'records[0].holidayStateCode',
    },
  ])('rejects malformed structured or enumerated field at $path', ({ profileId, record, path }) => {
    expect(
      parseWasteManagementDataExchangeJson(
        {
          formatVersion: '1.0.0',
          pluginId: 'waste-management',
          profileId,
          exportedAt,
          records: [record],
        },
        { applyDefaults: false }
      )
    ).toMatchObject({ ok: false, issues: [{ code: 'invalid_field_type', path }] });
  });

  it('accepts the canonical shapes of structured profile fields', () => {
    expect(
      parseWasteManagementDataExchangeJson(
        {
          formatVersion: '1.0.0',
          pluginId: 'waste-management',
          profileId: wasteManagementDataProfileIds.tours,
          exportedAt,
          records: [
            {
              entityType: 'tour',
              id: 'tour-1',
              name: 'Tour 1',
              wasteFractionIds: ['fraction-1'],
              customDates: [{ date: '2026-08-16', description: 'Sonderleerung' }],
            },
          ],
        },
        { applyDefaults: false }
      )
    ).toMatchObject({ ok: true });

    expect(
      parseWasteManagementDataExchangeJson(
        {
          formatVersion: '1.0.0',
          pluginId: 'waste-management',
          profileId: wasteManagementDataProfileIds.fractions,
          exportedAt,
          records: [
            {
              entityType: 'fraction',
              id: 'fraction-1',
              name: 'Bio',
              pdfShortLabel: 'BIO',
              color: '#00aa00',
              translations: { de: 'Biotonne', en: 'Organic waste' },
              reminderConfig: {
                reminderCount: 'once',
                channels: { push: true, email: false, calendar: false },
                push: {
                  slots: [{ id: 'first', maxLeadDays: 14, defaultLeadDays: 1 }],
                },
              },
            },
          ],
        },
        { applyDefaults: false }
      )
    ).toMatchObject({ ok: true });
  });

  it.each([
    { field: 'translations', value: { de: 1 } },
    { field: 'customDates', value: [null] },
    { field: 'customDates', value: [{ date: '2026-08-16', unexpected: true }] },
    { field: 'customDates', value: [{ date: 'invalid' }] },
    { field: 'customDates', value: [{ date: '2026-08-16', description: 1 }] },
  ])('rejects invalid structured value $field: $value', ({ field, value }) => {
    const isCustomDates = field === 'customDates';
    const profileId = isCustomDates
      ? wasteManagementDataProfileIds.tours
      : wasteManagementDataProfileIds.fractions;
    const record = isCustomDates
      ? {
          entityType: 'tour',
          id: 'tour-1',
          name: 'Tour 1',
          wasteFractionIds: ['fraction-1'],
          [field]: value,
        }
      : {
          entityType: 'fraction',
          id: 'fraction-1',
          name: 'Bio',
          pdfShortLabel: 'BIO',
          color: '#00aa00',
          [field]: value,
        };

    expect(
      parseWasteManagementDataExchangeJson(
        {
          formatVersion: '1.0.0',
          pluginId: 'waste-management',
          profileId,
          exportedAt,
          records: [record],
        },
        { applyDefaults: false }
      )
    ).toMatchObject({
      ok: false,
      issues: [{ code: 'invalid_field_type', path: `records[0].${field}` }],
    });
  });

  it.each([
    {
      reminderCount: 'once',
      channels: { push: true, email: false, calendar: false },
      unexpected: true,
    },
    { reminderCount: 'invalid', channels: { push: true, email: false, calendar: false } },
    {
      reminderCount: 'once',
      channels: { push: true, email: false, calendar: false, unexpected: true },
    },
    { reminderCount: 'once', channels: { push: 'yes', email: false, calendar: false } },
    {
      reminderCount: 'once',
      channels: { push: true, email: false, calendar: false },
      push: { slots: 'invalid' },
    },
    {
      reminderCount: 'once',
      channels: { push: true, email: false, calendar: false },
      push: { slots: [null] },
    },
    {
      reminderCount: 'once',
      channels: { push: true, email: false, calendar: false },
      push: { slots: [{ id: '', maxLeadDays: 14, defaultLeadDays: 1 }] },
    },
    {
      reminderCount: 'once',
      channels: { push: true, email: false, calendar: false },
      push: { slots: [{ id: 'first', maxLeadDays: 0, defaultLeadDays: 1 }] },
    },
    {
      reminderCount: 'once',
      channels: { push: true, email: false, calendar: false },
      push: { slots: [{ id: 'first', maxLeadDays: 14, defaultLeadDays: 15 }] },
    },
  ])('rejects invalid reminder config %#', (reminderConfig) => {
    expect(
      parseWasteManagementDataExchangeJson(
        {
          formatVersion: '1.0.0',
          pluginId: 'waste-management',
          profileId: wasteManagementDataProfileIds.fractions,
          exportedAt,
          records: [
            {
              entityType: 'fraction',
              id: 'fraction-1',
              name: 'Bio',
              pdfShortLabel: 'BIO',
              color: '#00aa00',
              reminderConfig,
            },
          ],
        },
        { applyDefaults: false }
      )
    ).toMatchObject({
      ok: false,
      issues: [{ code: 'invalid_field_type', path: 'records[0].reminderConfig' }],
    });
  });

  it.each([{ wasteFractionIds: [] }, { wasteFractionIds: [''] }])(
    'rejects domain-invalid required tour references: %#',
    (fields) => {
      expect(
        parseWasteManagementDataExchangeJson(
          {
            formatVersion: '1.0.0',
            pluginId: 'waste-management',
            profileId: wasteManagementDataProfileIds.tours,
            exportedAt,
            records: [{ entityType: 'tour', id: 'tour-1', name: 'Tour 1', ...fields }],
          },
          { applyDefaults: false }
        )
      ).toMatchObject({
        ok: false,
        issues: [{ code: 'invalid_field_type', path: 'records[0].wasteFractionIds' }],
      });
    }
  );

  it.each([
    ['recurrence', 'daily'],
    ['reasonType', 'invalid'],
    ['followUpMode', 'invalid'],
  ])('rejects unsupported scheduling enum %s=%s', (field, value) => {
    const isTour = field === 'recurrence';
    const record = isTour
      ? {
          entityType: 'tour',
          id: 'tour-1',
          name: 'Tour 1',
          wasteFractionIds: ['fraction-1'],
          [field]: value,
        }
      : {
          entityType: 'tourDateShift',
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2026-08-16',
          actualDate: '2026-08-17',
          [field]: value,
        };
    expect(
      parseWasteManagementDataExchangeJson(
        {
          formatVersion: '1.0.0',
          pluginId: 'waste-management',
          profileId: isTour
            ? wasteManagementDataProfileIds.tours
            : wasteManagementDataProfileIds.dateShifts,
          exportedAt,
          records: [record],
        },
        { applyDefaults: false }
      )
    ).toMatchObject({
      ok: false,
      issues: [{ code: 'invalid_field_type', path: `records[0].${field}` }],
    });
  });

  it.each(wasteManagementDataProfiles)(
    'roundtrips every offered JSON profile: $profileId',
    (profile) => {
      const records = profile.entities.flatMap((entity) => {
        if (entity.fields.some((field) => field.key === '*')) return [];
        return [
          Object.fromEntries([
            ['entityType', entity.entityType],
            ...entity.fields.flatMap((field) =>
              field.transfer === 'included' && field.input.kind === 'required'
                ? [
                    [
                      field.key,
                      field.valueType === 'string' && field.allowedValues?.[0]
                        ? field.allowedValues[0]
                        : exampleValue(field.valueType, field.key),
                    ] as const,
                  ]
                : []
            ),
          ]),
        ];
      });

      const serialized = serializeWasteManagementDataExchangeJson({
        profileId: profile.profileId,
        exportedAt,
        records,
      });
      const parsed = parseWasteManagementDataExchangeJson(serialized);

      expect(parsed).toMatchObject({ ok: true });
      if (!parsed.ok) return;
      expect(
        serializeWasteManagementDataExchangeJson({
          profileId: profile.profileId,
          exportedAt,
          records: parsed.envelope.records,
        })
      ).toBe(serialized);
    }
  );
});
