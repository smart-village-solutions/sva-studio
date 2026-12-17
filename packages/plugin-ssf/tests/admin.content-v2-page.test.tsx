// @vitest-environment jsdom
/** User-facing page saves preserve other page owners and drafts across language/tab changes. */
import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StudioEditorLeaveGuardProvider } from '@sva/studio-ui-react';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { SsfTenantContentV2Page } from '../src/admin.content-v2-tenant-page.js';
import { SsfSystemContentV2Page } from '../src/admin.content-v2-page.js';
import { SsfContentConflictError, SsfRecordingPolicyConflictError } from '../src/admin-api.js';
import {
  ssfRuntimeContentV2FieldsSchema,
  ssfInstallationContentV2FieldsSchema,
} from '../src/content-v2-contracts.js';

const api = vi.hoisted(() => ({
  readSystem: vi.fn(),
  writeSystem: vi.fn(),
  readTenant: vi.fn(),
  writeTenant: vi.fn(),
}));
vi.mock('@sva/plugin-sdk', async (original) => ({
  ...(await original<typeof import('@sva/plugin-sdk')>()),
  usePluginTranslation: () => (key: string) => key,
}));
vi.mock('../src/admin-api.js', async (original) => ({
  ...(await original<typeof import('../src/admin-api.js')>()),
  readSsfSystemContentV2: api.readSystem,
  writeSsfSystemContentV2: api.writeSystem,
  readSsfTenantContentV2: api.readTenant,
  writeSsfTenantContentV2: api.writeTenant,
}));
vi.mock('@sva/studio-ui-react', async (original) => ({
  ...(await original<typeof import('@sva/studio-ui-react')>()),
  RichTextHtmlEditor: ({
    id,
    value,
    disabled,
    onChange,
  }: {
    id: string;
    value: string;
    disabled: boolean;
    onChange: (value: string) => void;
  }) => (
    <textarea
      id={id}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  ),
}));
const revision = `sha256:${'0'.repeat(64)}`;
const catalog = {
  languages: {
    de: { name: 'German', native: 'Deutsch' },
    en: { name: 'English', native: 'English' },
    ar: { name: 'Arabic', native: 'العربية' },
  },
  admin_default: 'de',
  popular: ['en', 'ar'],
};
const example = (name: string) => {
  const value = JSON.parse(readFileSync(resolve(process.cwd(), '../../docs/api', name), 'utf8'));
  delete value.contractVersion;
  delete value.configurationRevision;
  delete value.tenant;
  return value;
};
const runtime = () =>
  ssfRuntimeContentV2FieldsSchema.parse(example('ssf-runtime-configuration-v2.example.json'));
const installation = () =>
  ssfInstallationContentV2FieldsSchema.parse(example('ssf-installation-content-v2.example.json'));
const tenantView = () => ({
  runtimeTemplate: runtime(),
  overrides: {},
  supportedLanguages: catalog,
  contentRevision: revision,
});
const rootView = () => ({
  runtimeTemplate: runtime(),
  installation: installation(),
  supportedLanguages: catalog,
  contentRevision: revision,
});
const clickTab = (label: string) =>
  fireEvent.mouseDown(screen.getByRole('tab', { name: label }), { button: 0, ctrlKey: false });

describe('SSF independently saved administration pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.readTenant.mockResolvedValue(tenantView());
    api.readSystem.mockResolvedValue(rootView());
    api.writeTenant.mockImplementation(async (overrides) => ({ ...tenantView(), overrides }));
    api.writeSystem.mockImplementation(async (input) => ({
      ...rootView(),
      ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null)),
    }));
  });
  afterEach(cleanup);

  it.each(['discard', 'reload', 'reload-error'] as const)(
    'releases a retained in-flight-save draft after explicit %s and protects later edits',
    async (reset) => {
      const initial = tenantView();
      initial.runtimeTemplate.branding.logo = {
        url: 'https://example.org/original.svg',
        alternativeText: 'Logo',
      };
      const committed = {
        ...initial,
        overrides: { branding: { logo: { url: 'https://example.org/submitted.svg' } } },
      };
      api.readTenant.mockResolvedValueOnce(initial).mockResolvedValue(committed);
      let finishSave: ((value: typeof committed) => void) | undefined;
      api.writeTenant.mockReturnValue(
        new Promise((resolve) => {
          finishSave = resolve;
        })
      );
      let check = () => false;
      render(
        <StudioEditorLeaveGuardProvider
          register={(next) => {
            check = next;
            return () => undefined;
          }}
        >
          <SsfTenantContentV2Page page="appearance" canManage />
        </StudioEditorLeaveGuardProvider>
      );
      const logo = await screen.findByRole('textbox', { name: 'v2.logoUrl' });
      fireEvent.change(logo, { target: { value: 'https://example.org/submitted.svg' } });
      fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
      // Simulate a late editor transaction arriving after the submitted snapshot.
      fireEvent.change(logo, { target: { value: 'https://example.org/later.svg' } });
      await act(async () => finishSave?.(committed));
      await screen.findByText('administration.conflict');
      expect(check()).toBe(true);
      if (reset === 'reload-error') api.readTenant.mockRejectedValueOnce(new Error('offline'));
      fireEvent.click(
        screen.getByRole('button', {
          name: reset === 'discard' ? 'actions.discard' : 'administration.reloadDiscard',
        })
      );
      if (reset === 'reload-error') {
        await screen.findByText('status.saveError');
        expect(check()).toBe(true);
        expect(screen.getByRole('textbox', { name: 'v2.logoUrl' })).toHaveProperty(
          'value',
          'https://example.org/later.svg'
        );
        fireEvent.click(screen.getByRole('button', { name: 'actions.discard' }));
      }
      await waitFor(() => expect(check()).toBe(false));
      const current = screen.getByRole('textbox', { name: 'v2.logoUrl' });
      expect(current).toHaveProperty(
        'value',
        reset === 'reload'
          ? 'https://example.org/submitted.svg'
          : 'https://example.org/original.svg'
      );
      fireEvent.change(current, { target: { value: 'https://example.org/next.svg' } });
      expect(check()).toBe(true);
    }
  );

  it('saves Appearance while preserving a legacy tenant icon and other-page overrides', async () => {
    const view = tenantView();
    const icon = {
      url: 'https://example.org/tenant-icon.svg',
      alternativeText: 'Legacy tenant icon',
    };
    view.overrides = { branding: { icon }, staff: { feedback: { headline: 'Own feedback' } } };
    api.readTenant.mockResolvedValue(view);
    render(<SsfTenantContentV2Page page="appearance" canManage />);
    const logo = await screen.findByRole('group', { name: 'v2.media.logo' });
    expect(within(logo).getByRole('textbox', { name: 'v2.alternativeText' })).toBeDefined();
    expect(screen.queryByRole('textbox', { name: /iconUrl/i })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'fields.inherit' })).toHaveLength(1);
    clickTab('administration.sections.staff');
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.dashboardHeadline' }), {
      target: { value: 'New headline' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() =>
      expect(api.writeTenant).toHaveBeenCalledWith(
        {
          branding: { icon },
          staff: {
            feedback: { headline: 'Own feedback' },
            dashboard: { headline: 'New headline' },
          },
        },
        revision
      )
    );
    await screen.findByText('status.saved');
    expect(screen.queryByLabelText('v2.recording.enabled')).toBeNull();
  });

  it('saves end-of-conversation text by audience and restores the default when cleared', async () => {
    const view = tenantView();
    view.runtimeTemplate.staff.endConfirmation = 'Default confirmation';
    api.readTenant.mockResolvedValue(view);
    api.writeTenant.mockImplementation(async (overrides) => ({ ...view, overrides }));
    render(<SsfTenantContentV2Page page="appearance" canManage />);
    await screen.findByRole('tab', { name: 'administration.sections.staff' });
    clickTab('administration.sections.staff');
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.endConfirmation' }), {
      target: { value: 'Tenant confirmation' },
    });
    expect(screen.getByRole('textbox', { name: 'v2.endFeedbackInvitation' })).toBeDefined();
    clickTab('administration.sections.guests');
    expect(screen.getByRole('textbox', { name: 'v2.endConfirmation' })).toBeDefined();
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.endFeedbackInvitation' }), {
      target: { value: 'Tell us how it went if you wish.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await screen.findByText('status.saved');
    const guestOverride = {
      locale: 'en',
      guest: { endFeedbackInvitation: 'Tell us how it went if you wish.' },
    };
    expect(api.writeTenant).toHaveBeenLastCalledWith(
      { staff: { endConfirmation: 'Tenant confirmation' }, guestLanguages: [guestOverride] },
      revision
    );

    clickTab('administration.sections.staff');
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.endConfirmation' }), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await screen.findByText('status.saved');
    expect(api.writeTenant).toHaveBeenLastCalledWith({ guestLanguages: [guestOverride] }, revision);
    expect(screen.getByRole('textbox', { name: 'v2.endConfirmation' })).toHaveProperty(
      'value',
      'Default confirmation'
    );
  });

  it('keeps guest drafts across language and tab changes and Discard resets all of them', async () => {
    render(<SsfTenantContentV2Page page="appearance" canManage />);
    await screen.findByRole('tab', { name: 'administration.sections.guests' });
    clickTab('administration.sections.guests');
    const selector = screen.getByRole('combobox', { name: 'administration.languageVersion' });
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.guestExplanation' }), {
      target: { value: '<p>First draft</p>' },
    });
    fireEvent.change(selector, { target: { value: 'tr' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.guestExplanation' }), {
      target: { value: '<p>Second draft</p>' },
    });
    clickTab('administration.sections.staff');
    clickTab('administration.sections.guests');
    expect(
      (screen.getByRole('textbox', { name: 'v2.guestExplanation' }) as HTMLTextAreaElement).value
    ).toBe('<p>Second draft</p>');
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect(api.writeTenant).toHaveBeenCalled());
    expect(api.writeTenant.mock.calls[0]?.[0].guestLanguages).toEqual(
      expect.arrayContaining([
        { locale: 'en', guest: { explanationHtml: '<p>First draft</p>' } },
        { locale: 'tr', guest: { explanationHtml: '<p>Second draft</p>' } },
      ])
    );
    await screen.findByText('status.saved');
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.guestExplanation' }), {
      target: { value: '<p>Discard me</p>' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.discard' }));
    clickTab('administration.sections.guests');
    expect(
      (screen.getByRole('textbox', { name: 'v2.guestExplanation' }) as HTMLTextAreaElement).value
    ).toBe('<p>First draft</p>');
  });

  it('retains a stale draft, reports conflict and never silently reloads it', async () => {
    api.writeTenant.mockRejectedValue(new SsfContentConflictError());
    render(<SsfTenantContentV2Page page="appearance" canManage />);
    await screen.findByRole('tab', { name: 'administration.sections.staff' });
    clickTab('administration.sections.staff');
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.dashboardHeadline' }), {
      target: { value: 'Keep my draft' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await screen.findByText('administration.conflict');
    expect(
      (screen.getByRole('textbox', { name: 'v2.dashboardHeadline' }) as HTMLInputElement).value
    ).toBe('Keep my draft');
    expect(api.readTenant).toHaveBeenCalledTimes(1);
  });

  it('keeps read-only access and separates Languages from guest explanation/feedback', async () => {
    render(<SsfTenantContentV2Page page="languages" canManage={false} />);
    const staffLocale = await screen.findByRole('combobox', { name: 'v2.locale' });
    expect((staffLocale as HTMLSelectElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'actions.save' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'v2.guestExplanation' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'v2.formHeadline' })).toBeNull();
  });

  it('commits both Default content tabs together without a default-configuration editor', async () => {
    const view = rootView();
    const icon = {
      url: 'https://example.org/template-icon.svg',
      alternativeText: 'Legacy template icon',
    };
    view.runtimeTemplate.branding.icon = icon;
    api.readSystem.mockResolvedValue(view);
    render(<SsfSystemContentV2Page page="default-content" />);
    const headline = await screen.findByRole('textbox', { name: 'v2.loginHeadline' });
    fireEvent.change(headline, { target: { value: 'Installation login' } });
    clickTab('v2.template');
    const template = screen.getByRole('tabpanel', { name: 'v2.template' });
    expect(within(template).getByRole('textbox', { name: 'v2.logoUrl' })).toBeDefined();
    expect(within(template).queryByRole('textbox', { name: /iconUrl/i })).toBeNull();
    clickTab('administration.sections.staff');
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.dashboardHeadline' }), {
      target: { value: 'Template dashboard' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect(api.writeSystem).toHaveBeenCalled());
    expect(api.writeSystem.mock.calls[0]?.[0]).toMatchObject({
      installation: { localization: { login: { headline: 'Installation login' } } },
      runtimeTemplate: {
        branding: { icon },
        staff: { dashboard: { headline: 'Template dashboard' } },
      },
    });
    expect(screen.queryByRole('checkbox', { name: 'v2.recording.enabled' })).toBeNull();
  });

  it.each([
    { url: '', alternativeText: '' },
    { url: 'https://example.org/old-favicon.svg', alternativeText: 'Legacy favicon text' },
  ])(
    'saves an installation favicon when its previous URL was "$url"',
    async ({ url, alternativeText }) => {
      const view = rootView();
      const logo = {
        url: 'https://example.org/installation-logo.svg',
        alternativeText: 'Installation logo',
      };
      view.installation.branding = { logo, icon: url ? { url, alternativeText } : null };
      api.readSystem.mockResolvedValue(view);
      render(<SsfSystemContentV2Page page="default-content" />);
      const favicon = await screen.findByRole('group', { name: 'v2.media.favicon' });
      const input = within(favicon).getByRole('textbox', { name: 'v2.faviconUrl' });
      expect(input).toHaveProperty('value', url);
      expect(within(favicon).queryByRole('textbox', { name: 'v2.alternativeText' })).toBeNull();
      expect(
        within(screen.getByRole('group', { name: 'v2.media.logo' })).getByRole('textbox', {
          name: 'v2.alternativeText',
        })
      ).toHaveProperty('value', logo.alternativeText);

      const nextUrl = 'https://example.org/new-favicon.svg';
      fireEvent.change(input, { target: { value: nextUrl } });
      fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
      await screen.findByText('status.saved');
      expect(api.writeSystem.mock.calls[0]?.[0]).toMatchObject({
        installation: { branding: { logo, icon: { url: nextUrl, alternativeText } } },
      });
    }
  );

  it('validates and saves the timestamp authority in the installation editor', async () => {
    render(<SsfSystemContentV2Page page="default-configuration" />);
    await screen.findByRole('tab', { name: 'administration.sections.retention' });
    clickTab('administration.sections.retention');
    expect(screen.getByRole('spinbutton', { name: 'v2.recording.retentionHours' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'v2.recording.enabled' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'v2.dashboardHeadline' })).toBeNull();

    const url = screen.getByRole('textbox', { name: 'v2.recording.timestampAuthorityUrl' });
    const save = screen.getByRole('button', { name: 'actions.save' });
    fireEvent.change(url, { target: { value: 'http://tsa.example.org' } });
    fireEvent.click(save);
    await screen.findByText('v2.recording.enterHttpsTimestampUrl');
    expect(url.getAttribute('aria-invalid')).toBe('true');
    expect(api.writeSystem).not.toHaveBeenCalled();

    fireEvent.change(url, { target: { value: 'https://tsa.example.org' } });
    fireEvent.click(save);
    await screen.findByText('status.saved');
    expect(api.writeSystem.mock.calls[0]?.[0]).toMatchObject({
      runtimeTemplate: { recording: { timestampAuthorityUrl: 'https://tsa.example.org' } },
    });
  });

  it('distinguishes load failures from an unconfigured template on Overview', async () => {
    api.readTenant.mockRejectedValueOnce(new Error('unavailable'));
    render(<SsfTenantContentV2Page page="overview" canManage={false} />);
    await screen.findByRole('button', { name: 'status.loadError' });
    expect(screen.queryByText('v2.notConfigured')).toBeNull();
    api.readTenant.mockResolvedValueOnce({ ...tenantView(), runtimeTemplate: null });
    fireEvent.click(screen.getByRole('button', { name: 'status.loadError' }));
    await screen.findByText('v2.notConfigured');
  });
  it('captures required texts when creating a new template language, then removes the creation-only editor', async () => {
    render(<SsfSystemContentV2Page page="default-configuration" />);
    const choose = await screen.findByRole('combobox', { name: 'v2.newLanguage' });
    fireEvent.change(choose, { target: { value: 'ar' } });
    fireEvent.click(screen.getByRole('button', { name: 'v2.addLanguage' }));
    expect((screen.getByRole('textbox', { name: 'v2.nativeName' }) as HTMLInputElement).value).toBe(
      'العربية'
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.guestExplanation' }), {
      target: { value: '<p>Guest explanation</p>' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.formHeadline' }), {
      target: { value: 'New form' },
    });
    for (const field of screen.getAllByLabelText('v2.questionText'))
      fireEvent.change(field, { target: { value: 'Required question' } });
    fireEvent.change(screen.getByLabelText('v2.notice'), { target: { value: '<p>Notice</p>' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'v2.button' }), {
      target: { value: 'Send' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await screen.findByText('status.saved');
    expect(api.writeSystem.mock.calls[0]?.[0].runtimeTemplate.guestLanguages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          locale: 'ar',
          nativeName: 'العربية',
          guest: { explanationHtml: '<p>Guest explanation</p>', storageQuestionHtml: null },
        }),
      ])
    );
    expect(screen.queryByRole('textbox', { name: 'v2.guestExplanation' })).toBeNull();
  });

  it('shows effective saved retention on Overview instead of the editable reset marker', async () => {
    const view = tenantView();
    view.runtimeTemplate.recording = {
      enabled: false,
      legalBasis: 'consent',
      signature: 'off',
      idCheck: 'off',
      retentionHours: 48,
      verificationRequired: false,
      recoveryMode: 'standard',
      timestampAuthorityUrl: 'https://tsa.example.org',
      auditRetentionHours: 8760,
    };
    api.readTenant.mockResolvedValue(view);
    render(<SsfTenantContentV2Page page="overview" canManage={false} />);
    await screen.findByText('v2.recording.effectiveRetention: 48');
    for (const page of ['appearance', 'languages', 'recordings', 'feedback']) {
      expect(
        screen
          .getByRole('link', { name: `administration.overviewLinks.${page}` })
          .getAttribute('href')
      ).toBe(`/plugins/ssf/${page}`);
    }
  });

  it('explains incomplete activation and lets the user complete the policy and save', async () => {
    const view = tenantView();
    view.runtimeTemplate.recording = {
      enabled: true,
      retentionHours: 720,
      timestampAuthorityUrl: 'https://tsa.example.org',
    };
    api.writeTenant.mockImplementation(async (overrides) => ({ ...view, overrides }));
    api.readTenant.mockResolvedValue(view);
    render(<SsfTenantContentV2Page page="recordings" canManage />);
    const enabled = (await screen.findByRole('checkbox', {
      name: 'v2.recording.enabled',
    })) as HTMLInputElement;
    expect(enabled.checked).toBe(false);
    fireEvent.click(enabled);
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    const summary = await screen.findByRole('alert');
    expect(within(summary).getByText('v2.recording.policyInvalid')).toBeTruthy();
    expect(within(summary).getByText('v2.recording.legalBasis')).toBeTruthy();
    expect(api.writeTenant).not.toHaveBeenCalled();

    const legalBasis = screen.getByRole('combobox', {
      name: 'v2.recording.legalBasis',
    });
    await waitFor(() => expect(document.activeElement).toBe(legalBasis));
    expect(legalBasis.getAttribute('aria-invalid')).toBe('true');
    const choices = {
      legalBasis: 'consent',
      signature: 'off',
      idCheck: 'off',
    };
    for (const [field, value] of Object.entries(choices)) {
      fireEvent.change(screen.getByRole('combobox', { name: `v2.recording.${field}` }), {
        target: { value },
      });
    }
    clickTab('administration.sections.retention');
    fireEvent.change(
      screen.getByRole('spinbutton', {
        name: 'v2.recording.auditRetentionHours',
      }),
      {
        target: { value: '720' },
      }
    );
    expect(screen.queryByRole('textbox', { name: 'v2.recording.timestampAuthorityUrl' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await screen.findByText('status.saved');
    expect(api.writeTenant).toHaveBeenCalledExactlyOnceWith(
      {
        recording: {
          ...choices,
          enabled: true,
          auditRetentionHours: 720,
        },
      },
      revision
    );
  });

  it('directs the tenant to installation administration when the timestamp authority is missing', async () => {
    const view = tenantView();
    view.runtimeTemplate.recording = {
      legalBasis: 'consent', signature: 'off', idCheck: 'off', verificationRequired: false,
      recoveryMode: 'standard', auditRetentionHours: 720,
    };
    api.readTenant.mockResolvedValue(view);
    render(<SsfTenantContentV2Page page="recordings" canManage />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'v2.recording.enabled' }));
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));

    const summary = await screen.findByRole('alert');
    expect(within(summary).getByText(/configureTimestampAuthority/u)).toBeTruthy();
    clickTab('administration.sections.retention');
    expect(screen.queryByRole('textbox', { name: 'v2.recording.timestampAuthorityUrl' })).toBeNull();
    expect(api.writeTenant).not.toHaveBeenCalled();
  });

  it.each([720, 24])(
    'validates inherited audit retention of %i hours on activation',
    async (auditRetentionHours) => {
      const view = tenantView();
      view.runtimeTemplate.recording = {
        legalBasis: 'consent',
        signature: 'off',
        idCheck: 'off',
        verificationRequired: false,
        recoveryMode: 'standard',
        timestampAuthorityUrl: 'https://tsa.example.org',
        auditRetentionHours,
        retentionHours: auditRetentionHours,
      };
      api.readTenant.mockResolvedValue(view);
      api.writeTenant.mockImplementation(async (overrides) => ({
        ...view,
        overrides,
      }));
      render(<SsfTenantContentV2Page page="recordings" canManage />);
      fireEvent.click(await screen.findByRole('checkbox', { name: 'v2.recording.enabled' }));
      if (auditRetentionHours < 720) {
        clickTab('administration.sections.retention');
        fireEvent.change(
          screen.getByRole('spinbutton', {
            name: 'v2.recording.retentionHours',
          }),
          {
            target: { value: '720' },
          }
        );
        clickTab('administration.sections.settings');
      }
      fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
      if (auditRetentionHours === 720) {
        await screen.findByText('status.saved');
        expect(api.writeTenant).toHaveBeenCalledExactlyOnceWith(
          { recording: { enabled: true } },
          revision
        );
      } else {
        const summary = await screen.findByRole('alert');
        expect(within(summary).getByText(/auditMinimum/u)).toBeTruthy();
        const audit = screen.getByRole('spinbutton', {
          name: 'v2.recording.auditRetentionHours',
        });
        await waitFor(() => expect(document.activeElement).toBe(audit));
        expect(audit.getAttribute('aria-invalid')).toBe('true');
        expect(api.writeTenant).not.toHaveBeenCalled();
      }
    }
  );

  it('resets only tenant retention while preserving explicit activation', async () => {
    const view = tenantView();
    view.runtimeTemplate.recording = {
      legalBasis: 'consent',
      signature: 'off',
      idCheck: 'off',
      retentionHours: 48,
      verificationRequired: false,
      recoveryMode: 'standard',
      timestampAuthorityUrl: 'https://tsa.example.org',
      auditRetentionHours: 8760,
    };
    const legacyUrl = 'https://legacy-tsa.example.org';
    view.overrides = {
      recording: { enabled: true, retentionHours: 24, timestampAuthorityUrl: legacyUrl, recoveryMode: 'enhanced', verificationRequired: true },
    };
    api.readTenant.mockResolvedValue(view);
    render(<SsfTenantContentV2Page page="recordings" canManage />);
    await screen.findByRole('tab', { name: 'administration.sections.retention' });
    expect(screen.queryByRole('combobox', { name: 'v2.recording.recoveryMode' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'v2.recording.verificationRequired' })).toBeNull();
    clickTab('administration.sections.retention');
    const evidence = within(screen.getByRole('group', { name: 'v2.recording.evidenceGroup' }));
    expect(
      evidence.queryByRole('textbox', { name: 'v2.recording.timestampAuthorityUrl' })
    ).toBeNull();
    expect(
      evidence.getByRole('spinbutton', { name: 'v2.recording.auditRetentionHours' })
    ).toBeTruthy();
    expect(
      screen
        .getByRole('spinbutton', { name: 'v2.recording.retentionHours' })
        .getAttribute('aria-describedby')
    ).toContain('ssf-v2-recording-retention-description');
    expect(screen.getByText('v2.recording.effectiveRetention: 24')).toBeTruthy();
    expect(screen.getByText('administration.retentionAfterReset: 48')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'v2.recording.resetRetention' }));
    expect(screen.getByText('v2.recording.effectiveRetention: 24')).toBeTruthy();
    expect(screen.getByText('administration.retentionDraft: 48')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() =>
      expect(api.writeTenant).toHaveBeenCalledWith(
        { recording: { enabled: true, timestampAuthorityUrl: legacyUrl, recoveryMode: 'enhanced', verificationRequired: true } },
        revision
      )
    );
  });

  it('previews an inactive template language without enabling it and links only after a saved activation', async () => {
    const view = tenantView();
    const guest = view.runtimeTemplate.guestLanguages[1];
    assert.isDefined(guest);
    guest.guest.explanationHtml = '<p>Already <strong>translated</strong> &amp; ready</p>';
    guest.feedback.headline = 'Guest questionnaire';
    view.overrides = { guestLanguages: [{ locale: guest.locale, enabled: false }] };
    api.readTenant.mockResolvedValue(view);
    api.writeTenant.mockImplementation(async (overrides) => ({ ...view, overrides }));
    render(<SsfTenantContentV2Page page="languages" canManage />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: `administration.viewTemplate · ${guest.nativeName}`,
      })
    );
    expect(screen.getByText('Already translated & ready')).toBeTruthy();
    expect(screen.getByText('Guest questionnaire')).toBeTruthy();
    const activeLanguage = view.runtimeTemplate.guestLanguages[0];
    assert.isDefined(activeLanguage);
    expect(
      screen.getByRole('heading', {
        name: `administration.languageDetails · ${activeLanguage.staffName} (${activeLanguage.locale})`,
      })
    ).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(api.writeTenant).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('checkbox', { name: `${guest.nativeName} (${guest.locale})` })
    );
    expect(screen.getByRole('textbox', { name: 'v2.nativeName' })).toHaveProperty(
      'value',
      guest.nativeName
    );
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await screen.findByText('status.saved');
    for (const page of ['appearance', 'feedback']) {
      expect(
        screen.getByRole('link', { name: `administration.guestLinks.${page}` }).getAttribute('href')
      ).toBe(`/plugins/ssf/${page}#guest=${guest.locale}`);
    }
    expect(api.writeTenant).toHaveBeenCalledWith({}, revision);
  });

  it.each(['appearance', 'feedback'] as const)(
    'opens the saved guest locale in %s and falls back for an unavailable locale',
    async (page) => {
      try {
        window.history.replaceState(null, '', '#guest=tr');
        const { unmount } = render(<SsfTenantContentV2Page page={page} canManage={false} />);
        expect(
          await screen.findByRole('tab', { name: 'administration.sections.guests', selected: true })
        ).toBeTruthy();
        expect(
          screen.getByRole('combobox', { name: 'administration.languageVersion' })
        ).toHaveProperty('value', 'tr');
        expect(screen.queryByRole('button', { name: 'actions.save' })).toBeNull();
        unmount();
        window.history.replaceState(null, '', '#guest=missing');
        render(<SsfTenantContentV2Page page={page} canManage={false} />);
        expect(
          await screen.findByRole('tab', {
            name:
              page === 'appearance'
                ? 'administration.sections.appearance'
                : 'administration.sections.staff',
            selected: true,
          })
        ).toBeTruthy();
      } finally {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  );

  it.each([
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ])(
    'shows recording destinations for manage=%s and transfer=%s',
    async (canManage, canTransfer) => {
      render(
        <SsfTenantContentV2Page page="recordings" canManage={canManage} canTransfer={canTransfer} />
      );
      await screen.findByRole('tab', { name: 'administration.sections.settings' });
      expect(!!screen.queryByRole('link', { name: 'administration.pages.organisation-keys' })).toBe(
        canManage
      );
      expect(!!screen.queryByRole('link', { name: 'administration.pages.access-transfers' })).toBe(
        canTransfer
      );
      expect(!!screen.queryByRole('button', { name: 'actions.save' })).toBe(canManage);
      if (canManage) {
        fireEvent.click(screen.getByRole('checkbox', { name: 'v2.recording.enabled' }));
        expect(screen.queryAllByRole('link')).toHaveLength(0);
        fireEvent.click(screen.getByRole('button', { name: 'actions.discard' }));
        expect(
          screen.getByRole('link', { name: 'administration.pages.organisation-keys' })
        ).toBeTruthy();
      }
    }
  );

  it('keeps incomplete recording rows attached to their drafts and saves all surviving locales', async () => {
    const view = tenantView();
    const savedText = {
      locale: 'de',
      consentHtml: '<p>Saved consent</p>',
      resumePromptHtml: '<p>Saved resume</p>',
    };
    view.runtimeTemplate.recording = { enabled: false, texts: [savedText] };
    view.overrides = { staff: { feedback: { headline: 'Keep unrelated feedback' } } };
    api.readTenant.mockResolvedValue(view);
    api.writeTenant.mockImplementation(async (overrides) => ({ ...view, overrides }));
    render(<SsfTenantContentV2Page page="recordings" canManage />);
    await screen.findByRole('tab', { name: 'administration.sections.wording' });
    clickTab('administration.sections.wording');
    const wording = within(
      screen.getByRole('heading', { name: 'administration.recordingWording' }).closest('section')!
    );
    const selector = wording.getByRole('combobox', {
      name: 'administration.languageVersion',
    }) as HTMLSelectElement;
    const savedId = selector.value;
    fireEvent.click(wording.getByRole('button', { name: 'v2.recording.addText' }));
    const englishId = selector.value;
    fireEvent.change(wording.getByLabelText('v2.locale'), { target: { value: 'en' } });
    fireEvent.change(wording.getByLabelText('v2.recording.consentHtml'), {
      target: { value: '<p>English consent draft</p>' },
    });
    fireEvent.change(wording.getByLabelText('v2.recording.resumePromptHtml'), {
      target: { value: '<p>English resume draft</p>' },
    });
    fireEvent.click(wording.getByRole('button', { name: 'v2.recording.addText' }));
    const unfinishedId = selector.value;
    expect(new Set([savedId, englishId, unfinishedId]).size).toBe(3);
    expect(
      wording.getByRole('option', { name: 'administration.unfinishedLanguage' })
    ).toHaveProperty('selected', true);
    fireEvent.change(wording.getByLabelText('v2.recording.consentHtml'), {
      target: { value: '<p>Unfinished consent</p>' },
    });
    fireEvent.change(wording.getByLabelText('v2.recording.resumePromptHtml'), {
      target: { value: '<p>Unfinished resume</p>' },
    });
    const save = screen.getByRole('button', { name: 'actions.save' });
    fireEvent.click(save);
    await screen.findByText('v2.invalid', { selector: '[role="status"]' });
    expect(api.writeTenant).not.toHaveBeenCalled();
    expect(selector.value).toBe(unfinishedId);
    expect(wording.getByLabelText('v2.locale')).toHaveProperty('value', '');
    fireEvent.change(selector, { target: { value: savedId } });
    expect(wording.getByLabelText('v2.recording.consentHtml')).toHaveProperty(
      'value',
      savedText.consentHtml
    );
    fireEvent.change(selector, { target: { value: englishId } });
    expect(wording.getByLabelText('v2.locale')).toHaveProperty('value', 'en');
    expect(wording.getByLabelText('v2.recording.consentHtml')).toHaveProperty(
      'value',
      '<p>English consent draft</p>'
    );
    fireEvent.change(selector, { target: { value: unfinishedId } });
    expect(wording.getByLabelText('v2.recording.resumePromptHtml')).toHaveProperty(
      'value',
      '<p>Unfinished resume</p>'
    );
    fireEvent.click(wording.getByRole('button', { name: 'v2.recording.removeText' }));
    expect(wording.queryByRole('option', { name: 'administration.unfinishedLanguage' })).toBeNull();
    fireEvent.change(selector, { target: { value: englishId } });
    expect(wording.getByLabelText('v2.recording.resumePromptHtml')).toHaveProperty(
      'value',
      '<p>English resume draft</p>'
    );
    fireEvent.click(save);
    await waitFor(() =>
      expect(api.writeTenant).toHaveBeenCalledWith(
        {
          staff: { feedback: { headline: 'Keep unrelated feedback' } },
          recording: {
            texts: [
              savedText,
              {
                locale: 'en',
                consentHtml: '<p>English consent draft</p>',
                resumePromptHtml: '<p>English resume draft</p>',
              },
            ],
          },
        },
        revision
      )
    );
    await screen.findByText('status.saved');
  });

  it('retains guest metadata drafts across activation changes and resets only the guest icon', async () => {
    const view = tenantView();
    view.runtimeTemplate.guestLanguages = view.runtimeTemplate.guestLanguages.slice(0, 2);
    const english = view.runtimeTemplate.guestLanguages[0]!;
    const other = view.runtimeTemplate.guestLanguages[1]!;
    const templateIcon = {
      url: 'https://example.org/template-language.svg',
      alternativeText: 'Template language icon',
    };
    english.icon = templateIcon;
    view.overrides = {
      staff: { feedback: { headline: 'Keep staff feedback' } },
      guestLanguages: [
        {
          locale: english.locale,
          icon: { url: 'https://example.org/own-language.svg', alternativeText: 'Own icon' },
          guest: { explanationHtml: '<p>Keep guest explanation</p>' },
        },
      ],
    };
    api.readTenant.mockResolvedValue(view);
    api.writeTenant.mockImplementation(async (overrides) => ({ ...view, overrides }));
    render(<SsfTenantContentV2Page page="languages" canManage />);
    const englishToggle = await screen.findByRole('checkbox', {
      name: `${english.nativeName} (${english.locale})`,
    });
    const otherToggle = screen.getByRole('checkbox', {
      name: `${other.nativeName} (${other.locale})`,
    });
    fireEvent.change(screen.getByLabelText('v2.nativeName'), {
      target: { value: 'Edited English name' },
    });
    fireEvent.change(screen.getByLabelText('v2.iconUrl'), {
      target: { value: 'https://example.org/draft-language.svg' },
    });
    fireEvent.change(screen.getByLabelText('v2.alternativeText'), {
      target: { value: 'Draft icon text' },
    });
    fireEvent.click(englishToggle);
    expect(otherToggle).toHaveProperty('disabled', true);
    const selector = screen.getByRole('combobox', { name: 'administration.languageVersion' });
    expect(selector).toHaveProperty('value', other.locale);
    expect(
      screen.queryByRole('option', { name: `Edited English name (${english.locale})` })
    ).toBeNull();
    fireEvent.click(englishToggle);
    expect(otherToggle).toHaveProperty('disabled', false);
    fireEvent.change(selector, { target: { value: english.locale } });
    expect(screen.getByLabelText('v2.nativeName')).toHaveProperty('value', 'Edited English name');
    expect(screen.getByLabelText('v2.iconUrl')).toHaveProperty(
      'value',
      'https://example.org/draft-language.svg'
    );
    expect(screen.getByLabelText('v2.alternativeText')).toHaveProperty('value', 'Draft icon text');
    fireEvent.change(screen.getByLabelText('v2.iconUrl'), { target: { value: '' } });
    expect(screen.queryByLabelText('v2.alternativeText')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'fields.inherit' }).at(-1)!);
    expect(screen.getByLabelText('v2.iconUrl')).toHaveProperty('value', templateIcon.url);
    expect(screen.getByLabelText('v2.alternativeText')).toHaveProperty(
      'value',
      templateIcon.alternativeText
    );
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() =>
      expect(api.writeTenant).toHaveBeenCalledWith(
        {
          staff: { feedback: { headline: 'Keep staff feedback' } },
          guestLanguages: [
            {
              locale: english.locale,
              guest: { explanationHtml: '<p>Keep guest explanation</p>' },
              nativeName: 'Edited English name',
            },
          ],
        },
        revision
      )
    );
    await screen.findByText('status.saved');
    expect(englishToggle).toHaveProperty('checked', true);
    expect(otherToggle).toHaveProperty('checked', true);
  });

  it('rejects out-of-range root retention without truncation', async () => {
    render(<SsfSystemContentV2Page page="default-configuration" />);
    await screen.findByRole('tab', { name: 'administration.sections.retention' });
    clickTab('administration.sections.retention');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'v2.recording.retentionHours' }), {
      target: { value: '8761' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect(api.writeSystem).not.toHaveBeenCalled());
    expect(
      (screen.getByRole('spinbutton', { name: 'v2.recording.retentionHours' }) as HTMLInputElement)
        .value
    ).toBe('8761');
  });

  it('retains a root policy draft and names affected tenants after a rejected write', async () => {
    api.writeSystem.mockRejectedValue(new SsfRecordingPolicyConflictError(['synthetic-alpha']));
    render(<SsfSystemContentV2Page page="default-configuration" />);
    await screen.findByRole('tab', { name: 'administration.sections.retention' });
    clickTab('administration.sections.retention');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'v2.recording.retentionHours' }), {
      target: { value: '48' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await screen.findByText('synthetic-alpha');
    expect(
      (screen.getByRole('spinbutton', { name: 'v2.recording.retentionHours' }) as HTMLInputElement)
        .value
    ).toBe('48');
  });

  it('keeps text editing and disables language membership changes when the catalogue is unavailable', async () => {
    api.readTenant.mockResolvedValue({ ...tenantView(), supportedLanguages: null });
    render(<SsfTenantContentV2Page page="languages" canManage />);
    const locale = (await screen.findByRole('combobox', {
      name: 'v2.locale',
    })) as HTMLSelectElement;
    expect(locale.disabled).toBe(true);
    expect(
      screen.getAllByRole('checkbox').every((field) => (field as HTMLInputElement).disabled)
    ).toBe(true);
    expect(
      (screen.getByRole('textbox', { name: 'v2.nativeName' }) as HTMLInputElement).disabled
    ).toBe(false);
  });

  it('clears an optional feedback length and retains a supported uneditable question', async () => {
    const view = tenantView();
    view.runtimeTemplate.staff.feedback.questions.push({
      id: 'additional',
      type: 'longText',
      question: 'Keep this',
    });
    api.readTenant.mockResolvedValue(view);
    render(<SsfTenantContentV2Page page="feedback" canManage />);
    const length = (await screen.findAllByLabelText('v2.maxLength')).find(
      (node) => !node.closest('[hidden]')
    )!;
    fireEvent.change(length, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect(api.writeTenant).toHaveBeenCalled());
    const question = api.writeTenant.mock.calls[0]?.[0].staff.feedback.questions[0];
    expect(question).toEqual({ id: 'improvementIdeas', maxLength: null });
    expect(api.writeTenant.mock.calls[0]?.[0].staff.feedback.questions).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'additional' })])
    );
  });

  it('exposes and focuses a failed question in a hidden feedback language', async () => {
    render(<SsfTenantContentV2Page page="feedback" canManage />);
    await screen.findByRole('tab', { name: 'administration.sections.guests' });
    clickTab('administration.sections.guests');
    const field = screen
      .getAllByLabelText('v2.questionText')
      .find((node) => !node.closest('[hidden]')) as HTMLInputElement;
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'administration.languageVersion' }), {
      target: { value: 'tr' },
    });
    clickTab('administration.sections.staff');
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect((document.activeElement as HTMLInputElement).value).toBe(''));
    expect(screen.getByRole('combobox', { name: 'administration.languageVersion' })).toHaveProperty(
      'value',
      'en'
    );
    expect(document.activeElement?.closest('details')?.open).toBe(true);
    expect(api.writeTenant).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('combobox', { name: 'administration.languageVersion' }), {
      target: { value: 'tr' },
    });
    const otherQuestion = screen
      .getAllByLabelText('v2.questionText')
      .find((node) => !node.closest('[hidden]'))!;
    fireEvent.change(otherQuestion, { target: { value: 'Keep editing this language' } });
    expect(screen.getByRole('combobox', { name: 'administration.languageVersion' })).toHaveProperty(
      'value',
      'tr'
    );
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'administration.languageVersion' })
      ).toHaveProperty('value', 'en')
    );
    expect(api.writeTenant).not.toHaveBeenCalled();
  });

  it('respects root language and tab choices after legal validation until the next save', async () => {
    const view = rootView();
    const consent = {
      headline: 'Consent',
      bodyHtml: '<p>Consent body</p>',
      acceptLabel: 'Yes',
      declineLabel: 'No',
    };
    const sourceLocale = view.runtimeTemplate.legalTexts!.sourceLocale;
    // This regression needs two legal locales and one staff field. Keep all other
    // aggregate data valid without mounting unrelated question/consent editors.
    view.installation.localization.feedback.questions =
      view.installation.localization.feedback.questions.slice(0, 1);
    view.runtimeTemplate.staff.feedback.questions =
      view.runtimeTemplate.staff.feedback.questions.slice(0, 1);
    view.runtimeTemplate.guestLanguages = view.runtimeTemplate.guestLanguages.slice(0, 1);
    view.runtimeTemplate.guestLanguages[0]!.feedback.questions =
      view.runtimeTemplate.guestLanguages[0]!.feedback.questions.slice(0, 1);
    view.runtimeTemplate.legalTexts!.localizations = [sourceLocale, 'en'].map((locale) => ({
      locale,
      mode2Consent: { ...consent },
      mode3Consent: null,
      guestRecordingRelease: null,
      staffRecordingRelease: null,
      recordingStatus: null,
    }));
    if (view.runtimeTemplate.recording) view.runtimeTemplate.recording.texts = [];
    api.readSystem.mockResolvedValue(view);
    render(<SsfSystemContentV2Page page="default-content" />);
    const templateTab = await screen.findByRole('tab', { name: 'v2.template' });
    fireEvent.mouseDown(templateTab, { button: 0, ctrlKey: false });
    const wordingTab = screen.getByRole('tab', { name: 'administration.sections.wording' });
    const staffTab = screen.getByRole('tab', { name: 'administration.sections.staff' });
    fireEvent.mouseDown(wordingTab, { button: 0, ctrlKey: false });
    const wording = within(
      screen.getByRole('tabpanel', { name: 'administration.sections.wording' })
    );
    const visibleHeadline = () =>
      wording
        .getAllByLabelText('v2.legalTexts.headline')
        .find((node) => !node.closest('[hidden]'))!;
    const consentGroup = visibleHeadline().closest('details');
    assert.isNotNull(consentGroup);
    consentGroup.open = true;
    fireEvent.change(visibleHeadline(), { target: { value: '' } });
    fireEvent.click(wording.getByRole('button', { name: 'v2.recording.toPrompts' }));
    expect(document.activeElement).toBe(
      wording.getByRole('region', { name: 'administration.recordingWording' })
    );
    fireEvent.click(wording.getByRole('button', { name: 'v2.legalTexts.toReleases' }));
    expect(document.activeElement).toBe(
      wording.getByRole('region', { name: 'v2.legalTexts.title' })
    );
    expect(visibleHeadline()).toHaveProperty('value', '');
    expect(api.writeSystem).not.toHaveBeenCalled();
    consentGroup.open = false;
    const save = screen.getByRole('button', { name: 'actions.save' });
    fireEvent.click(save);
    await waitFor(() => expect(document.activeElement).toHaveProperty('value', ''));
    expect(consentGroup.open).toBe(true);
    const selector = wording.getByRole('combobox', { name: 'administration.languageVersion' });
    fireEvent.change(selector, { target: { value: 'en' } });
    fireEvent.change(visibleHeadline(), { target: { value: 'English edit' } });
    expect(selector).toHaveProperty('value', 'en');
    fireEvent.mouseDown(staffTab, { button: 0, ctrlKey: false });
    fireEvent.change(screen.getByLabelText('v2.dashboardHeadline'), {
      target: { value: 'Continue on another tab' },
    });
    expect(staffTab.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(save);
    await waitFor(() => expect(wordingTab.getAttribute('aria-selected')).toBe('true'));
    expect(selector).toHaveProperty('value', sourceLocale);
    expect(api.writeSystem).not.toHaveBeenCalled();
  });

  it('keeps legal source and localisation membership separate from guest languages', async () => {
    render(<SsfSystemContentV2Page page="default-content" />);
    await screen.findByRole('tab', { name: 'v2.template' });
    clickTab('v2.template');
    clickTab('administration.sections.wording');
    expect(
      (screen.getByRole('combobox', { name: 'v2.legalTexts.sourceLocale' }) as HTMLSelectElement)
        .value
    ).toBe('de-DE');
    fireEvent.change(screen.getByRole('combobox', { name: 'v2.legalTexts.newLanguage' }), {
      target: { value: 'ar' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'v2.legalTexts.addLanguage' }));
    expect(screen.getByRole('combobox', { name: 'administration.languageVersion' })).toHaveProperty(
      'value',
      'ar'
    );
    expect(screen.getByRole('combobox', { name: 'v2.legalTexts.sourceLocale' })).toHaveProperty(
      'value',
      'de-DE'
    );
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect(api.writeSystem).toHaveBeenCalled());
    const next = api.writeSystem.mock.calls[0]?.[0].runtimeTemplate;
    expect(next.legalTexts.localizations).toEqual(
      expect.arrayContaining([expect.objectContaining({ locale: 'ar', mode2Consent: null })])
    );
    expect(next.guestLanguages.map((entry: { locale: string }) => entry.locale)).not.toContain(
      'ar'
    );
  });
  it('propagates an explicit whole-logo reset while removing its equal pinned alternative text', async () => {
    const view = tenantView();
    view.runtimeTemplate.branding.logo = {
      url: 'https://example.org/template.svg',
      alternativeText: 'Same',
    };
    view.overrides = {
      branding: { logo: { url: 'https://example.org/own.svg', alternativeText: 'Same' } },
    };
    api.readTenant.mockResolvedValue(view);
    render(<SsfTenantContentV2Page page="appearance" canManage />);
    await screen.findByRole('textbox', { name: 'v2.logoUrl' });
    fireEvent.click(screen.getAllByRole('button', { name: 'fields.inherit' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect(api.writeTenant).toHaveBeenCalledWith({}, revision));
  });
});

describe('passphrase file administration', () => {
  afterEach(cleanup);
  beforeEach(() => {
    vi.clearAllMocks();
    api.readSystem.mockResolvedValue(rootView());
    api.writeSystem.mockImplementation(async (input) => ({ ...rootView(), ...input }));
  });
  it('saves an explicit installation default with a translated label and warning', async () => {
    const view = rootView();
    view.runtimeTemplate.recording = { recoveryMode: 'enhanced', verificationRequired: false };
    api.readSystem.mockResolvedValue(view);
    render(<SsfSystemContentV2Page page="default-configuration" />);
    await screen.findByRole('tab', { name: 'administration.sections.settings' });
    clickTab('administration.sections.settings');
    const toggle = await screen.findByRole('checkbox', {
      name: 'v2.recording.passphraseFileEnabled',
    });
    expect(screen.queryByRole('combobox', { name: 'v2.recording.recoveryMode' })).toBeNull();
    const checks = within(screen.getByRole('group', { name: 'v2.recording.identityGroup' }));
    expect(checks.getByRole('combobox', { name: 'v2.recording.idCheck' })).toBeTruthy();
    expect(checks.getByRole('combobox', { name: 'v2.recording.signature' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'v2.recording.verificationRequired' })).toBeNull();
    expect(toggle).toHaveProperty('checked', false);
    expect(screen.getByText('v2.recording.passphraseFileNotice')).toBeTruthy();
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
    await waitFor(() => expect(api.writeSystem).toHaveBeenCalled());
    expect(api.writeSystem.mock.calls[0]?.[0].runtimeTemplate.recording).toMatchObject({
      passphraseFileEnabled: true,
      recoveryMode: 'enhanced',
      verificationRequired: false,
    });
    expect(api.writeSystem.mock.calls[0]?.[1]).toBe(revision);
  });
  it.each([true, false])(
    'preserves explicit tenant choice %j and resets to inheritance',
    async (enabled) => {
      const view = tenantView();
      view.runtimeTemplate.recording = {
        legalBasis: 'consent',
        signature: 'off',
        idCheck: 'off',
        verificationRequired: false,
        recoveryMode: 'standard',
        timestampAuthorityUrl: 'https://tsa.example.org',
        auditRetentionHours: 8760,
        passphraseFileEnabled: enabled,
      };
      api.readTenant.mockResolvedValue(view);
      api.writeTenant.mockImplementation(async (overrides) => ({ ...view, overrides }));
      render(<SsfTenantContentV2Page page="recordings" canManage />);
      const select = (await screen.findByRole('combobox', {
        name: 'v2.recording.passphraseFileEnabled',
      })) as HTMLSelectElement;
      expect(select.value).toBe('');
      expect(Array.from(select.options).map(({ textContent }) => textContent)).toEqual([
        'v2.inherited',
        'administration.enabled',
        'administration.disabled',
      ]);
      fireEvent.change(select, { target: { value: String(enabled) } });
      fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
      await waitFor(() =>
        expect(api.writeTenant).toHaveBeenLastCalledWith(
          { recording: { passphraseFileEnabled: enabled } },
          revision
        )
      );
      await screen.findByText('status.saved');
      fireEvent.change(
        screen.getByRole('combobox', { name: 'v2.recording.passphraseFileEnabled' }),
        { target: { value: '' } }
      );
      fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
      await waitFor(() => expect(api.writeTenant).toHaveBeenLastCalledWith({}, revision));
    }
  );
  it.each(['signature', 'idCheck'])(
    'opens field help for the read-only %s without editing the policy',
    async (key) => {
      render(<SsfTenantContentV2Page page="recordings" canManage={false} />);
      const field = await screen.findByRole('combobox', { name: `v2.recording.${key}` });
      expect(field).toHaveProperty('disabled', true);
      const description = document.getElementById(field.getAttribute('aria-describedby')!);
      expect(description?.textContent).toContain(`fieldHelp.hints.${key}`);
      const trigger = within(description!).getByRole('button', { name: 'fieldHelp.open' });
      trigger.focus();
      fireEvent.click(trigger);
      const dialog = await screen.findByRole('dialog', { name: `v2.recording.${key}` });
      expect(within(dialog).getByText(`fieldHelp.details.${key}`)).toBeTruthy();
      fireEvent.click(within(dialog).getByRole('button', { name: 'fieldHelp.close' }));
      await waitFor(() => expect(document.activeElement).toBe(trigger));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(api.writeTenant).not.toHaveBeenCalled();
    }
  );

  it('keeps the passphrase policy disabled for read-only tenant users', async () => {
    api.readTenant.mockResolvedValue(tenantView());
    render(<SsfTenantContentV2Page page="recordings" canManage={false} />);
    expect(
      await screen.findByRole('combobox', { name: 'v2.recording.passphraseFileEnabled' })
    ).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: 'actions.save' })).toBeNull();
  });
});
