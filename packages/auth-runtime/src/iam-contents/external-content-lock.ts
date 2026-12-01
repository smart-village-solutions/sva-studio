import { createPoolResolver, withResolvedInstanceDb } from '../db.js';
import { getIamDatabaseUrl } from '../runtime-secrets.js';

// Waiting for an advisory lock must not occupy the pool used by the protected work.
const resolveExternalMutationLockPool = createPoolResolver(getIamDatabaseUrl);

export const withExternalContentMutationLock = async <T>(input: {
  readonly instanceId: string;
  readonly referenceId: string;
  readonly execute: () => Promise<T>;
}): Promise<T> =>
  withResolvedInstanceDb(resolveExternalMutationLockPool, input.instanceId, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2));', [
      input.instanceId,
      input.referenceId,
    ]);
    return input.execute();
  });
