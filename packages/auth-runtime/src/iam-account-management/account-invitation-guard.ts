import { KeycloakAdminRequestError } from '../keycloak-admin-client.js';
import { synchronizeMailTemplate } from '../iam-instance-registry/mail-template-sync.js';

export const ensureAccountInvitationRealmValues = async (input: {
  readonly instanceId: string;
  readonly actorAccountId: string;
}): Promise<void> => {
  try {
    const view = await synchronizeMailTemplate(input.instanceId, 'invitation', input.actorAccountId);
    if (view.status === 'synced') return;
  } catch { /* A failed comparison must never authorize a send. */ }
  throw new KeycloakAdminRequestError({
    message: 'Die Einladungsvorlage konnte nicht automatisch mit Keycloak abgeglichen werden. Bitte versuchen Sie den Versand erneut.',
    statusCode: 409, code: 'account_invitation_template_drift', retryable: false,
  });
};
