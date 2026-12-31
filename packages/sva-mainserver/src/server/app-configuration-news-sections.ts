import type { Node } from 'jsonc-parser';

import { newsSections, newsSectionSchema } from '../app-configuration-news.js';
import { entryListStrategy, projectEntryList } from './app-configuration-entry-list-strategy.js';

/**
 * News sections (OpenSpec `add-app-news-configuration`): a list that can grow, shrink and be
 * reordered (decisions 4 and 5). An empty list is unusable stock: the app breaks on it.
 */
export const projectNewsSections = (node: Node) =>
  projectEntryList(node, newsSections, newsSectionSchema, false);

export const newsSectionsStrategy = entryListStrategy<'newsSections'>(
  newsSections as unknown as Parameters<typeof entryListStrategy>[0]
);
