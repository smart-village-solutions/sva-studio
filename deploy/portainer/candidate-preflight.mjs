import { access, constants } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`candidate_required_config_missing:${name}`);
  return value;
};

export const isCandidatePreflightEntrypoint = (moduleUrl, executablePath) =>
  Boolean(executablePath) && moduleUrl === pathToFileURL(resolve(executablePath)).href;

const candidateFailureRules = [
  {
    code: 'ONESHOT_DATABASE_DNS_FAILED',
    exitCode: 26,
    matches: (_message, code) => /^(?:ENOTFOUND|EAI_AGAIN)$/u.test(code),
  },
  {
    code: 'ONESHOT_DATABASE_CONNECTION_FAILED',
    exitCode: 27,
    matches: (_message, code) =>
      /^(?:ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EPIPE|08[0-9A-Z]{3}|57P03|53300)$/u.test(
        code
      ),
  },
  {
    code: 'ONESHOT_DATABASE_AUTH_FAILED',
    exitCode: 28,
    matches: (_message, code) => /^(?:28000|28P01)$/u.test(code),
  },
  {
    code: 'ONESHOT_DATABASE_PERMISSION_DENIED',
    exitCode: 29,
    matches: (_message, code) => code === '42501',
  },
  {
    code: 'CANDIDATE_DATABASE_NOT_FOUND',
    exitCode: 30,
    matches: (_message, code) => code === '3D000',
  },
  {
    code: 'PROMOTE_PREFLIGHT_SECRET_REFERENCE_MISSING',
    exitCode: 23,
    matches: (message) => message.includes('ENOENT') || message.includes('EACCES'),
  },
  {
    code: 'PROMOTE_PREFLIGHT_CONFIG_INVALID',
    exitCode: 24,
    matches: (message) => message.includes('candidate_'),
  },
];

export const classifyCandidateFailure = (message, errorCode = '') =>
  candidateFailureRules.find((rule) => rule.matches(message, errorCode)) ?? {
    code: 'PROMOTE_INTERNAL_ERROR',
    exitCode: 25,
  };

export const runCandidatePreflight = async () => {
  const { default: pg } = await import('pg');
  const { Client } = pg;
  if (required('SVA_RUNTIME_PROFILE') !== 'studio')
    throw new Error('candidate_runtime_profile_mismatch');
  await access(required('WASTE_DATABASE_PROVISIONER_PASSWORD_FILE'), constants.R_OK);

  const client = new Client({
    database: required('POSTGRES_DB'),
    host: required('POSTGRES_HOST'),
    password: required('APP_DB_PASSWORD'),
    port: Number(required('POSTGRES_PORT')),
    user: required('APP_DB_USER'),
  });
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    await client.query('SELECT 1');
    await client.query('ROLLBACK');
    process.stdout.write(`${JSON.stringify({ status: 'ok' })}\n`);
  } finally {
    await client.end();
  }
};

if (isCandidatePreflightEntrypoint(import.meta.url, process.argv[1])) {
  runCandidatePreflight().catch((error) => {
    const message = error instanceof Error ? error.message : 'candidate_internal_error';
    const errorCode = typeof error?.code === 'string' ? error.code : undefined;
    const failure = classifyCandidateFailure(message, errorCode);
    process.stderr.write(
      `${JSON.stringify({ code: failure.code, phase: 'candidate-preflight', retryable: false })}\n`
    );
    process.exitCode = failure.exitCode;
  });
}
