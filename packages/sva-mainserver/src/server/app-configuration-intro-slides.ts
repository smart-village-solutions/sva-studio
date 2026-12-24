import type { Node } from 'jsonc-parser';

import { introSlides, introSlideSchema } from '../app-configuration-intro.js';
import { entryListStrategy, projectEntryList } from './app-configuration-entry-list-strategy.js';

/**
 * Intro slides (OpenSpec `add-app-general-configuration`, decision 7): the file `appIntroSlides`
 * is the list itself. An empty list is a value: the app then skips the intro.
 */
export const projectIntroSlides = (node: Node) =>
  projectEntryList(node, introSlides, introSlideSchema, true);

export const introSlidesStrategy = entryListStrategy<'introSlides'>(
  introSlides as unknown as Parameters<typeof entryListStrategy>[0]
);
