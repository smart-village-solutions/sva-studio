/** Standard CRUD declaration used in route tests without the host plugin bootstrap. */
export const resolveContentRecordActions: typeof import('@sva/auth-runtime/server').resolveContentRecordActions =
  (contentType) => {
    const [plugin] = contentType.split('.');
    return {
      contentType,
      requiredReadAction: `${plugin}.read`,
      requiredUpdateAction: `${plugin}.update`,
      requiredDeleteAction: `${plugin}.delete`,
    };
  };

export const authorizeMainserverDataProviderAccessBatch: typeof import('@sva/auth-runtime/server').authorizeMainserverDataProviderAccessBatch =
  async ({ checks, targets }) =>
    checks.map(() =>
      targets.map(({ dataProviderId }) => ({
        allowed: dataProviderId !== 'foreign',
        authorizationMode: 'exact' as const,
        resolverMode: 'automatic' as const,
        reason:
          dataProviderId === 'foreign' ? ('data_provider_mismatch' as const) : ('allowed' as const),
      }))
    );
