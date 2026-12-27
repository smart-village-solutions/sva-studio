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
