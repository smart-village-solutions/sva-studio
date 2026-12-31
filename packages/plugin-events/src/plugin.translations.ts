import type { PluginTranslations } from '@sva/plugin-sdk';
import { eventsDELabels } from './plugin.translations.de.labels.js';
import { eventsDEEditor } from './plugin.translations.de.editor.js';
import { eventsENLabels } from './plugin.translations.en.labels.js';
import { eventsENEditor } from './plugin.translations.en.editor.js';

export const pluginEventsTranslations = {
  de: {
    events: {
      templates: {
        title: 'Terminvorlagen',
        selection: 'Vorlage auswählen',
        new: 'Neue Vorlage',
        apply: 'Ins Formular übernehmen',
        name: 'Vorlagenname',
        save: 'Als neue Vorlage speichern',
        update: 'Mit Formularwerten aktualisieren',
        delete: 'Vorlage löschen',
        load: 'Vorlagen laden',
        busy: 'Bitte warten …',
        confirmDelete: 'Vorlage wirklich löschen?',
        confirmUpdate: 'Vorlage mit den aktuellen Formularwerten überschreiben?',
        confirmApply: 'Aktuelle Eingaben durch die Vorlage ersetzen?',
        upload: 'Bitte neue Medien zuerst hochladen.',
        deleted: 'Vorlage gelöscht.',
        saved: 'Vorlage gespeichert.',
        duplicate: 'Dieser Name ist bereits vergeben.',
        error: 'Vorlagen konnten nicht geladen oder geändert werden.',
        applied: 'Vorlage übernommen. Bitte Datum ergänzen.',
      },
      ...eventsDELabels,
      ...eventsDEEditor,
    },
  },
  en: {
    events: {
      templates: {
        title: 'Event templates',
        selection: 'Select template',
        new: 'New template',
        apply: 'Apply to form',
        name: 'Template name',
        save: 'Save as new template',
        update: 'Update with form values',
        delete: 'Delete template',
        load: 'Load templates',
        busy: 'Please wait…',
        confirmDelete: 'Delete this template?',
        confirmUpdate: 'Overwrite the template with the current form values?',
        confirmApply: 'Replace current entries with the template?',
        upload: 'Please upload new media first.',
        deleted: 'Template deleted.',
        saved: 'Template saved.',
        duplicate: 'This name is already in use.',
        error: 'Could not load or change templates.',
        applied: 'Template applied. Please add the date.',
      },
      ...eventsENLabels,
      ...eventsENEditor,
    },
  },
} satisfies PluginTranslations;
