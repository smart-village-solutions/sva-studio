import type { SuccessfulExternalContentMutation } from './external-content-mutations.js';

export const buildMainserverContentMutation = ({
  actingPrincipalType,
  row,
  ownershipPrincipal,
  preserveExistingContentState,
  ...mutation
}: Pick<
  SuccessfulExternalContentMutation,
  | 'instanceId'
  | 'actorAccountId'
  | 'actorDisplayName'
  | 'mutationRef'
  | 'operation'
  | 'sourceEntityType'
  | 'sourceEntityId'
  | 'contentType'
> & {
  readonly actingPrincipalType?: 'organization' | 'user';
  readonly ownershipPrincipal?: SuccessfulExternalContentMutation['ownershipPrincipal'];
  readonly preserveExistingContentState?: boolean;
  readonly row: Pick<
    SuccessfulExternalContentMutation,
    'organizationId' | 'title' | 'payload' | 'status' | 'publishedAt' | 'authorDisplayMode'
  > & {
    readonly author: string;
    readonly ownerUserId?: string;
    readonly ownerOrganizationId?: string;
  };
}): SuccessfulExternalContentMutation => {
  const ownerOnly = Boolean(ownershipPrincipal && preserveExistingContentState);
  const isPersonalAuthor = actingPrincipalType === 'user' || (!ownerOnly && !row.organizationId);
  // Only an explicit transfer may change an existing owner. These fields are insert-only.
  const personal = row.ownerUserId && !row.ownerOrganizationId ? row.ownerUserId : undefined;
  const team = row.ownerOrganizationId && !row.ownerUserId ? row.ownerOrganizationId : undefined;
  return {
    ...mutation,
    sourceSystem: 'mainserver',
    ...(preserveExistingContentState ? { preserveExistingContentState: true } : {}),
    ...(ownershipPrincipal
      ? {
          ownershipPrincipal,
          ...(ownershipPrincipal.type === 'organization'
            ? { organizationId: ownershipPrincipal.id }
            : {}),
        }
      : personal
        ? { confirmedExternalOwner: { type: 'account' as const, id: personal } }
        : team
          ? { organizationId: team }
          : { organizationId: row.organizationId, externalOwnershipUnassigned: true }),
    title: row.title,
    payload: row.payload,
    status: row.status,
    ...(row.publishedAt ? { publishedAt: row.publishedAt } : {}),
    authorDisplayMode: isPersonalAuthor ? 'user' : row.authorDisplayMode,
    authorDisplayName:
      isPersonalAuthor && !ownershipPrincipal ? mutation.actorDisplayName : row.author,
  };
};
