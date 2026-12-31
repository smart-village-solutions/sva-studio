import { beforeEach, expect, it, vi } from 'vitest';

const synchronize = vi.hoisted(() => vi.fn());
vi.mock('../iam-instance-registry/mail-template-sync.js', () => ({
  synchronizeMailTemplate: synchronize,
}));
import { ensureAccountInvitationRealmValues } from './account-invitation-guard';

const actor = { instanceId: 'demo', actorAccountId: 'actor' };
beforeEach(() => vi.resetAllMocks());

it('prepares the invitation for the current tenant before sending', async () => {
  synchronize.mockResolvedValue({ status: 'synced' });
  await ensureAccountInvitationRealmValues(actor);
  expect(synchronize).toHaveBeenCalledExactlyOnceWith('demo', 'invitation', 'actor');
});

it('blocks sending if synchronization cannot be confirmed', async () => {
  synchronize.mockResolvedValue({ status: 'failed' });
  await expect(ensureAccountInvitationRealmValues(actor)).rejects.toMatchObject({
    code: 'account_invitation_template_drift',
    statusCode: 409,
    retryable: false,
  });
});

it('blocks sending if synchronization throws', async () => {
  synchronize.mockRejectedValue(new Error());
  await expect(ensureAccountInvitationRealmValues(actor)).rejects.toMatchObject({
    code: 'account_invitation_template_drift',
  });
});
