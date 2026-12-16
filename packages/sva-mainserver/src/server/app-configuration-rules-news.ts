import type { ModuleRules } from './app-configuration-rules-types.js';

const overridesNews = (block: unknown) =>
  !!block &&
  typeof block === 'object' &&
  (block as { query?: unknown }).query === 'newsItems' &&
  ('categoriesNews' in block || 'limitNews' in block);

export const newsRules: ModuleRules = {
  derive: {
    // A news block of the home screen with its own sections or number (decision 14).
    newsHomeOverride: (json) => {
      const config = (json as { homeScreenConfig?: unknown } | null)?.homeScreenConfig;
      return Array.isArray(config) && config.some(overridesNews);
    },
  },
};
