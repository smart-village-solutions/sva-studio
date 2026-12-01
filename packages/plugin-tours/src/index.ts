import type { ContentTypeMutations, PluginDefinition } from '@sva/plugin-sdk';

import { pluginTours as descriptor } from './descriptor.js';
import { TourCreatePage } from './tour-create-page.js';
import { TourDetailPage } from './tour-detail-page.js';
import { setTourVisibility } from './tour-lifecycle.js';
import { ToursListPage } from './tours.pages.js';

export const pluginViewBindings = [
  { bindingKey: 'toursList', component: ToursListPage },
  { bindingKey: 'toursDetail', component: TourDetailPage },
  { bindingKey: 'toursEditor', component: TourCreatePage },
] as const;

const mutations: ContentTypeMutations = {
  status: {
    requiredAction: 'tours.update',
    supportedStatuses: ['draft', 'published'],
    execute: (id, status, principal) => setTourVisibility(id, status === 'published', principal),
  },
};

export const pluginTours: PluginDefinition = {
  ...descriptor,
  routes: [],
  contentTypes: descriptor.contentTypes?.map((definition) => ({ ...definition, mutations })),
};
