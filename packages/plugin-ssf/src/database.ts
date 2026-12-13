import { channel } from 'node:diagnostics_channel';
import { Pool, type PoolConfig } from 'pg';

export const SSF_DATABASE_URL_ENV = 'SVA_STUDIO_SSF_DATABASE_URL';
export const SSF_ROOT_DATABASE_URL_ENV = 'SVA_STUDIO_SSF_ROOT_DATABASE_URL';
export const SSF_DATABASE_IDLE_CLIENT_ERROR_CHANNEL = 'sva.plugin-ssf.database.idle-client-error';

const defaultTimeouts = {
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 10_000,
  statement_timeout: 30_000,
  lock_timeout: 5_000,
} satisfies PoolConfig;

const timeoutMillis = (value: string | undefined, fallback: number): number => {
  const millis = Number(value);
  return Number.isInteger(millis) && millis > 0 && millis <= 2_147_483_647 ? millis : fallback;
};

const readPoolTimeouts = (environment: NodeJS.ProcessEnv): PoolConfig => ({
  connectionTimeoutMillis: timeoutMillis(
    environment.SVA_STUDIO_SSF_DB_CONNECT_TIMEOUT_MS,
    defaultTimeouts.connectionTimeoutMillis
  ),
  idleTimeoutMillis: timeoutMillis(
    environment.SVA_STUDIO_SSF_DB_IDLE_TIMEOUT_MS,
    defaultTimeouts.idleTimeoutMillis
  ),
  statement_timeout: timeoutMillis(
    environment.SVA_STUDIO_SSF_DB_STATEMENT_TIMEOUT_MS,
    defaultTimeouts.statement_timeout
  ),
  lock_timeout: timeoutMillis(
    environment.SVA_STUDIO_SSF_DB_LOCK_TIMEOUT_MS,
    defaultTimeouts.lock_timeout
  ),
});

export interface SsfDatabaseConfig {
  readonly connectionString: string;
  readonly applicationName: 'sva-studio-ssf-runtime' | 'sva-studio-ssf-root';
  readonly max: 10;
}

export const readSsfDatabaseConfig = (
  environment: NodeJS.ProcessEnv = process.env
): SsfDatabaseConfig | null => {
  const connectionString = environment[SSF_DATABASE_URL_ENV]?.trim();
  if (!connectionString) return null;
  return {
    connectionString,
    applicationName: 'sva-studio-ssf-runtime',
    max: 10,
  };
};

export const readSsfRootDatabaseConfig = (
  environment: NodeJS.ProcessEnv = process.env
): SsfDatabaseConfig | null => {
  const connectionString = environment[SSF_ROOT_DATABASE_URL_ENV]?.trim();
  if (!connectionString) return null;
  return {
    connectionString,
    applicationName: 'sva-studio-ssf-root',
    max: 10,
  };
};

export const createSsfDatabasePool = (
  config: SsfDatabaseConfig,
  overrides: Omit<PoolConfig, 'connectionString' | 'application_name' | 'max'> = {}
): Pool => {
  const pool = new Pool({
    ...defaultTimeouts,
    ...overrides,
    connectionString: config.connectionString,
    application_name: config.applicationName,
    max: config.max,
  });
  const errors = channel(SSF_DATABASE_IDLE_CLIENT_ERROR_CHANNEL);
  pool.on('error', () => {
    // pg already discards the failed idle client. Publish only the configured pool name.
    errors.publish(config.applicationName);
  });
  return pool;
};

let configuredPool: Pool | undefined;
let configuredRootPool: Pool | undefined;

export const resolveSsfDatabasePool = (
  environment: NodeJS.ProcessEnv = process.env
): Pool | null => {
  const config = readSsfDatabaseConfig(environment);
  if (!config) return null;
  configuredPool ??= createSsfDatabasePool(config, readPoolTimeouts(environment));
  return configuredPool;
};

export const resolveSsfRootDatabasePool = (
  environment: NodeJS.ProcessEnv = process.env
): Pool | null => {
  const config = readSsfRootDatabaseConfig(environment);
  if (!config) return null;
  configuredRootPool ??= createSsfDatabasePool(config, readPoolTimeouts(environment));
  return configuredRootPool;
};

export const closeSsfDatabasePoolForShutdown = async (): Promise<void> => {
  const pool = configuredPool;
  const rootPool = configuredRootPool;
  configuredPool = undefined;
  configuredRootPool = undefined;
  try {
    await Promise.all([pool?.end(), rootPool?.end()]);
  } catch (error) {
    configuredPool ??= pool;
    configuredRootPool ??= rootPool;
    throw error;
  }
};
