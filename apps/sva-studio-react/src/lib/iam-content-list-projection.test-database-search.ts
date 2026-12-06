import type { TestProjectionRow } from './iam-content-list-projection.test-database-types.js';

const searchableColumns: Readonly<Record<string, (row: TestProjectionRow) => string>> = {
  'projection.title': (row) => row.title,
  'projection.content_type': (row) => row.content_type,
  'projection.author_display_name': (row) => row.author_display_name,
  'projection.payload_json::text': (row) => JSON.stringify(row.payload_json),
};

const readQueryParam = (
  text: string,
  values: readonly unknown[] | undefined,
  pattern: RegExp
): string | null => {
  const match = text.match(pattern);
  const value = match ? values?.[Number(match[1]) - 1] : undefined;
  return typeof value === 'string' ? value : null;
};

const matchesSearchTerm = (row: TestProjectionRow, text: string, likePattern: string): boolean => {
  const term = likePattern.slice(1, -1);
  return Object.entries(searchableColumns).some(
    ([column, read]) =>
      text.includes(`LOWER(${column}) LIKE`) && read(row).toLowerCase().includes(term)
  );
};

/** Mirrors the status and search conditions of the projection list SQL. */
export const applyStatusAndSearchFilters = (
  rows: readonly TestProjectionRow[],
  text: string,
  values: readonly unknown[] | undefined
): TestProjectionRow[] => {
  const status = readQueryParam(text, values, /projection\.status = \$(\d+)/);
  const searchPattern = readQueryParam(
    text,
    values,
    /LOWER\(projection\.(?:title|content_type|author_display_name|payload_json::text)\) LIKE \$(\d+)/
  );
  return rows.filter(
    (row) =>
      (status === null || row.status === status) &&
      (searchPattern === null || matchesSearchTerm(row, text, searchPattern))
  );
};
