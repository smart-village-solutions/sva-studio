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
    deleteSharedTitle: 'Tour mit Stationen',
    deleteSharedDescription:
      '„{{name}}“ hat Stationen. Diese Tour kann derzeit nicht sicher gelöscht werden. Hier sehen Sie andere lesbare Touren, die dieselben Stationen verwenden.',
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
    deleteSharedTitle: 'Tour with stops',
    deleteSharedDescription:
      '“{{name}}” has stops and cannot currently be deleted safely. This list shows other tours you can view that use the same stops.',
    lifecycleUnconfirmed:
      'The action could not be confirmed. Reload the tour and check its status.',
  },
} as const;
