import { normalizeWasteImportPickupDate } from './waste-management-location-tour-pickup-date-import.normalize.js';
import {
  detectWasteImportCsvDelimiter,
  splitCsvLine,
} from './waste-management-location-tour-pickup-date-parser.csv.js';

import type { wasteManagementImportProfileIds } from './waste-management-operations-contract.constants.js';

export type WasteHazardousImportOptions = {
  readonly tourId?: string;
  readonly locations?: Readonly<Record<string, string>>;
  readonly fingerprint?: string;
};

export type WasteHazardousImportLocation = {
  readonly id: string;
  readonly city: string;
  readonly region?: string;
  readonly postalCode?: string;
  readonly street?: string;
  readonly cityWide: boolean;
  readonly houseNumber?: string;
};

export type WasteHazardousImportRow = {
  readonly line: number;
  readonly city: string;
  readonly region?: string;
  readonly postalCode?: string;
  readonly date: string;
  readonly note: string;
};

export type WasteHazardousImportPreview = {
  readonly profileId: typeof wasteManagementImportProfileIds.hazardousCollectionDates;
  readonly tours: readonly { readonly id: string; readonly name: string }[];
  readonly errors: readonly {
    readonly line: number;
    readonly code: 'header' | 'row' | 'year' | 'empty' | 'tour' | 'legacy' | 'duplicate';
  }[];
  readonly year?: string;
  readonly rows: readonly (WasteHazardousImportRow & {
    readonly locationId?: string;
    readonly added?: boolean;
  })[];
  readonly locations: readonly WasteHazardousImportLocation[];
  readonly added: number;
  readonly removed: readonly {
    readonly id: string;
    readonly date: string;
    readonly note: string | null;
    readonly locationIds: readonly string[];
  }[];
  readonly unchanged: number;
  readonly fingerprint?: string;
};

const decodeHazardousCsv = (source: Uint8Array): string => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(source);
  } catch {
    return new TextDecoder('windows-1252').decode(source);
  }
};

const csvRecords = (text: string) => {
  const records: { line: number; text: string }[] = [];
  let quoted = false;
  let start = 0;
  let line = 1;
  let startLine = 1;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '"') quoted = !quoted;
    if (text[index] !== '\n') continue;
    if (!quoted) {
      records.push({ line: startLine, text: text.slice(start, index) });
      start = index + 1;
      startLine = line + 1;
    }
    line += 1;
  }
  records.push({ line: startLine, text: text.slice(start) });
  return { records: records.filter((record) => record.text.trim()), quoted, startLine };
};

const csvLayout = (fields: readonly string[]) => ({
  city: fields.indexOf('ortsteil'),
  date: fields.indexOf('datum'),
  time: fields.findIndex((field) => field === 'zeit' || field === 'uhrzeit'),
  note: fields.indexOf('standort'),
  region: fields.indexOf('region'),
  postalCode: fields.indexOf('plz'),
});

const parseStop = (
  line: number,
  cells: readonly string[],
  layout: ReturnType<typeof csvLayout>
): WasteHazardousImportRow | undefined => {
  const date = normalizeWasteImportPickupDate(cells[layout.date] ?? '');
  const city = cells[layout.city];
  const note = cells[layout.note];
  const clock = /^(\d{1,2}):([0-5]\d)(?:\s*[-–—]\s*(\d{1,2}):([0-5]\d))?(?:\s*Uhr)?$/i.exec(
    cells[layout.time] ?? ''
  );
  if (!date || !city || !note || !clock || Number(clock[1]) > 23 || Number(clock[3] ?? 0) > 23) {
    return undefined;
  }
  const start = `${clock[1].padStart(2, '0')}:${clock[2]}`;
  const period = clock[3] ? `${start} – ${clock[3].padStart(2, '0')}:${clock[4]}` : start;
  return {
    line,
    city,
    date,
    note: `${period} Uhr: ${note}`,
    region: cells[layout.region] || undefined,
    postalCode: cells[layout.postalCode] || undefined,
  };
};

export const parseWasteHazardousImport = (source: Uint8Array) => {
  const { records, quoted, startLine } = csvRecords(
    decodeHazardousCsv(source).replace(/\r\n?/g, '\n')
  );
  const [header, ...data] = records;
  const rows: WasteHazardousImportRow[] = [];
  const errors: WasteHazardousImportPreview['errors'][number][] = [];
  if (!header) return { rows, errors: [{ line: 1, code: 'empty' as const }] };
  const delimiter = detectWasteImportCsvDelimiter(header.text);
  const fields = splitCsvLine(header.text, delimiter).map((field) =>
    field.toLocaleLowerCase('de-DE')
  );
  const layout = csvLayout(fields);
  if (
    [layout.city, layout.date, layout.time, layout.note].includes(-1) ||
    new Set(fields).size !== fields.length
  ) {
    return { rows, errors: [{ line: header.line, code: 'header' as const }] };
  }
  if (quoted) return { rows, errors: [{ line: startLine, code: 'row' as const }] };
  let year: string | undefined;
  for (const record of data) {
    const cells = splitCsvLine(record.text, delimiter);
    const stop = cells.length === fields.length ? parseStop(record.line, cells, layout) : undefined;
    if (!stop) {
      errors.push({ line: record.line, code: 'row' });
      continue;
    }
    year ??= stop.date.slice(0, 4);
    if (!stop.date.startsWith(year)) {
      errors.push({ line: record.line, code: 'year' });
      continue;
    }
    rows.push(stop);
  }
  if (rows.length === 0 && errors.length === 0) errors.push({ line: header.line, code: 'empty' });
  return { rows, errors, year };
};
