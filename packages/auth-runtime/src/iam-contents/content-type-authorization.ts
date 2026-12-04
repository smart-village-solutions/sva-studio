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

type ContentTypeAuthorizationState = Readonly<{
  readActionByContentType: ReadonlyMap<string, `${string}.read`>;
  organizationOptionalContentTypes: ReadonlySet<string>;
}>;

let state: ContentTypeAuthorizationState | undefined;

export const configureContentTypeAuthorization = (
  bindings: readonly ContentTypeAuthorizationBinding[]
): void => {
  state = {
    readActionByContentType: new Map(
      bindings.map((binding) => [binding.contentType, binding.readAction])
    ),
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
