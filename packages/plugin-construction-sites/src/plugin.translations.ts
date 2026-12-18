import type { PluginTranslations } from '@sva/plugin-sdk';
import {
  constructionSourceDe,
  constructionSourceEn,
} from './construction-sites.geometry-translations.js';
import { constructionSiteTranslationsDe } from './plugin.translations.de.js';
import { constructionSiteTranslationsEn } from './plugin.translations.en.js';
export const pluginConstructionSitesTranslations = {
  de: {
    'construction-sites': {
      ...constructionSiteTranslationsDe,
      source: constructionSourceDe,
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
      source: constructionSourceEn,
      fields: {
        ...constructionSiteTranslationsEn.fields,
        owner: 'Owner',
        ownerUnavailable: 'Unknown',
      },
    },
  },
} satisfies PluginTranslations;
