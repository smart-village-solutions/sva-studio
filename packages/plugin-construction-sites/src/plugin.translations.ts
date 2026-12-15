import type { PluginTranslations } from '@sva/plugin-sdk';
import { constructionSiteTranslationsDe } from './plugin.translations.de.js';
import { constructionSiteTranslationsEn } from './plugin.translations.en.js';
export const pluginConstructionSitesTranslations = {
  de: {
    'construction-sites': {
      ...constructionSiteTranslationsDe,
      fields: {
        ...constructionSiteTranslationsDe.fields,
        owner: 'Inhaber',
        ownerUnavailable: 'Unbekannt',
      },
    },
  },
  en: {
    'construction-sites': {
      ...constructionSiteTranslationsEn,
      fields: {
        ...constructionSiteTranslationsEn.fields,
        owner: 'Owner',
        ownerUnavailable: 'Unknown',
      },
    },
  },
} satisfies PluginTranslations;
