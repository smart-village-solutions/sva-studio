import type {
  WasteTourRecord,
  WasteTourDateShiftRecord,
  WasteGlobalDateShiftRecord,
  WasteHolidayRuleRecord,
} from '@sva/waste-management-contracts';
import { writeWasteTourPickupCancellation } from './repositories/tour-pickup-cancellations.js';
import { createWasteMasterDataRepository } from './repositories/master-data.js';
import type { WasteRepository } from './server-loaders.context.js';
import type { WasteLoaderContext } from './server-loaders.context.js';

const createTourDateShiftWriter =
  (context: WasteLoaderContext) =>
  (
    instanceId: string,
    input: Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>,
    mode: 'insert' | 'upsert',
    expectedActualDate?: string
  ): Promise<void> => {
    const operation =
      mode === 'insert' ? 'create_waste_tour_date_shift' : 'save_waste_tour_date_shift';
    if (input.actualDate !== null) {
      return context.withWasteRepository(instanceId, operation, (repository) =>
        mode === 'insert'
          ? repository.insertWasteTourDateShift(input)
          : repository.upsertWasteTourDateShift(input)
      );
    }
    return context.withWasteClient(instanceId, operation, async (client) => {
      await client.query('BEGIN');
      try {
        const repository = createWasteMasterDataRepository(context.createSqlExecutor(client));
        await writeWasteTourPickupCancellation(client, repository, input, mode, expectedActualDate);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    });
  };

export const createEntitiesRules = (context: WasteLoaderContext) => {
  const { createLoader } = context;
  const loadWasteTourById = createLoader('load_waste_tour_by_id', (repository, tourId: string) =>
    repository.getWasteTourById(tourId)
  );
  const saveWasteTour = createLoader(
    'save_waste_tour',
    (repository, input: Omit<WasteTourRecord, 'createdAt' | 'updatedAt'>) =>
      repository.upsertWasteTour(input)
  );
  const deleteWasteTour = createLoader('delete_waste_tour', (repository, tourId: string) =>
    repository.deleteWasteTour(tourId)
  );
  const loadWasteTourDateShiftById = createLoader(
    'load_waste_tour_date_shift_by_id',
    (repository, shiftId: string) => repository.getWasteTourDateShiftById(shiftId)
  );
  const listWasteTourDateShiftsByTourId = createLoader(
    'list_waste_tour_date_shifts_by_tour_id',
    (repository, tourId: string) => repository.listWasteTourDateShiftsByTourId(tourId)
  );
  const deleteWasteTourDateShift = createLoader(
    'delete_waste_tour_date_shift',
    (repository, shiftId: string) => repository.deleteWasteTourDateShift(shiftId)
  );
  const writeTourDateShift = createTourDateShiftWriter(context);
  const saveWasteTourDateShift = (
    instanceId: string,
    input: Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>
  ) => writeTourDateShift(instanceId, input, 'upsert');
  const createWasteTourDateShift = (
    instanceId: string,
    input: Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>,
    expectedActualDate?: string
  ) => writeTourDateShift(instanceId, input, 'insert', expectedActualDate);
  const loadWasteGlobalDateShiftById = createLoader(
    'load_waste_global_date_shift_by_id',
    (repository, shiftId: string) => repository.getWasteGlobalDateShiftById(shiftId)
  );
  const deleteWasteGlobalDateShift = createLoader(
    'delete_waste_global_date_shift',
    (repository, shiftId: string) => repository.deleteWasteGlobalDateShift(shiftId)
  );
  const saveWasteGlobalDateShift = createLoader(
    'save_waste_global_date_shift',
    (repository, input: Omit<WasteGlobalDateShiftRecord, 'createdAt' | 'updatedAt'>) =>
      repository.upsertWasteGlobalDateShift(input)
  );
  const saveWasteHolidayRule = createLoader(
    'save_waste_holiday_rule',
    (repository, input: Omit<WasteHolidayRuleRecord, 'createdAt' | 'updatedAt'>) =>
      repository.upsertWasteHolidayRule(input)
  );
  const deleteWasteHolidayRule = createLoader(
    'delete_waste_holiday_rule',
    (repository, ruleId: string) => repository.deleteWasteHolidayRule(ruleId)
  );
  const saveWastePdfStaticSettings = createLoader(
    'save_waste_pdf_static_settings',
    (repository, input: Parameters<WasteRepository['upsertWastePdfStaticSettings']>[0]) =>
      repository.upsertWastePdfStaticSettings(input)
  );

  return {
    loadWasteTourById,
    saveWasteTour,
    deleteWasteTour,
    loadWasteTourDateShiftById,
    listWasteTourDateShiftsByTourId,
    deleteWasteTourDateShift,
    saveWasteTourDateShift,
    createWasteTourDateShift,
    loadWasteGlobalDateShiftById,
    deleteWasteGlobalDateShift,
    saveWasteGlobalDateShift,
    saveWasteHolidayRule,
    deleteWasteHolidayRule,
    saveWastePdfStaticSettings,
  };
};
