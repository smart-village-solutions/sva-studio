import React from 'react';
import { MainserverApiError, requestMainserverJson } from '@sva/plugin-sdk';
import type { NewsSectionEdit } from '@sva/sva-mainserver';
import { text } from './-module-page';

/**
 * News categories by name (OpenSpec `add-app-news-configuration`, decisions 6, 7 and 12). The route
 * answers with `news.appConfiguration.read` alone.
 */

type Category = { id?: string; name: string };
type CategoryId = NonNullable<NewsSectionEdit['categoryId']>;
export type NewsCategories = {
  status: 'loading' | 'error' | 'ready';
  /** What the status line says: loading, or loaded after a retry. */
  notice: string;
  /** Name of a category ID; one outside the news categories may be deleted or bound to other content. */
  nameOf: (id: CategoryId) => string;
  /** The category in the header of a section: „Kategorie Amtsblatt“. */
  headerOf: (id: CategoryId) => string;
  /** The news categories and `kept` IDs outside them, so they stay selectable. */
  optionsWith: (kept: readonly CategoryId[]) => { value: string; label: string }[];
  retry: () => void;
};

const load = () =>
  requestMainserverJson<{ data: readonly Category[] }, MainserverApiError>({
    url: '/api/v1/mainserver/categories?dataType=news_item',
    errorFactory: (code, message) => new MainserverApiError(code, message),
  });

/** Only IDs the file format knows: digits. */
const usable = (categories: readonly Category[]) =>
  categories.flatMap(({ id, name }) => (id && /^\d+$/u.test(id) ? [{ value: id, label: name }] : []));

const noticeOf = (status: NewsCategories['status'], attempt: number) => {
  if (status === 'loading') return text('news.categories.loading');
  return status === 'ready' && attempt > 0 ? text('news.categories.loaded') : '';
};

export const useNewsCategories = (): NewsCategories => {
  const [attempt, setAttempt] = React.useState(0);
  const [status, setStatus] = React.useState<NewsCategories['status']>('loading');
  const [options, setOptions] = React.useState<{ value: string; label: string }[]>([]);
  React.useEffect(() => {
    let active = true;
    setStatus('loading');
    load()
      .then(({ data }) => {
        if (!active) return;
        setOptions(usable(data));
        setStatus('ready');
      })
      .catch(() => active && setStatus('error'));
    return () => {
      active = false;
    };
  }, [attempt]);
  return React.useMemo(() => {
    const names = new Map(options.map((option) => [option.value, option.label]));
    const nameOf = (id: CategoryId) =>
      names.get(String(id)) ??
      text(status === 'ready' ? 'news.categories.notNews' : 'news.categories.byId', { id });
    return {
      status,
      notice: noticeOf(status, attempt),
      nameOf,
      headerOf: (id) =>
        names.has(String(id)) ? text('news.sections.category', { name: nameOf(id) }) : nameOf(id),
      optionsWith: (kept) => [
        ...kept
          .filter((id) => !names.has(String(id)))
          .map((id) => ({ value: String(id), label: nameOf(id) })),
        ...options,
      ],
      retry: () => setAttempt((value) => value + 1),
    };
  }, [options, status, attempt]);
};

/**
 * The chosen ID as it is written: in the type it has in the file (decision 7), else as a number, the
 * usual type in the files.
 */
export const typedCategoryId = (value: string, stored: readonly CategoryId[]): CategoryId => {
  const known = stored.find((id) => String(id) === value);
  if (known !== undefined) return known;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : value;
};

/** The chosen further categories; the same choice as in the file keeps the stored order. */
export const typedCategoryIds = (
  values: readonly string[],
  stored: readonly CategoryId[]
): CategoryId[] => {
  const chosen = new Set(values);
  const known = new Set(stored.map(String));
  return chosen.size === known.size && [...chosen].every((value) => known.has(value))
    ? [...stored]
    : values.map((value) => typedCategoryId(value, stored));
};
