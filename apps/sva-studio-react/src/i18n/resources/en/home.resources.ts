export const homeENResources = {
  branding: {
    kasselDialog: {
      title: 'KasselDIALOG',
      subtitle: 'The control interface for the virtual interpreter.',
      body: 'Sign in to manage your settings and users.',
      welcome: 'Here you can manage the City of Kassel’s virtual interpreter.',
    },
  },
  devAuth: {
    prompt: 'Local dev auth is active. Keycloak is bypassed for this session.',
  },
  hero: {
    anonymousEyebrow: 'Welcome',
    anonymousSubtitle: 'The shared interface for content, modules, and organizations.',
    anonymousBody:
      'Sign in to manage content, open specialist modules, and continue directly in your working context.',
    eyebrow: 'Studio workspace',
    openSourcePrefix: 'Open Source Software made with',
    openSourceLoveLabel: 'love',
    openSourceSuffix: 'in Bad Belzig',
    subtitle: 'Smart Village App self-service platform for content, modules, and extensions.',
    body: 'Manage content, account context, and connected modules in one shared interface with server-side authentication and authorization checks.',
  },
  session: {
    loading: 'Session is loading ...',
  },
  cards: {
    news: {
      title: 'Create news item',
      description: 'Write a new news item and prepare it for publication.',
    },
    events: {
      title: 'Create event',
      description: 'Add a new event with its date, location, and further details.',
    },
    media: {
      title: 'Upload media',
      description: 'Upload a new image or document to the central media library.',
    },
    users: {
      title: 'Open user management',
      description: 'Manage user accounts and their access to Studio.',
    },
  },
  authError: {
    loginFailed: 'Login failed. Please try again.',
    stateExpired: 'Login was cancelled or expired. Please sign in again.',
    sessionExpired: 'Your session has expired. Please sign in again.',
    insufficientRole:
      'You do not have permission to access this page. Please contact an administrator.',
    sessionLoadFailed: 'Session could not be loaded. Please sign in again.',
    requestId: 'Request ID: {{requestId}}',
    authFlowId: 'Auth flow: {{authFlowId}}',
    loginAction: 'Sign in again',
  },
} as const;
