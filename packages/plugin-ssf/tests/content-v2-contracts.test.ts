import { readFileSync } from 'node:fs';

import { Ajv2020 } from 'ajv/dist/2020.js';
import ajvFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';

import {
  ssfFeedbackV2Schema,
  ssfInstallationContentV2Schema,
  ssfRuntimeConfigurationV2Schema,
} from '../src/content-v2-contracts.js';
import { resolveSsfInstallationContentV2, resolveSsfRuntimeContentV2 } from '../src/content-v2.js';
import { ssfRecordingSettingsSchema } from '../src/content-v2-recording.js';

const example = (name: string): unknown =>
  JSON.parse(
    readFileSync(new URL(`../../../docs/api/${name}`, import.meta.url), 'utf8')
  ) as unknown;

const schemaValidator = new Ajv2020({ allErrors: true });
ajvFormats.default(schemaValidator);
const validateRuntime = schemaValidator.compile(
  example('ssf-runtime-configuration-v2.schema.json') as object
);
const validateInstallation = schemaValidator.compile(
  example('ssf-installation-content-v2.schema.json') as object
);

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

  it('validates installation and tenant resolver output against the published schemas', () => {
    const installation = example('ssf-installation-content-v2.example.json') as Record<
      string,
      unknown
    >;
    delete installation['contractVersion'];
    delete installation['configurationRevision'];
    const resolvedInstallation = resolveSsfInstallationContentV2(installation);
    expect(
      validateInstallation(resolvedInstallation),
      JSON.stringify(validateInstallation.errors)
    ).toBe(true);

    const template = example('ssf-runtime-configuration-v2.example.json') as Record<
      string,
      unknown
    >;
    delete template['contractVersion'];
    delete template['configurationRevision'];
    delete template['tenant'];
    const resolvedRuntime = resolveSsfRuntimeContentV2({
      tenant: { id: 'tenant-a', displayName: 'Tenant A', timeZone: 'Europe/Berlin' },
      template,
      overrides: { staff: { dashboard: { headline: 'Tenant A dashboard' } } },
    });
    expect(validateRuntime(resolvedRuntime), JSON.stringify(validateRuntime.errors)).toBe(true);

    const guest = resolvedRuntime.guestLanguages[0];
    if (!guest) throw new Error('The runtime fixture must include a guest language');
    guest.guest.endConfirmation = 'The conversation will end for both sides.';
    resolvedRuntime.staff.endFeedbackInvitation = 'You can share feedback after the conversation.';
    expect(validateRuntime(resolvedRuntime), JSON.stringify(validateRuntime.errors)).toBe(true);
    expect(ssfRuntimeConfigurationV2Schema.safeParse(resolvedRuntime).success).toBe(true);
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

    expect(validateInstallation(installation)).toBe(accepted);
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
