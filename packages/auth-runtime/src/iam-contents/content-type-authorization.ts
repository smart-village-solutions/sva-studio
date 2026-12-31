import { configureContentPermissionMetadata } from '../iam-authorization/permission-scope-semantics.js';

/**
 * Content-type-specific authorization facts. The host derives them from its content type
 * registry and configures them at startup, so this package keeps no list of plugin content
 * types. Configured but unknown content types use the core `content.read` action. Before the
 * host configures anything, both lookups throw, so a missed configuration surfaces as an error
 * instead of a silent `content.read` fallback or an unexplained 403.
 */
export type ContentTypeAuthorizationBinding = Readonly<{
  contentType: string;
  readAction: `${string}.read`;
  /** Read grants bound to an organization also apply without an active organization. */
  organizationOptional?: boolean;
}>;

type RegisteredActions = Parameters<typeof configureContentPermissionMetadata>[0][number] & {
  readonly contentType: string;
};

type ContentTypeAuthorizationState = Readonly<{
  registered: ReadonlyMap<string, RegisteredActions>;
  readActionByContentType: ReadonlyMap<string, `${string}.read`>;
  organizationOptionalContentTypes: ReadonlySet<string>;
}>;

const isReadAction = (action: string): action is `${string}.read` => action.endsWith('.read');

let state: ContentTypeAuthorizationState | undefined;

export const configureContentTypeAuthorization = (
  bindings: readonly ContentTypeAuthorizationBinding[],
  registered: readonly RegisteredActions[] = []
): void => {
  const readActionByContentType = new Map(
    bindings.map((binding) => [binding.contentType, binding.readAction] as const)
  );
  for (const { contentType, requiredReadAction } of registered) {
    const bound = readActionByContentType.get(contentType);
    if (!isReadAction(requiredReadAction) || (bound && bound !== requiredReadAction)) {
      throw new Error(`content_type_read_action_invalid:${contentType}`);
    }
    readActionByContentType.set(contentType, requiredReadAction);
  }
  configureContentPermissionMetadata(registered);
  state = {
    registered: new Map(registered.map((type) => [type.contentType, type])),
    readActionByContentType,
    organizationOptionalContentTypes: new Set(
      bindings
        .filter((binding) => binding.organizationOptional)
        .map((binding) => binding.contentType)
    ),
  };
};

const readConfiguredState = (): ContentTypeAuthorizationState => {
  if (!state) {
    throw new Error('content_type_authorization_not_configured');
  }
  return state;
};

export const resolveContentTypeReadAction = (contentType: string | undefined): `${string}.read` => {
  const { readActionByContentType } = readConfiguredState();
  return (contentType ? readActionByContentType.get(contentType) : undefined) ?? 'content.read';
};

export const isOrganizationOptionalContentType = (contentType: string): boolean =>
  readConfiguredState().organizationOptionalContentTypes.has(contentType);

/** The mutation and target search use the same registered source actions. */
export const resolveContentRecordActions = (contentType: string) =>
  readConfiguredState().registered.get(contentType);
