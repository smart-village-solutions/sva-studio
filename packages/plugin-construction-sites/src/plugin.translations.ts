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
      list: {
        ...constructionSiteTranslationsDe.list,
        empty: 'Keine passenden Baustellen vorhanden.',
        provisionalEmpty: 'Im bisher verfügbaren Stand sind keine passenden Baustellen vorhanden.',
      },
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
      list: {
        ...constructionSiteTranslationsEn.list,
        empty: 'No matching construction sites.',
        provisionalEmpty: 'No matching construction sites in the available results.',
      },
      source: constructionSourceEn,
      fields: {
        ...constructionSiteTranslationsEn.fields,
        owner: 'Owner',
        ownerUnavailable: 'Unknown',
      },
    },
  },
} satisfies PluginTranslations;
