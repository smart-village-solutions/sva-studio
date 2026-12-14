export const invitationInstancesAdminDEResources = {
  title: 'Account-Einladung',
  open: 'Account-Einladung anpassen',
  dialogTitle: 'Account-Einladung anpassen',
  description:
    'Keycloak erzeugt weiterhin den sicheren Passwortlink und versendet die E-Mail. Hier pflegen Sie nur den instanzbezogenen Text.',
  serverDescription:
    'Diese Vorlage gilt für alle Instanzen ohne eigenen Text. Keycloak erzeugt weiterhin den sicheren Passwortlink und versendet die E-Mail.',
  keycloakDraftHint:
    'Für den Versand gilt der Keycloak-Standard. Die Felder und die Vorschau zeigen einen Studio-Entwurf. Speichern aktiviert diesen Entwurf als eigene Vorlage.',
  source: 'Verwendete Vorlage: {{source}}',
  sources: {
    instance: 'Instanzvorlage',
    server: 'Servervorlage',
    sva_default: 'SVA-Standard',
    keycloak: 'Keycloak-Standard',
  },
  tokens:
    'Erlaubte Platzhalter: {{tenantName}}, {{passwordSetupLink}}, {{tenantHomepageLink}}, {{linkExpiresIn}}. Der Passwortlink muss genau einmal im Nachrichtentext stehen.',
  subject: 'Betreff',
  body: 'Nachrichtentext',
  passwordLinkLabel: 'Beschriftung des Passwortlinks',
  homepageLinkLabel: 'Beschriftung des Startseitenlinks',
  preview: 'Vorschau mit Beispieldaten',
  previewExpiry: '30 Minuten',
  save: 'Vorlage speichern',
  resetInstance: 'Servervorlage verwenden',
  resetInstanceConfirm:
    'Die Instanzvorlage entfernen und künftig die Servervorlage oder den Keycloak-Standard verwenden?',
  resetServer: 'Keycloak-Standard verwenden',
  resetServerConfirm: 'Die Servervorlage entfernen und künftig den Keycloak-Standard verwenden?',
  saved: 'Im Studio gespeichert. Den Synchronisierungsstand zeigt der Keycloak-Abgleich.',
  saveConflict:
    'Die Vorlage wurde zwischenzeitlich geändert. Der aktuelle Stand wurde geladen; bitte prüfen Sie ihn und speichern Sie erneut.',
  saveFailed: 'Die Vorlage konnte nicht gespeichert werden.',
  invalid: 'Die Vorlage ist ungültig.',
  pageTitle: 'Templates',
  pageDescription: 'Textvorlagen dieser Studio-Installation verwalten.',
  destinationTitle: 'Ziel nach dem Passwortsetzen',
  destinationDescription:
    'Der Standard gilt für neu angelegte Konten. Bestehende Konten behalten ihren gespeicherten Einladungszweck.',
  destinationLabel: 'Standardziel für neue Einladungen',
  destinationStudio: 'Studio',
  destinationSsf: 'KasselDIALOG',
  destinationSave: 'Standardziel speichern',
  destinationSaved: 'Das Standardziel wurde gespeichert.',
  destinationSaveFailed: 'Das Standardziel konnte nicht gespeichert werden.',
  tenantPageTitle: 'E-Mail-Vorlagen',
  tenantPageDescription:
    'Texte für Account-Einladungen und E-Mail-Bestätigungen Ihrer Instanz verwalten.',
  loading: 'Vorlage wird geladen.',
  loadFailed: 'Die Vorlage konnte nicht geladen werden.',
  sampleTenantName: 'Beispiel-Tenant',
  sampleHomepageUrl: 'https://beispiel.invalid/',
} as const;
