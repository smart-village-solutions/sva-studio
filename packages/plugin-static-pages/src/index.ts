export { pluginStaticPages } from './descriptor.js';

import { StaticPagesList } from './pages.js';
import { StaticPagesCreate, StaticPagesDetail } from './editor.js';

export const pluginViewBindings = [
  { bindingKey: 'staticPagesList', component: StaticPagesList },
  { bindingKey: 'staticPagesDetail', component: StaticPagesDetail },
  { bindingKey: 'staticPagesCreate', component: StaticPagesCreate },
] as const;
