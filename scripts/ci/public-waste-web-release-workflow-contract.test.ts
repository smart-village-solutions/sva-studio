import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(
  resolve(import.meta.dirname, '../../.github/workflows/public-waste-web-release.yml'),
  'utf8'
);

describe('public Waste Web release workflow', () => {
  it('builds and pushes the tagged image once before deploying either target', () => {
    expect(workflow).toContain('build-public-waste-image:');
    expect(workflow).toContain('deploy-public-waste-stack:');
    expect(workflow.indexOf('build-public-waste-image:')).toBeLessThan(
      workflow.indexOf('deploy-public-waste-stack:')
    );
    expect(workflow).toContain('needs: build-public-waste-image');
    expect(workflow).toContain('PUBLIC_WASTE_IMAGE_TAG: ${{ needs.build-public-waste-image.outputs.image_tag }}');
    expect(workflow).toContain('PUBLIC_WASTE_IMAGE_DIGEST: ${{ needs.build-public-waste-image.outputs.image_digest }}');
    expect(workflow).toContain('containerimage.digest');
    expect(workflow).toContain('PUBLIC_WASTE_GHCR_REGISTRY_ID:');
    expect(workflow.match(/docker buildx build/g)).toHaveLength(1);
    expect(workflow).toContain('fail-fast: false');
  });

  it('builds the script typecheck prerequisite before checking scripts on a fresh runner', () => {
    const build = 'pnpm nx run auth-runtime:build';
    const typecheck = 'pnpm exec tsc -p tsconfig.scripts.json --noEmit';
    expect(workflow).toContain(build);
    expect(workflow).toContain(typecheck);
    expect(workflow.indexOf(build)).toBeLessThan(workflow.indexOf(typecheck));
  });

  it('keeps the two configured release targets isolated by GitHub Environment', () => {
    expect(workflow).toContain('environment: web-waste-calendar');
    expect(workflow).toContain('environment: web-waste-calendar-frankfurt-oder');
    expect(workflow).toContain('environment: ${{ matrix.target.environment }}');
    expect(workflow).toContain('label: Prignitz');
    expect(workflow).toContain('label: Frankfurt (Oder)');
    expect(workflow).toContain('base_url: https://prignitz.abfallkalender.pro');
    expect(workflow).toContain('base_url: https://frankfurt-oder.abfallkalender.pro');
    expect(workflow).toContain('stack_name: web-waste-calendar');
    expect(workflow).toContain('stack_name: web-waste-calendar-frankfurt-oder');
    expect(workflow).toContain('instance_id: bb-prignitz');
    expect(workflow).toContain('instance_id: bb-frankfurt-oder');
    expect(workflow).toContain('PUBLIC_WASTE_BASE_URL: ${{ vars.PUBLIC_WASTE_BASE_URL }}');
    expect(workflow).toContain('PUBLIC_WASTE_STACK_NAME: ${{ vars.PUBLIC_WASTE_STACK_NAME }}');
    expect(workflow).not.toContain("vars.PUBLIC_WASTE_STACK_NAME || 'web-waste-calendar'");
    expect(workflow).toContain('QUANTUM_API_KEY: ${{ secrets.QUANTUM_API_KEY }}');
  });

  it('keeps target-local stack updates and the existing public runtime smokes', () => {
    expect(workflow).toContain('Verify target deployment contract');
    expect(workflow.indexOf('Verify target deployment contract')).toBeLessThan(
      workflow.indexOf('Deploy and verify Portainer stack image')
    );
    expect(workflow.indexOf('Deploy and verify Portainer stack image')).toBeLessThan(
      workflow.indexOf('Wait for deployed runtime')
    );
    expect(workflow).toContain('PUBLIC_WASTE_BASE_URL passt nicht zum Ziel');
    expect(workflow).toContain('PUBLIC_WASTE_STACK_NAME passt nicht zum Ziel');
    expect(workflow).toContain('QUANTUM_ENDPOINT_ID');
    expect(workflow).toContain('QUANTUM_HOST');
    expect(workflow).toContain('QUANTUM_API_KEY');
    expect(workflow).toContain('pnpm exec tsx scripts/ops/public-waste/portainer-release.ts');
    expect(workflow).toContain('scripts/ci/public-waste-web-release-workflow-contract.test.ts');
    expect(workflow).toContain('${base_url}/health/live');
    expect(workflow).toContain('.instanceId == $instance_id');
    expect(workflow).toContain('${base_url}/api/public-waste/selection');
    expect(workflow).not.toContain('SVA_IMAGE_TAG');
    expect(workflow).not.toContain('quantum-cli stacks deploy');
  });
});
