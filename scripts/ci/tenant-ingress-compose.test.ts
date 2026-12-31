import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  studioIngressContracts,
  type StudioIngressEnvironment,
} from '../ops/runtime/tenant-ingress-hosts.ts';

const profiles = [
  { composeFile: 'deploy/compose.dev.yaml', environment: 'dev', router: 'studio-dev-app' },
  {
    composeFile: 'deploy/compose.staging.yaml',
    environment: 'staging',
    router: 'studio-staging-app',
  },
  { composeFile: 'deploy/compose.prod.yaml', environment: 'prod', router: 'studio-prod-app' },
] as const satisfies readonly {
  composeFile: string;
  environment: StudioIngressEnvironment;
  router: string;
}[];

const readLabel = (source: string, labelName: string) => {
  const line = source.split('\n').find((candidate) => candidate.includes(`${labelName}=`));
  if (!line) throw new Error(`Compose-Label ${labelName} fehlt.`);
  return line.slice(line.indexOf(`${labelName}=`) + labelName.length + 1).replace(/["']\s*$/u, '');
};

const parseV1Hosts = (rule: string) => rule.replace(/^Host:/u, '').split(',');
const parseV2Hosts = (rule: string) =>
  [...rule.matchAll(/Host\(`([^`]+)`\)/gu)].map((match) => match[1]);

describe.each(profiles)(
  '$environment tenant ingress compose contract',
  ({ composeFile, environment, router }) => {
    const source = readFileSync(resolve(process.cwd(), composeFile), 'utf8');
    const contract = studioIngressContracts[environment];

    it('keeps the same explicit hosts in both Traefik labels without coupling them to the tenant registry', () => {
      const v1Hosts = parseV1Hosts(readLabel(source, 'traefik.frontend.rule'));
      const v2Hosts = parseV2Hosts(readLabel(source, `traefik.http.routers.${router}.rule`));

      expect(v1Hosts).toEqual(v2Hosts);
      expect(new Set(v1Hosts).size).toBe(v1Hosts.length);
      expect(new Set(v2Hosts).size).toBe(v2Hosts.length);
      expect(v1Hosts).toContain(contract.rootHost);
      expect(
        v1Hosts.every(
          (host) => host === contract.rootHost || host.endsWith(`.${contract.rootHost}`)
        )
      ).toBe(true);
    });

    it('keeps the concrete TLS router contract and excludes wildcard routing', () => {
      expect(source).toContain(`traefik.http.routers.${router}.entrypoints=web,websecure`);
      expect(source).toContain(`traefik.http.routers.${router}.tls=true`);
      expect(source).toContain(`traefik.http.routers.${router}.tls.certresolver=default`);
      expect(source).not.toContain('HostRegexp');
    });

    it('excludes sensitive file probes for every Studio host', () => {
      const hosts = parseV1Hosts(readLabel(source, 'traefik.frontend.rule'));
      const rule = readLabel(source, `traefik.http.routers.${router}.rule`);
      const hostRule = hosts.map((host) => `Host(\`${host}\`)`).join(' || ');
      const prefix = `(${hostRule}) && `;
      expect(rule.startsWith(prefix)).toBe(true);
      const matcher = rule.slice(prefix.length).match(/^!PathRegexp\(`\(\?i\)([^`]+)`\)$/u);

      const pattern = matcher?.[1];
      if (!pattern) throw new Error('Studio path exclusion is missing');
      const path = new RegExp(pattern.replaceAll('\\z', '$'), 'iu');
      for (const blocked of [
        '/.env',
        '/api/v1/.env',
        '/api/.ENV.local',
        '/nested/.git/config',
        '/.svn',
        '/nested/.SVN/entries',
        '/.git-credentials',
        '/nested/.git-credentials.bak',
        '/.git-credentials.backup',
        '/.git-credentials~',
        '/phpinfo.php',
        '/PHPINFO.PHP',
      ]) {
        expect(path.test(blocked), blocked).toBe(true);
      }
      for (const allowed of [
        '/',
        '/sitemap.xml',
        '/health/ready',
        '/auth/login',
        '/api/v1/iam/me/context',
        '/.well-known/acme-challenge/token',
        '/api/.github',
        '/api/.envelope',
        '/api/.svn-status',
        '/api/.git-credentials-help',
        '/assets/config.env',
        '/assets/phpinfo.php.txt',
        '/index.php',
      ]) {
        expect(path.test(allowed), allowed).toBe(false);
      }
    });

    it('binds the live app service to the selected non-sensitive config revision', () => {
      expect(readLabel(source, 'sva.config.revision')).toBe('${SVA_CONFIG_REVISION}');
    });
  }
);
