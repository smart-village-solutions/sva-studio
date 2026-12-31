import { channel } from 'node:diagnostics_channel';

import { describe, expect, it, vi } from 'vitest';

import {
  closeSsfDatabasePoolForShutdown,
  readSsfDatabaseConfig,
  readSsfRootDatabaseConfig,
  resolveSsfDatabasePool,
  resolveSsfRootDatabasePool,
  SSF_DATABASE_IDLE_CLIENT_ERROR_CHANNEL,
} from '../src/runtime.js';

describe('SSF database configuration', () => {
  it('is unavailable without an explicit plugin database URL', () => {
    expect(readSsfDatabaseConfig({})).toBeNull();
  });

  it('uses a bounded runtime pool without exposing additional configuration', () => {
    expect(
      readSsfDatabaseConfig({
        SVA_STUDIO_SSF_DATABASE_URL: ' postgresql://ssf-runtime:secret@postgres/ssf ',
      })
    ).toEqual({
      connectionString: 'postgresql://ssf-runtime:secret@postgres/ssf',
      applicationName: 'sva-studio-ssf-runtime',
      max: 10,
    });
  });

  it('configures the privileged pool only from its separate URL', () => {
    expect(readSsfRootDatabaseConfig({})).toBeNull();
    expect(
      readSsfRootDatabaseConfig({
        SVA_STUDIO_SSF_ROOT_DATABASE_URL: ' postgresql://ssf-root:secret@postgres/ssf ',
      })
    ).toEqual({
      connectionString: 'postgresql://ssf-root:secret@postgres/ssf',
      applicationName: 'sva-studio-ssf-root',
      max: 10,
    });
  });

  it('shares one configured runtime pool until shutdown', async () => {
    const environment = {
      SVA_STUDIO_SSF_DATABASE_URL: 'postgresql://ssf-runtime:secret@postgres/ssf',
    };

    expect(resolveSsfDatabasePool(environment)).toBe(resolveSsfDatabasePool(environment));

    await closeSsfDatabasePoolForShutdown();
  });

  it('shares a separate configured root pool until shutdown', async () => {
    const environment = {
      SVA_STUDIO_SSF_ROOT_DATABASE_URL: 'postgresql://ssf-root:secret@postgres/ssf',
    };

    expect(resolveSsfRootDatabasePool(environment)).toBe(resolveSsfRootDatabasePool(environment));

    await closeSsfDatabasePoolForShutdown();
  });

  it('bounds time spent connecting, waiting for locks and running statements', async () => {
    const pool = resolveSsfRootDatabasePool({
      SVA_STUDIO_SSF_ROOT_DATABASE_URL: 'postgresql://ssf-root:secret@postgres/ssf',
      SVA_STUDIO_SSF_DB_CONNECT_TIMEOUT_MS: '1500',
      SVA_STUDIO_SSF_DB_LOCK_TIMEOUT_MS: '0',
    });

    try {
      expect(pool?.options).toMatchObject({
        connectionTimeoutMillis: 1500,
        idleTimeoutMillis: 10_000,
        lock_timeout: 5_000,
        statement_timeout: 30_000,
      });
    } finally {
      await closeSsfDatabasePoolForShutdown();
    }
  });

  it('handles idle client errors without publishing connection details', async () => {
    const pool = resolveSsfDatabasePool({
      SVA_STUDIO_SSF_DATABASE_URL: 'postgresql://ssf-runtime:secret@postgres/ssf',
    });
    const events = channel(SSF_DATABASE_IDLE_CLIENT_ERROR_CHANNEL);
    const observe = vi.fn();
    events.subscribe(observe);

    try {
      expect(pool?.emit('error', new Error('test connection detail'))).toBe(true);
      expect(observe).toHaveBeenCalledWith(
        'sva-studio-ssf-runtime',
        SSF_DATABASE_IDLE_CLIENT_ERROR_CHANNEL
      );
    } finally {
      events.unsubscribe(observe);
      await closeSsfDatabasePoolForShutdown();
    }
  });

  it('keeps a pool reachable when shutdown fails', async () => {
    const environment = {
      SVA_STUDIO_SSF_DATABASE_URL: 'postgresql://ssf-runtime:secret@postgres/ssf',
    };
    const pool = resolveSsfDatabasePool(environment);
    if (!pool) throw new Error('missing_ssf_database_pool');
    vi.spyOn(pool, 'end').mockRejectedValueOnce(new Error('shutdown_failed'));

    await expect(closeSsfDatabasePoolForShutdown()).rejects.toThrow('shutdown_failed');
    expect(resolveSsfDatabasePool(environment)).toBe(pool);

    await closeSsfDatabasePoolForShutdown();
  });
});
