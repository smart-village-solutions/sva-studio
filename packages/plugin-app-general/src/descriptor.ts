import {
  definePluginModuleIamContract,
  definePluginPermissions,
  type PluginDefinition,
} from '@sva/plugin-sdk';

/**
 * Texts of the media picker on the page „Allgemein“ (slide images, decision 7). Every plugin with
 * a media picker brings them itself; worded like the voucher start page.
 */
const mediaPickerTexts = {
  de: {
    actions: {
      back: 'Zurück zur Übersicht',
      selectImage: 'Auswählen',
      uploadMedia: 'Medium hochladen',
    },
    fields: {
      description: 'Beschreibung',
      imageSearch: 'Dateiname filtern',
      imageTags: 'Nach Tag filtern',
      mediaCopyright: 'Copyright',
      title: 'Überschrift',
    },
    messages: {
      imagePickerEmpty: 'Keine Bilder gefunden.',
      loading: 'Wird geladen…',
      mediaPickerAltText: 'Alternativtext',
      mediaPickerBackToLibrary: 'Zurück zur Mediathek',
      mediaPickerBackToUpload: 'Zurück zum Upload',
      mediaPickerDescription: 'Wählen Sie ein öffentliches Bild aus der Studio-Medienbibliothek.',
      mediaPickerLibraryAction: 'Medium aus der Bibliothek hinzufügen',
      mediaPickerLicense: 'Lizenz',
      mediaPickerLinkAction: 'Medium per Link hinzufügen',
      mediaPickerLoadError: 'Medien konnten nicht geladen werden.',
      mediaPickerLoading: 'Medien werden geladen.',
      mediaPickerOpenMediaManagement: 'In Medienverwaltung öffnen',
      mediaPickerReviewDescription:
        'Ergänzen Sie Titel, Alternativtext und weitere Metadaten, bevor das Medium übernommen wird.',
      mediaPickerReviewMode: 'Prüfen',
      mediaPickerReviewTitle: 'Metadaten prüfen',
      mediaPickerSelectFile: 'Datei auswählen',
      mediaPickerTitle: 'Medium hinzufügen',
      mediaPickerUploadDescription:
        'Laden Sie ein Bild hoch und prüfen Sie danach die Metadaten vor der Übernahme.',
      mediaPickerUploadRegionLabel: 'Bilddatei hochladen',
      mediaPickerUploadSupportLabel: 'Unterstützt werden JPG, PNG und WebP.',
      mediaPickerUploadTitle: 'Neues Medium hochladen',
      mediaPickerUseMedia: 'Medium übernehmen',
      mediaPickerAssetLoadError: 'Das Medium konnte nicht geladen werden.',
      mediaPickerMetadataSaveError: 'Die Metadaten konnten nicht gespeichert werden.',
      mediaUrlInvalid: 'Die Bild-URL ist ungültig oder nicht dauerhaft speicherbar.',
      mediaUrlInsecureHttp:
        'Diese HTTP-Bild-URL wird unsicher übertragen und kann in HTTPS-Anwendungen blockiert werden.',
      mediaUrlUpgradedToHttps: 'Die Bild-URL wurde auf HTTPS aktualisiert.',
      mediaUrlHttpsUnavailable:
        'Für diese Bildadresse wurde keine funktionierende HTTPS-Version gefunden.',
    },
  },
  en: {
    actions: {
      back: 'Back to overview',
      selectImage: 'Select',
      uploadMedia: 'Upload media',
    },
    fields: {
      description: 'Description',
      imageSearch: 'Filter by file name',
      imageTags: 'Filter by tag',
      mediaCopyright: 'Copyright',
      title: 'Heading',
    },
    messages: {
      imagePickerEmpty: 'No images found.',
      loading: 'Loading…',
      mediaPickerAltText: 'Alt text',
      mediaPickerBackToLibrary: 'Back to library',
      mediaPickerBackToUpload: 'Back to upload',
      mediaPickerDescription: 'Choose a public image from the Studio media library.',
      mediaPickerLibraryAction: 'Add media from the library',
      mediaPickerLicense: 'License',
      mediaPickerLinkAction: 'Add media by link',
      mediaPickerLoadError: 'Media could not be loaded.',
      mediaPickerLoading: 'Loading media.',
      mediaPickerOpenMediaManagement: 'Open in media management',
      mediaPickerReviewDescription:
        'Complete title, alt text, and metadata before using this asset.',
      mediaPickerReviewMode: 'Review',
      mediaPickerReviewTitle: 'Review metadata',
      mediaPickerSelectFile: 'Choose file',
      mediaPickerTitle: 'Add media',
      mediaPickerUploadDescription: 'Upload an image and review its metadata before assigning it.',
      mediaPickerUploadRegionLabel: 'Upload image file',
      mediaPickerUploadSupportLabel: 'Supported formats: JPG, PNG, and WebP.',
      mediaPickerUploadTitle: 'Upload new media',
      mediaPickerUseMedia: 'Use media',
      mediaPickerAssetLoadError: 'The media asset could not be loaded.',
      mediaPickerMetadataSaveError: 'The metadata could not be saved.',
      mediaUrlInvalid: 'The image URL is invalid or not suitable for permanent storage.',
      mediaUrlInsecureHttp:
        'This HTTP image URL is transferred insecurely and may be blocked in HTTPS applications.',
      mediaUrlUpgradedToHttps: 'The image URL was updated to HTTPS.',
      mediaUrlHttpsUnavailable: 'No working HTTPS version was found for this image address.',
    },
  },
} as const;

const permissionIds = ['app-general.appConfiguration.read', 'app-general.appConfiguration.update'];

/**
 * Grants the general app settings: location features and intro (OpenSpec
 * `add-app-general-configuration`). The page „Allgemein“ lives under App in the host and writes
 * through the shared app configuration reconciliation; this plugin only owns the rights.
 */
export const pluginAppGeneral: PluginDefinition = {
  id: 'app-general',
  displayName: 'App · Allgemein',
  permissions: definePluginPermissions('app-general', [
    { id: 'app-general.appConfiguration.read', titleKey: 'app-general.permissions.read' },
    { id: 'app-general.appConfiguration.update', titleKey: 'app-general.permissions.update' },
  ]),
  moduleIam: definePluginModuleIamContract('app-general', {
    moduleId: 'app-general',
    permissionIds,
    systemRoles: [{ roleName: 'system_admin', permissionIds }],
  }),
  routes: [],
  navigation: [],
  translations: {
    de: {
      plugins: {
        'app-general': {
          description: 'Standortfunktionen und Intro der App unter App › Allgemein.',
        },
      },
      'app-general': {
        ...mediaPickerTexts.de,
        permissions: {
          read: 'Allgemeine Einstellungen der App ansehen',
          update: 'Allgemeine Einstellungen der App bearbeiten',
        },
      },
    },
    en: {
      plugins: {
        'app-general': { description: 'App location features and intro under App › General.' },
      },
      'app-general': {
        ...mediaPickerTexts.en,
        permissions: {
          read: 'View general app settings',
          update: 'Edit general app settings',
        },
      },
    },
  },
};
