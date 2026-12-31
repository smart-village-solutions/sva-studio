import type { IamContentListItem } from '@sva/core';
import { resolveStudioContentDetailPath, type RegisteredStudioContentType } from '@sva/plugin-sdk';

import { t } from '../i18n';

const createStudioContentTypeMap = (
  studioContentTypes: readonly RegisteredStudioContentType[]
): ReadonlyMap<string, RegisteredStudioContentType> =>
  new Map(studioContentTypes.map((definition) => [definition.contentType, definition] as const));

const hasGrantedAction = (permissionActions: readonly string[], actionId: string): boolean =>
  permissionActions.includes(actionId);

export const filterStudioContentTypesByAssignedModules = (
  definitions: readonly RegisteredStudioContentType[],
  assignedModules: readonly string[] | undefined
): readonly RegisteredStudioContentType[] =>
  assignedModules?.includes('static-pages')
    ? definitions
    : definitions.filter(({ contentType }) => contentType !== 'static-pages.page');

export const resolveStudioContentTypeLabel = (definition: RegisteredStudioContentType): string => {
  if (!definition.titleKey) {
    return definition.displayName;
  }

  const localizedLabel = t(definition.titleKey);
  return localizedLabel === definition.titleKey ? definition.displayName : localizedLabel;
};

type CreatableContentType = RegisteredStudioContentType & {
  requiredCreateAction: string;
  createPath: string;
};

export const filterCreatableStudioContentTypes = (
  studioContentTypes: readonly RegisteredStudioContentType[],
  permissionActions: readonly string[]
): readonly CreatableContentType[] =>
  studioContentTypes.filter(
    (type): type is CreatableContentType =>
      type.requiredCreateAction !== undefined &&
      type.createPath !== undefined &&
      hasGrantedAction(permissionActions, type.requiredCreateAction) &&
      (type.contentType !== 'static-pages.page' ||
        hasGrantedAction(permissionActions, type.requiredReadAction))
  );

export const filterRegisteredStudioContentItems = (
  items: readonly IamContentListItem[],
  studioContentTypes: readonly RegisteredStudioContentType[],
  permissionActions: readonly string[]
): readonly Readonly<{ item: IamContentListItem; definition: RegisteredStudioContentType }>[] => {
  const byType = createStudioContentTypeMap(studioContentTypes);

  return items.flatMap((item) => {
    const definition = byType.get(item.contentType);
    if (!definition || !hasGrantedAction(permissionActions, definition.requiredReadAction)) {
      return [];
    }

    return [{ item, definition }] as const;
  });
};

export const resolveStudioContentEditPath = (
  item: Pick<IamContentListItem, 'id' | 'contentType'>,
  studioContentTypes: readonly RegisteredStudioContentType[]
): string | null => {
  const definition = createStudioContentTypeMap(studioContentTypes).get(item.contentType);
  return definition ? resolveStudioContentDetailPath(definition, item.id) : null;
};
