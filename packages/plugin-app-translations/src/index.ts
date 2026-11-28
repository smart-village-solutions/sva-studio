import type { PluginDefinition, PluginViewBinding } from '@sva/plugin-sdk';
import { appTranslationsPlugin as descriptor } from './descriptor.js';
import {
  CatalogsPage,
  PlatformTranslationCatalogsPage,
  TranslationCatalogsPage,
} from './catalog.page.js';
export { CatalogsPage } from './catalog.page.js';
export const pluginViewBindings = [
  { bindingKey: 'appTexts', component: CatalogsPage },
  { bindingKey: 'adminAppTranslations', component: PlatformTranslationCatalogsPage },
] satisfies readonly PluginViewBinding[];

export const appTranslationsPlugin: PluginDefinition = {
  ...descriptor,
  routes: descriptor.routes.map((route) => ({ ...route, component: TranslationCatalogsPage })),
};
