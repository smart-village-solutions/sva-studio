import { jobWriteFields } from '../../generated/jobs.js';
import type { SvaMainserverConnectionInput } from '../../types.js';
import type { JobRecord } from '../jobs-contract.js';
import { records, voucherWriteMatches, type RawRecord } from '../vouchers-snapshot.js';
import { buildLogContext, logger } from './observability.js';

/** Once a mutation starts, uncertain outcomes require read-only reconciliation. */
export class JobWriteError extends Error {
  constructor(
    message: string,
    readonly providerId?: string
  ) {
    super(message);
  }
}
export const verifyJobReadback = async (
  readDetail: Promise<Readonly<{ item: RawRecord; data: JobRecord }>>,
  input: Pick<SvaMainserverConnectionInput, 'instanceId'> & Readonly<{
    prepared: { readonly expected: RawRecord };
  }>,
  jobId: string,
  providerId: string | undefined
): Promise<JobRecord> => {
  const result = await readDetail.catch(() => {
    logger.warn('Jobs readback failed', buildLogContext(input, {
      operation: 'job_readback',
      entity_id: jobId,
      reason: 'detail_unavailable',
    }));
    throw new JobWriteError('job_readback_mismatch', jobId);
  });
  const { categories, ...expected } = input.prepared.expected;
  const categoryNames = records(result.item.categories).map((category) => category.name);
  const observed = { ...result.item };
  const expectedDate = expected.publicationDate;
  const observedDate = observed.publicationDate;
  // Mainserver stores publication_date as datetime. Treat midnight of the submitted
  // calendar date as the same value. Preserve strict comparison for full timestamps.
  if (
    typeof expectedDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(expectedDate) &&
    typeof observedDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}[ T]00:00:00(?:\.0+)?(?:Z| UTC| ?[+-]\d{2}:?\d{2})?$/.test(observedDate)
  ) {
    observed.publicationDate = observedDate.slice(0, 10);
  }
  const mismatchedFields = Object.keys(expected).filter(
    (field) => !voucherWriteMatches(
      { [field]: observed[field] },
      { [field]: expected[field] },
      jobWriteFields
    )
  );
  if (!records(categories ?? []).every((category) => categoryNames.includes(category.name))) {
    mismatchedFields.push('categories');
  }
  if (providerId !== result.data.dataProvider?.id) {
    mismatchedFields.push('dataProvider');
  }
  if (mismatchedFields.length > 0) {
    logger.warn('Jobs readback failed', buildLogContext(input, {
      operation: 'job_readback',
      entity_id: jobId,
      reason: 'field_mismatch',
      mismatched_fields: mismatchedFields.join(','),
    }));
    throw new JobWriteError('job_readback_mismatch', jobId);
  }
  return result.data;
};
