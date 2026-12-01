export const tourLifecycleTranslations = {
  de: {
    permissions: {
      read: 'Touren lesen',
      create: 'Touren anlegen',
      update: 'Touren bearbeiten',
      delete: 'Touren löschen',
    },
    actions: { create: 'Tour anlegen', update: 'Tour bearbeiten', delete: 'Tour löschen' },
    publish: 'Veröffentlichen',
    withdraw: 'Zurückziehen',
    deleteTitle: 'Tour endgültig löschen?',
    deleteDescription: 'Die Tour „{{name}}“ wird endgültig gelöscht.',
    deleting: 'Löschung wird geprüft …',
    deleteSharedTitle: 'Gemeinsam genutzte Stationen',
    deleteSharedDescription:
      'Andere Touren verwenden Stationen von „{{name}}“. Wenn Sie fortfahren, bleiben diese Stationen bei den anderen Touren erhalten.',
    deleteSharedConfirm: 'Trotzdem löschen',
    deleteImpactChanged: 'Betroffene Touren haben sich geändert. Prüfen Sie die Löschung erneut.',
    deleteHiddenTours: 'Weitere betroffene Touren ohne Lesezugriff: {{count}}',
    lifecycleUnconfirmed:
      'Die Aktion konnte nicht bestätigt werden. Laden Sie die Tour neu und prüfen Sie ihren Status.',
  },
  en: {
    permissions: {
      read: 'View tours',
      create: 'Create tours',
      update: 'Edit tours',
      delete: 'Delete tours',
    },
    actions: { create: 'Create tour', update: 'Edit tour', delete: 'Delete tour' },
    publish: 'Publish',
    withdraw: 'Unpublish',
    deleteTitle: 'Permanently delete this tour?',
    deleteDescription: 'The tour “{{name}}” will be permanently deleted.',
    deleting: 'Checking deletion …',
    deleteSharedTitle: 'Shared stops',
    deleteSharedDescription:
      'Other tours use stops from “{{name}}”. If you continue, the shared stops will remain on those other tours.',
    deleteSharedConfirm: 'Delete anyway',
    deleteImpactChanged: 'The affected tours have changed. Review the deletion again.',
    deleteHiddenTours: 'Other affected tours you cannot view: {{count}}',
    lifecycleUnconfirmed:
      'The action could not be confirmed. Reload the tour and check its status.',
  },
} as const;
