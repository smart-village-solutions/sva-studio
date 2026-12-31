/**
 * Follow documents and their lead document (contract, decision 11): their variant follows the
 * chosen variant of the lead, so they are only saved together with it (`saveAppConfigurationPage`).
 */
export const appConfigurationFollowers: Readonly<Record<string, string>> = {
  appIntroSlides: 'globalSettings',
};
