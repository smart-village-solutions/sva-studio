import { describe, expect, it } from 'vitest';
import {
  formatCalendarDate,
  formatLocalDateTime,
  formatTimeOfDay,
  isCalendarDate,
  isInstant,
  isLocalDateTime,
  isTimeOfDay,
} from './temporal.js';

import {
  compactOptionalString,
  contentMediaUploadPhaseMessageKey,
  findHostMediaReferenceAssetId,
  getHostMediaAssetPersistentUrl,
  isSupportedContentMediaUploadFile,
  readHostMediaAssetCopyright,
  readHostMediaAssetFileName,
  readHostMediaAssetTitle,
  toHostMediaFieldOptions,
} from './content-ui-utils.js';
import {
  formatDateTimeInEditorTimeZone,
  formatTechnicalDateTimeInEditorTimeZone,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from './temporal.js';

describe('content-ui-utils', () => {
  it('localizes stored timestamps without relaxing the instant contract', () => {
    const databaseTimestamp = '2026-10-26 10:20:13.777775+00';
    expect(formatDateTimeInEditorTimeZone(databaseTimestamp, 'de-DE')).toBe('26.10.2026, 11:20');
    expect(formatDateTimeInEditorTimeZone(databaseTimestamp, 'en-GB')).toBe('26/10/2026, 11:20');
    expect(formatTechnicalDateTimeInEditorTimeZone('2026-12-03 10:20:13-05:30', 'de-DE')).toContain('03.12.2026, 16:50:13');
    expect(formatDateTimeInEditorTimeZone('2026-10-26 10:20:13')).toBe('2026-10-26 10:20:13');
    expect(isInstant(databaseTimestamp)).toBe(false);
    expect(toDatetimeLocalValue('2026-10-26 10:20:13')).toBe('');
    expect(toDatetimeLocalValue(databaseTimestamp)).toBe('2026-10-26T11:20:13.777');
    expect(fromDatetimeLocalValue('2026-10-26T11:20:13.777', databaseTimestamp)).toBe(
      '2026-10-26T10:20:13.777775+00:00'
    );
  });

  it('compacts optional strings and converts editor timestamps in Europe/Berlin safely', () => {
    expect(compactOptionalString('  Titel  ')).toBe('Titel');
    expect(compactOptionalString('   ')).toBeUndefined();
    expect(compactOptionalString()).toBeUndefined();

    expect(formatDateTimeInEditorTimeZone(undefined)).toBeUndefined();
    expect(formatDateTimeInEditorTimeZone('invalid-date')).toBe('invalid-date');
    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z')).toBe('15.01.2026, 11:15');
    expect(formatDateTimeInEditorTimeZone('2026-07-15T10:15:00.000Z')).toBe('15.07.2026, 12:15');
    expect(formatTechnicalDateTimeInEditorTimeZone('2026-01-15T10:15:23.456Z')).toBe(
      '15.01.2026, 11:15:23,456'
    );

    expect(toDatetimeLocalValue(undefined)).toBe('');
    expect(toDatetimeLocalValue('invalid-date')).toBe('');
    expect(toDatetimeLocalValue('2026-01-15T10:15:00.000Z')).toBe('2026-01-15T11:15');
    expect(toDatetimeLocalValue('2026-07-15T10:15:00.000Z')).toBe('2026-07-15T12:15');

    expect(fromDatetimeLocalValue('')).toBe('');
    expect(fromDatetimeLocalValue('invalid-date')).toBe('');
    expect(fromDatetimeLocalValue('2026-01-15T11:15')).toBe('2026-01-15T10:15:00.000Z');
    expect(fromDatetimeLocalValue('2026-07-15T12:15')).toBe('2026-07-15T10:15:00.000Z');
    expect(fromDatetimeLocalValue('2026-03-29T02:30')).toBe('');
    expect(fromDatetimeLocalValue('2026-10-25T02:30')).toBe('2026-10-25T00:30:00.000Z');
    expect(fromDatetimeLocalValue('2026-10-25T02:30', '2026-10-25T01:30:00.000Z')).toBe(
      '2026-10-25T01:30:00.000Z'
    );
    expect(fromDatetimeLocalValue('2026-10-25T02:30', '2026-10-25T00:30:00.000Z')).toBe(
      '2026-10-25T00:30:00.000Z'
    );
  });

  it('formats timestamps with an explicit locale without shared mutable state', () => {
    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z', 'en-GB')).toBe(
      '15/01/2026, 11:15'
    );
    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z')).toBe('15.01.2026, 11:15');
    expect(formatTechnicalDateTimeInEditorTimeZone('2026-01-15T10:15:23.456Z', 'en-GB')).toBe(
      '15/01/2026, 11:15:23.456'
    );
  });

  it('falls back to the default locale when an invalid locale tag is provided', () => {
    expect(() =>
      formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z', 'invalid locale tag')
    ).not.toThrow();
    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z', 'invalid locale tag')).toBe(
      '15.01.2026, 11:15'
    );
    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z', 'zz-ZZ')).toBe(
      '15.01.2026, 11:15'
    );
  });

  it('infers the editor locale from the document language when no explicit locale is provided', () => {
    const originalDocument = globalThis.document;
    const stubDocument = { documentElement: { lang: 'en' } } as Document;
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: stubDocument,
    });

    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z')).toBe('15/01/2026, 11:15');

    stubDocument.documentElement.lang = 'fr-FR';
    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z')).toContain('2026');

    stubDocument.documentElement.lang = '   ';
    expect(formatDateTimeInEditorTimeZone('2026-01-15T10:15:00.000Z')).toBe('15.01.2026, 11:15');

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: originalDocument,
    });
  });

  it('rejects out-of-range datetime-local values before timezone conversion', () => {
    expect(fromDatetimeLocalValue('2026-13-15T11:15')).toBe('');
    expect(fromDatetimeLocalValue('2026-01-32T11:15')).toBe('');
    expect(fromDatetimeLocalValue('2026-01-15T24:15')).toBe('');
    expect(fromDatetimeLocalValue('2026-01-15T11:60')).toBe('');
    expect(fromDatetimeLocalValue('2026-01-15T11:15', 'not-a-date')).toBe(
      '2026-01-15T10:15:00.000Z'
    );
  });

  it('maps host media options and resolves references by role with fallback behavior', () => {
    expect(
      toHostMediaFieldOptions([
        { id: 'asset-1', metadata: { title: 'Titelbild' } },
        { id: 'asset-1', metadata: { title: 'Titelbild Duplikat' } },
        { id: 'asset-2' },
      ])
    ).toEqual([
      { assetId: 'asset-1', label: 'Titelbild' },
      { assetId: 'asset-2', label: 'asset-2' },
    ]);

    expect(
      findHostMediaReferenceAssetId(
        [
          { assetId: 'asset-1', role: 'teaser_image' },
          { assetId: 'asset-2', role: 'gallery_item' },
        ],
        'gallery_item'
      )
    ).toBe('asset-2');
    expect(
      findHostMediaReferenceAssetId([{ assetId: 'asset-1', role: 'teaser_image' }], 'hero')
    ).toBeNull();
  });

  it('shares image-upload and host-asset presentation semantics across content plugins', () => {
    expect(
      isSupportedContentMediaUploadFile(new File(['image'], 'photo.jpg', { type: 'image/jpeg' }))
    ).toBe(true);
    expect(
      isSupportedContentMediaUploadFile(new File(['image'], 'photo.png', { type: 'image/png' }))
    ).toBe(true);
    expect(
      isSupportedContentMediaUploadFile(new File(['image'], 'photo.webp', { type: 'image/webp' }))
    ).toBe(true);
    expect(
      isSupportedContentMediaUploadFile(new File(['text'], 'notes.txt', { type: 'text/plain' }))
    ).toBe(false);

    expect(contentMediaUploadPhaseMessageKey('idle')).toBeNull();
    expect(contentMediaUploadPhaseMessageKey('initializing')).toBe(
      'messages.mediaUploadInitializing'
    );
    expect(contentMediaUploadPhaseMessageKey('uploading')).toBe('messages.mediaUploadUploading');
    expect(contentMediaUploadPhaseMessageKey('finalizing')).toBe('messages.mediaUploadFinalizing');
    expect(contentMediaUploadPhaseMessageKey('success')).toBe('messages.mediaUploadSuccess');
    expect(contentMediaUploadPhaseMessageKey('error')).toBe('messages.mediaUploadError');

    const asset = {
      id: 'asset-1',
      fileName: ' photo.jpg ',
      previewUrl: ' https://cdn.example.com/photo.jpg ',
      visibility: 'public',
      metadata: { title: ' Titelbild ', copyright: ' Redaktion ' },
    };
    expect(readHostMediaAssetTitle(asset)).toBe('Titelbild');
    expect(readHostMediaAssetFileName(asset)).toBe('photo.jpg');
    expect(readHostMediaAssetCopyright(asset)).toBe('Redaktion');
    expect(getHostMediaAssetPersistentUrl(asset)).toBe('https://cdn.example.com/photo.jpg');

    expect(readHostMediaAssetTitle({ id: 'asset-2', fileName: ' fallback.png ' })).toBe(
      'fallback.png'
    );
    expect(readHostMediaAssetTitle({ id: 'asset-3', fileName: '   ' })).toBe('asset-3');
    expect(readHostMediaAssetCopyright({ id: 'asset-4', metadata: { copyright: 42 } })).toBe('');
    expect(getHostMediaAssetPersistentUrl({ ...asset, visibility: 'protected' })).toBeNull();
    expect(getHostMediaAssetPersistentUrl({ ...asset, previewUrl: '   ' })).toBeNull();
  });
});

describe('calendar dates and local times', () => {
  it('formats calendar days independently of the host time zone', () => {
    expect(formatCalendarDate('2026-01-01', 'de-DE')).toBe('01.01.2026');
    expect(formatCalendarDate('2026-01-01', 'en-GB')).toBe('01/01/2026');
    expect(formatCalendarDate('2026-02-30')).toBe('2026-02-30');
    expect(isCalendarDate('2024-02-29')).toBe(true);
    expect(isCalendarDate('2026-02-29')).toBe(false);
    expect(isCalendarDate('01.01.2026')).toBe(false);
  });
  it('keeps wall-clock times independent of DST and preserves precision', () => {
    expect(formatTimeOfDay('02:30', 'de-DE')).toBe('02:30');
    expect(formatTimeOfDay('02:30:12.123', 'de-DE')).toBe('02:30:12,123');
    expect(isTimeOfDay('24:00')).toBe(false);
    expect(isTimeOfDay('12:60')).toBe(false);
    expect(isTimeOfDay('12:30:45')).toBe(true);
  });
  it('does not apply an offset to a local date/time value', () => {
    expect(formatLocalDateTime('2026-03-29T02:30', 'de-DE')).toBe('29.03.2026, 02:30');
    expect(isLocalDateTime('2026-03-29T02:30Z')).toBe(false);
    expect(isLocalDateTime('2026-02-30T12:00')).toBe(false);
    expect(formatLocalDateTime(undefined)).toBeUndefined();
  });
});

describe('instant precision at the API boundary', () => {
  it('preserves imported seconds and the later occurrence of an ambiguous time', () => {
    expect(fromDatetimeLocalValue('2026-10-25T02:30:45.123', '2026-10-25T01:30:45.123Z')).toBe(
      '2026-10-25T01:30:45.123Z'
    );
    expect(fromDatetimeLocalValue('2026-07-01T12:30:45.123')).toBe('2026-07-01T10:30:45.123Z');
    expect(fromDatetimeLocalValue('2026-07-01T12:30:45')).toBe('2026-07-01T10:30:45.000Z');
    expect(fromDatetimeLocalValue('2026-07-01T12:30:60')).toBe('');
    expect(fromDatetimeLocalValue('2026-03-29T02:30:45')).toBe('');
  });
});

it('recognizes explicit instants and preserves source precision on unchanged serialization', () => {
  expect(isInstant('2026-10-25T01:30:45.123456Z')).toBe(true);
  expect(isInstant('2026-02-30T01:30:00Z')).toBe(false);
  expect(isInstant('2026-10-25T01:30')).toBe(false);
  expect(isInstant('2026-10-25T02:30:00+01:00')).toBe(true);
  expect(toDatetimeLocalValue('2026-10-25T01:30:45.123456Z')).toBe('2026-10-25T02:30:45.123');
  expect(fromDatetimeLocalValue('2026-10-25T02:30:45.123', '2026-10-25T01:30:45.123456Z')).toBe(
    '2026-10-25T01:30:45.123456Z'
  );
});

it('does not interpret an offset-free value using the host time zone', () => {
  expect(formatDateTimeInEditorTimeZone('2026-07-01T12:30', 'de-DE')).toBe('2026-07-01T12:30');
  expect(toDatetimeLocalValue('2026-07-01T12:30')).toBe('');
});

it.each([
  ['2026-07-01T10:30:45.123Z', '2026-07-01T12:30', '2026-07-01T10:30:00.000Z'],
  ['2026-07-01T10:30:45.123Z', '2026-07-01T12:30:45', '2026-07-01T10:30:45.000Z'],
  ['2026-07-01T10:30:00.123Z', '2026-07-01T12:30', '2026-07-01T10:30:00.000Z'],
])('honors clearing displayed seconds or fractions from %s', (reference, local, expected) => {
  expect(fromDatetimeLocalValue(local, reference)).toBe(expected);
});
