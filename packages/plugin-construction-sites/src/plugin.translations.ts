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
      permissions: { ...constructionSiteTranslationsDe.permissions, delete: 'Baustellen löschen' },
      actions: { ...constructionSiteTranslationsDe.actions, delete: 'Löschen' },
      deleteDialog: {
        title: 'Baustelle löschen?',
        description: 'Möchten Sie die Baustelle „{{title}}“ endgültig löschen?',
        pending: 'Wird gelöscht…',
        error: 'Die Baustelle konnte nicht gelöscht werden.',
        done: 'Die Baustelle wurde gelöscht.',
      },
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
      permissions: {
        ...constructionSiteTranslationsEn.permissions,
        delete: 'Delete construction sites',
      },
      actions: { ...constructionSiteTranslationsEn.actions, delete: 'Delete' },
      deleteDialog: {
        title: 'Delete construction site?',
        description: 'Permanently delete the construction site “{{title}}”?',
        pending: 'Deleting…',
        error: 'The construction site could not be deleted.',
        done: 'The construction site was deleted.',
      },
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
