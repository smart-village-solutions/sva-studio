import { createStaticPageService } from './service-static-pages.js';
import { createAppConfigurationService } from './service-app-configuration.js';
import { createServiceContext } from './service-context.js';
import { createCategoryService } from './service-categories.js';
import { createCategoryMutationService } from './service-category-mutations.js';
import { createCategorySaveService } from './service-category-save.js';
import { createNewsService } from './service-news.js';
import { createEventService } from './service-events.js';
import { createItemService } from './service-items.js';
import { createPoiService } from './service-poi.js';
import { createVoucherService } from './service-vouchers.js';
import { createJobService } from './service-jobs.js';
import { createConstructionSiteService } from './service-construction-sites.js';
import { createSurveyWasteService } from './service-surveys-waste.js';
import type { SvaMainserverServiceOptions } from './service-context.js';
export type { SvaMainserverServiceOptions } from './service-context.js';

export const createSvaMainserverService = (options: SvaMainserverServiceOptions = {}) => {
  const context = createServiceContext(options);
  const { listCategories, listCategoryManagement } = createCategoryService(context);
  const { saveCategory } = createCategorySaveService(context);
  const { deleteCategory } = createCategoryMutationService(context);
  const {
    listNews,
    listProjection,
    getNews,
    createNews,
    updateNews,
    sendNewsPush,
    deleteNews,
    changeNewsVisibility,
  } = createNewsService(context);
  const {
    listEvents,
    getEvent,
    getEventDetail,
    createEvent,
    updateEvent,
    changeEventVisibility,
    deleteEvent,
  } = createEventService(context);
  const {
    listPoi,
    listStationPoiOptions,
    listGenericItems,
    changeGenericItemVisibility,
    getGenericItem,
    createGenericItem,
    updateGenericItem,
    deleteGenericItem,
  } = createItemService(context);
  const {
    getPoi,
    getPoiDetail,
    createPoi,
    updatePoi,
    deletePoi,
    changePoiVisibility,
    transferContentOwnership,
    createOrUpdateStaticContent,
  } = createPoiService(context);
  const {
    listSurveys,
    getSurvey,
    getSurveyResults,
    createSurvey,
    updateSurvey,
    deleteSurvey,
    releaseSurveyFreeTextResponse,
    listWasteSyncSnapshot,
    createWastePickupTimes,
    deleteWastePickupTimes,
  } = createSurveyWasteService(context);
  const {
    getConnectionStatus,
    getQueryRootTypename,
    getMutationRootTypename,
    loadDataProviderIdentity,
  } = context;

  return {
    ...createAppConfigurationService(context),
    ...createStaticPageService(context),
    ...createJobService(context),
    ...createConstructionSiteService(context),
    ...createVoucherService(context),
    createOrUpdateStaticContent,
    createEvent,
    createGenericItem,
    createNews,
    createPoi,
    createSurvey,
    changeNewsVisibility,
    changeEventVisibility,
    changeGenericItemVisibility,
    changePoiVisibility,
    deleteEvent,
    deleteGenericItem,
    deleteNews,
    deletePoi,
    deleteSurvey,
    getConnectionStatus,
    getEvent,
    getEventDetail,
    getGenericItem,
    getMutationRootTypename,
    getNews,
    getPoi,
    getPoiDetail,
    getQueryRootTypename,
    getSurvey,
    getSurveyResults,
    listCategories,
    listCategoryManagement,
    saveCategory,
    deleteCategory,
    loadDataProviderIdentity,
    listEvents,
    listGenericItems,
    listNews,
    listPoi,
    listStationPoiOptions,
    listProjection,
    listSurveys,
    listWasteSyncSnapshot,
    releaseSurveyFreeTextResponse,
    createWastePickupTimes,
    deleteWastePickupTimes,
    updateEvent,
    updateGenericItem,
    updateNews,
    sendNewsPush,
    updatePoi,
    updateSurvey,
    transferContentOwnership,
  };
};

let defaultService: ReturnType<typeof createSvaMainserverService> | null = null;

export const getDefaultService = () => {
  defaultService ??= createSvaMainserverService();
  return defaultService;
};

export const resetSvaMainserverServiceState = (): void => {
  defaultService = null;
};
