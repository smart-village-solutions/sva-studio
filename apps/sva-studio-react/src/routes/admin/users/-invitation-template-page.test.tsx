import {
  DEFAULT_ACCOUNT_INVITATION_TEMPLATE,
  DEFAULT_EMAIL_VERIFICATION_TEMPLATE,
  type MailTemplateView,
} from '@sva/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setActiveLocale } from '../../../i18n';
import { IamHttpError } from '../../../lib/iam-api';

const api = vi.hoisted(() => ({
  getTenantAccountInvitationTemplate: vi.fn(),
  updateTenantAccountInvitationTemplate: vi.fn(),
  getVerification: vi.fn(),
  saveVerification: vi.fn(),
}));
vi.mock('../../../lib/iam-api-tenant-mail-templates', () => ({
  getTenantEmailVerificationTemplate: api.getVerification,
  updateTenantEmailVerificationTemplate: api.saveVerification,
}));

vi.mock('../../../lib/iam-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../lib/iam-api')>()),
  getTenantAccountInvitationTemplate: api.getTenantAccountInvitationTemplate,
  updateTenantAccountInvitationTemplate: api.updateTenantAccountInvitationTemplate,
}));

import { InvitationTemplatePage } from './-invitation-template-page';

const defaultView = {
  revision: 0,
  effectiveTemplate: { ...DEFAULT_ACCOUNT_INVITATION_TEMPLATE, revision: 0 },
  source: 'sva_default' as const,
  tenantName: 'Kassel',
  tenantHomepageUrl: 'https://kassel.example/',
};
const verificationView = {
  template: DEFAULT_EMAIL_VERIFICATION_TEMPLATE,
  stored: { revision: 3, kind: 'verification' },
  source: 'server',
  status: 'synced',
  studioTexts: {},
  keycloakTexts: {},
  realm: 'tenant-a',
  tenantName: 'Kassel',
};

describe('InvitationTemplatePage', () => {
  beforeEach(() => {
    api.getVerification.mockResolvedValue({ data: verificationView });
    api.saveVerification.mockResolvedValue({ data: { ...verificationView, source: 'instance' } });
    api.getTenantAccountInvitationTemplate.mockResolvedValue({ data: defaultView });
    api.updateTenantAccountInvitationTemplate.mockResolvedValue({
      data: {
        ...defaultView,
        revision: 1,
        source: 'instance',
        effectiveTemplate: { ...defaultView.effectiveTemplate, revision: 1 },
      },
    });
  });

  it('offers both templates and saves or removes the verification override through the session tenant API', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true)
    );
    render(<InvitationTemplatePage />);
    expect(screen.getByRole('heading', { name: 'E-Mail-Vorlagen' })).toBeTruthy();
    expect(await screen.findByText('Verwendete Vorlage: Servervorlage')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account-Einladung anpassen' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'E-Mail-Bestätigung anpassen' }));
    await screen.findByLabelText('Betreff');
    fireEvent.change(screen.getByLabelText('Betreff'), {
      target: { value: 'Adresse für Kassel bestätigen' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Vorlage speichern' }));
    await vi.waitFor(() =>
      expect(api.saveVerification).toHaveBeenCalledWith({
        operation: 'save',
        expectedRevision: 3,
        template: {
          ...DEFAULT_EMAIL_VERIFICATION_TEMPLATE,
          subject: 'Adresse für Kassel bestätigen',
        },
      })
    );
    await screen.findByText(/gespeichert und zurückgelesen/);
    fireEvent.click(screen.getByRole('button', { name: 'Allgemeine Vorlage verwenden' }));
    await vi.waitFor(() =>
      expect(api.saveVerification).toHaveBeenLastCalledWith({
        operation: 'save',
        expectedRevision: 3,
        template: null,
      })
    );
    expect(api.updateTenantAccountInvitationTemplate).not.toHaveBeenCalled();
  });

  afterEach(() => {
    setActiveLocale('de');
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    cleanup();
  });

  it('loads the inherited template and saves only the session tenant override', async () => {
    render(<InvitationTemplatePage />);
    expect(await screen.findByText('Verwendete Vorlage: Keycloak-Standard')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Account-Einladung anpassen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vorlage speichern' }));
    await vi.waitFor(() =>
      expect(api.updateTenantAccountInvitationTemplate).toHaveBeenCalledWith({
        expectedRevision: 0,
        template: {
          subject: DEFAULT_ACCOUNT_INVITATION_TEMPLATE.subject,
          body: DEFAULT_ACCOUNT_INVITATION_TEMPLATE.body,
          passwordSetupLinkLabel: DEFAULT_ACCOUNT_INVITATION_TEMPLATE.passwordSetupLinkLabel,
          tenantHomepageLinkLabel: DEFAULT_ACCOUNT_INVITATION_TEMPLATE.tenantHomepageLinkLabel,
        },
      })
    );
    expect((await screen.findByRole('status')).textContent).toContain('gespeichert');
  });

  it('restores the Keycloak default and disables the action once confirmed', async () => {
    const confirmation = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmation);
    const synchronization: MailTemplateView = {
      ...defaultView,
      template: defaultView.effectiveTemplate,
      stored: {
        instanceId: 'tenant-a',
        kind: 'invitation',
        revision: 0,
        template: null,
        syncStatus: 'pending',
        confirmedRealm: null,
        confirmedTexts: null,
      },
      studioTexts: { executeActionsSubject: 'Studio-Vorlage' },
      keycloakTexts: { executeActionsSubject: 'Keycloak-Text' },
      status: 'pending',
      realm: 'tenant-a',
      canAdopt: false,
    };
    api.getTenantAccountInvitationTemplate.mockResolvedValue({
      data: { ...defaultView, synchronization },
    });
    api.updateTenantAccountInvitationTemplate.mockResolvedValue({
      data: { ...defaultView, synchronization: { ...synchronization, status: 'synced' } },
    });

    render(<InvitationTemplatePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Account-Einladung anpassen' }));
    const action = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Keycloak-Standard wiederherstellen',
    });
    expect(action.disabled).toBe(false);
    expect(screen.queryByText('Gespeicherter Studio-Stand')).toBeNull();
    fireEvent.click(action);

    expect(confirmation).toHaveBeenCalledWith(
      'Die deutschen Einladungstexte im Realm entfernen und den Standard des aktiven Keycloak-Themes verwenden?'
    );
    expect(api.updateTenantAccountInvitationTemplate).toHaveBeenCalledWith({
      operation: 'transfer',
      expectedRevision: 0,
      expectedStudioTexts: synchronization.studioTexts,
      expectedKeycloakTexts: synchronization.keycloakTexts,
    });
    await vi.waitFor(() => expect(action.disabled).toBe(true));
  });

  it('resets the tenant override and reloads after a revision conflict', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true)
    );
    api.getTenantAccountInvitationTemplate.mockResolvedValueOnce({ data: defaultView });
    render(<InvitationTemplatePage />);
    await screen.findByText('Verwendete Vorlage: Keycloak-Standard');
    fireEvent.click(screen.getByRole('button', { name: 'Account-Einladung anpassen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Servervorlage verwenden' }));
    await vi.waitFor(() =>
      expect(api.updateTenantAccountInvitationTemplate).toHaveBeenCalledWith({
        expectedRevision: 0,
        template: null,
      })
    );
    expect(window.confirm).toHaveBeenCalled();
  });

  it('refreshes its revision after concurrent changes', async () => {
    api.updateTenantAccountInvitationTemplate.mockRejectedValueOnce(
      new IamHttpError({
        status: 409,
        code: 'account_invitation_template_revision_conflict',
        message: 'conflict',
      })
    );
    api.getTenantAccountInvitationTemplate
      .mockResolvedValueOnce({ data: defaultView })
      .mockResolvedValueOnce({ data: { ...defaultView, revision: 2, source: 'instance' } });
    render(<InvitationTemplatePage />);
    await screen.findByText('Verwendete Vorlage: Keycloak-Standard');
    fireEvent.click(screen.getByRole('button', { name: 'Account-Einladung anpassen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Vorlage speichern' }));
    await vi.waitFor(() => expect(api.getTenantAccountInvitationTemplate).toHaveBeenCalledTimes(2));
    expect((await screen.findByRole('status')).textContent).toContain('zwischenzeitlich geändert');
  });
});
