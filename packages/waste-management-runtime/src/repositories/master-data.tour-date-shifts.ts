import type {
  WasteDateShiftReasonType,
  WasteTourDateShiftFollowUpMode,
  WasteTourDateShiftListFilter,
  WasteTourDateShiftRecord,
} from '@sva/waste-management-contracts';

import type { SqlExecutor, SqlPrimitive, SqlStatement } from '@sva/data-repositories';
import type { WasteMasterDataRepository } from './master-data.contract.js';

type WasteTourDateShiftRow = {
  readonly id: string;
  readonly tour_id: string;
  readonly original_date: string;
  readonly actual_date: string | null;
  readonly has_year: boolean;
  readonly reason_type: WasteDateShiftReasonType | null;
  readonly reason_key: string | null;
  readonly follow_up_mode: WasteTourDateShiftFollowUpMode | null;
  readonly description: string | null;
  readonly created_at: string;
  readonly updated_at: string;
};

const mapWasteTourDateShiftRow = (row: WasteTourDateShiftRow): WasteTourDateShiftRecord => ({
  id: row.id,
  tourId: row.tour_id,
  originalDate: row.original_date,
  actualDate: row.actual_date,
  hasYear: row.has_year,
  reasonType: row.reason_type ?? undefined,
  reasonKey: row.reason_key ?? undefined,
  followUpMode: row.follow_up_mode ?? undefined,
  description: row.description ?? undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const buildTourDateShiftListStatement = (
  filter: WasteTourDateShiftListFilter = {}
): SqlStatement => {
  const values: SqlPrimitive[] = [];
  const conditions: string[] = [];

  if (filter.tourId?.trim()) {
    values.push(filter.tourId);
    conditions.push(`tour_id = $${values.length}::uuid`);
  }

  if (typeof filter.hasYear === 'boolean') {
    values.push(filter.hasYear);
    conditions.push(`has_year = $${values.length}`);
  }

  return {
    text: `
SELECT
  id::text,
  tour_id::text,
  to_char(original_date, 'YYYY-MM-DD') AS original_date,
  to_char(actual_date, 'YYYY-MM-DD') AS actual_date,
  has_year,
  reason_type,
  reason_key,
  follow_up_mode,
  description,
  created_at::text,
  updated_at::text
FROM waste_tour_date_shifts
${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
ORDER BY original_date ASC, id ASC;
`,
    values,
  };
};

const buildTourDateShiftSelectStatement = (id: string): SqlStatement => ({
  text: `
SELECT
  id::text,
  tour_id::text,
  to_char(original_date, 'YYYY-MM-DD') AS original_date,
  to_char(actual_date, 'YYYY-MM-DD') AS actual_date,
  has_year,
  reason_type,
  reason_key,
  follow_up_mode,
  description,
  created_at::text,
  updated_at::text
FROM waste_tour_date_shifts
WHERE id = $1::uuid
LIMIT 1;
`,
  values: [id],
});

const tourDateShiftInsertSql = `
INSERT INTO waste_tour_date_shifts (
  id,
  tour_id,
  original_date,
  actual_date,
  has_year,
  reason_type,
  reason_key,
  follow_up_mode,
  description
)
VALUES ($1::uuid, $2::uuid, $3::date, $4::date, $5, $6, $7, $8, $9)`;

const buildTourDateShiftValues = (
  input: Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>
): readonly SqlPrimitive[] => [
  input.id,
  input.tourId,
  input.originalDate,
  input.actualDate,
  input.hasYear,
  input.reasonType ?? null,
  input.reasonKey ?? null,
  input.followUpMode ?? null,
  input.description ?? null,
];

const buildTourDateShiftInsertStatement = (
  input: Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>
): SqlStatement => ({
  text: `${tourDateShiftInsertSql};`,
  values: buildTourDateShiftValues(input),
});

const buildTourDateShiftUpsertStatement = (
  input: Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>
): SqlStatement => {
  return {
    text: `${tourDateShiftInsertSql}
ON CONFLICT (id) DO UPDATE
SET tour_id = EXCLUDED.tour_id,
    original_date = EXCLUDED.original_date,
    actual_date = EXCLUDED.actual_date,
    has_year = EXCLUDED.has_year,
    reason_type = EXCLUDED.reason_type,
    reason_key = EXCLUDED.reason_key,
    follow_up_mode = EXCLUDED.follow_up_mode,
    description = EXCLUDED.description,
    updated_at = NOW()
WHERE (waste_tour_date_shifts.actual_date IS NULL) = (EXCLUDED.actual_date IS NULL)
  AND (EXCLUDED.actual_date IS NOT NULL
    OR (waste_tour_date_shifts.tour_id = EXCLUDED.tour_id
      AND waste_tour_date_shifts.original_date = EXCLUDED.original_date));`,
    values: buildTourDateShiftValues(input),
  };
};

const buildTourDateShiftDeleteStatement = (id: string): SqlStatement => ({
  text: `
DELETE FROM waste_tour_date_shifts
WHERE id = $1::uuid;
`,
  values: [id],
});

export const createWasteTourDateShiftRepositoryPart = (
  executor: SqlExecutor
): Pick<
  WasteMasterDataRepository,
  | 'listWasteTourDateShifts'
  | 'listWasteTourDateShiftsByTourId'
  | 'getWasteTourDateShiftById'
  | 'insertWasteTourDateShift'
  | 'upsertWasteTourDateShift'
  | 'deleteWasteTourDateShift'
> => ({
  async listWasteTourDateShifts(filter) {
    const result = await executor.execute<WasteTourDateShiftRow>(
      buildTourDateShiftListStatement(filter)
    );
    return result.rows.map(mapWasteTourDateShiftRow);
  },
  async listWasteTourDateShiftsByTourId(tourId) {
    const result = await executor.execute<WasteTourDateShiftRow>(
      buildTourDateShiftListStatement({ tourId })
    );
    return result.rows.map(mapWasteTourDateShiftRow);
  },
  async getWasteTourDateShiftById(id) {
    const result = await executor.execute<WasteTourDateShiftRow>(
      buildTourDateShiftSelectStatement(id)
    );
    return result.rows[0] ? mapWasteTourDateShiftRow(result.rows[0]) : null;
  },
  async insertWasteTourDateShift(input) {
    await executor.execute(buildTourDateShiftInsertStatement(input));
  },
  async upsertWasteTourDateShift(input) {
    const result = await executor.execute(buildTourDateShiftUpsertStatement(input));
    if (result.rowCount === 0) throw new Error('tour_date_shift_kind_conflict');
  },
  async deleteWasteTourDateShift(id) {
    await executor.execute(buildTourDateShiftDeleteStatement(id));
  },
});

export const wasteTourDateShiftStatements = {
  listWasteTourDateShifts: buildTourDateShiftListStatement,
  getWasteTourDateShiftById: buildTourDateShiftSelectStatement,
  insertWasteTourDateShift: buildTourDateShiftInsertStatement,
  upsertWasteTourDateShift: buildTourDateShiftUpsertStatement,
  deleteWasteTourDateShift: buildTourDateShiftDeleteStatement,
} as const;
