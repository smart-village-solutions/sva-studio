import React from 'react';
import { useStudioTableQuery } from '@sva/studio-ui-react';

import {
  CategoriesApiError,
  flattenCategoryManagementForTable,
  listCategories,
  listCategoryManagement,
} from './categories.api.js';
import { messageFor, type Translator } from './categories.page-support.js';
import type { CategoryListItem, CategoryManagementItem } from './categories.types.js';

const EMPTY_CATEGORIES: readonly CategoryManagementItem[] = [];

type CategoryPageData =
  | { mode: 'management'; categories: readonly CategoryManagementItem[] }
  | { mode: 'read-only'; categories: readonly CategoryListItem[]; error?: unknown };

const readCategoryPage = async (signal: AbortSignal): Promise<CategoryPageData> => {
  try {
    return { mode: 'management', categories: await listCategoryManagement(undefined, signal) };
  } catch (error) {
    if (
      !(error instanceof CategoriesApiError) ||
      error.code !== 'category_management_access_denied'
    )
      throw error;
  }
  signal.throwIfAborted();
  try {
    return { mode: 'read-only', categories: await listCategories(undefined, signal) };
  } catch (error) {
    signal.throwIfAborted();
    return { mode: 'read-only', categories: [], error };
  }
};

export const useCategoryPageState = (pt: Translator) => {
  const list = useStudioTableQuery(['categories'], readCategoryPage);
  const categories = list.data?.mode === 'management' ? list.data.categories : EMPTY_CATEGORIES;
  const readOnly = list.data?.mode === 'read-only' ? list.data : null;
  const loading = list.state === 'loading';
  const loadError = list.error ?? readOnly?.error;
  const error = loadError ? messageFor(loadError, pt) : null;
  const reload = React.useCallback(async () => {
    const refreshed = await list.refresh();
    return refreshed?.mode === 'management' ? refreshed.categories : null;
  }, [list.refresh]);
  return {
    categories,
    readOnly,
    rows: flattenCategoryManagementForTable(categories),
    loading,
    error,
    reload,
  };
};
