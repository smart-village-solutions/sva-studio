import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  ssfFeedbackV2Schema,
  ssfInstallationContentV2Schema,
  ssfRuntimeConfigurationV2Schema,
} from '../src/content-v2-contracts.js';
import { ssfRecordingSettingsSchema } from '../src/content-v2-recording.js';

const example = (name: string): unknown =>
  JSON.parse(
    readFileSync(new URL(`../../../docs/api/${name}`, import.meta.url), 'utf8')
  ) as unknown;

describe('SSF V2 response contracts', () => {
  it('accepts both agreed response examples', () => {
    expect(
      ssfInstallationContentV2Schema.safeParse(example('ssf-installation-content-v2.example.json'))
        .success
    ).toBe(true);
    expect(
      ssfRuntimeConfigurationV2Schema.safeParse(
        example('ssf-runtime-configuration-v2.example.json')
      ).success
    ).toBe(true);
  });

  it('rejects unsafe links and inconsistent storage policy', () => {
    const installation = example('ssf-installation-content-v2.example.json') as Record<
      string,
      unknown
    >;
    const legal = installation['legal'] as Record<string, unknown>;
    legal['privacyPolicyUrl'] = 'javascript:alert(1)';
    expect(ssfInstallationContentV2Schema.safeParse(installation).success).toBe(false);

    const runtime = example('ssf-runtime-configuration-v2.example.json') as Record<string, unknown>;
    const storage = runtime['conversationContentStorage'] as Record<string, unknown>;
    storage['mode'] = 'disabled';
    storage['retentionHours'] = 24;
    expect(ssfRuntimeConfigurationV2Schema.safeParse(runtime).success).toBe(false);
  });
});

describe('SSF v2 publisher and wire validation', () => {
  it.each([
    ['https://example.test/logo%20one.svg', true],
    ['HTTPS://example.test/?contact=ops@example.test', true],
    ['https://user@example.test/', false],
    ['https://user:pass@example.test/', false],
    ['https://@example.test/', false],
    ['https:///example.test/', false],
    ['https://example.test/logo one.svg', false],
    ['https://example.test/logo.svg\t', false],
    ['https://example.test/logo.svg\n', false],
  ])('applies the same URL rule to %s in Studio and the published schema', (url, accepted) => {
    const installation = example('ssf-installation-content-v2.example.json') as {
      legal: { privacyPolicyUrl: string };
    };
    installation.legal.privacyPolicyUrl = url;

    const runtime = example('ssf-runtime-configuration-v2.schema.json') as {
      $defs: { media: { properties: { url: { pattern: string } } } };
    };
    expect(new RegExp(runtime.$defs.media.properties.url.pattern, 'u').test(url)).toBe(accepted);
    expect(ssfInstallationContentV2Schema.safeParse(installation).success).toBe(accepted);
    expect(ssfRecordingSettingsSchema.safeParse({ timestampAuthorityUrl: url }).success).toBe(
      accepted
    );
  });

  it.each([
    ['rating', 1, true],
    ['rating', 0, false],
    ['scale', 0, true],
  ])('validates %s questions with a minimum of %s', (type, min, accepted) => {
    const form = {
      headline: 'Feedback',
      noticeHtml: '<p>Thank you</p>',
      button: 'Submit',
      questions: [{ id: 'quality', question: 'How was the translation?', type, min, max: 5 }],
    };
    expect(ssfFeedbackV2Schema.safeParse(form).success).toBe(accepted);
    const schema = example('ssf-runtime-configuration-v2.schema.json') as {
      $defs: Record<string, { properties: { min: { minimum: number } } }>;
    };
    expect(min >= schema.$defs[`${type}Question`].properties.min.minimum).toBe(accepted);
  });
});
