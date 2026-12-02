import { describe, expect, it, vi } from 'vitest';
import type { WasteTourDateShiftRecord, WasteTourRecord } from '@sva/waste-management-contracts';
import type { QueryClient } from './address-mutation-shared.js';
import { createWasteMasterDataRepository } from './master-data.js';
import { writeWasteTourPickupCancellation } from './tour-pickup-cancellations.js';

const originalDate = '2026-06-18';
const movedDate = '2031-06-19';
const timestamps = { createdAt: '', updatedAt: '' };
const cancellation = {
  id: 'cancellation-1',
  tourId: 'tour-1',
  originalDate,
  actualDate: null,
  hasYear: true,
};
const tour: WasteTourRecord = {
  id: cancellation.tourId,
  name: 'Paper tour',
  firstDate: originalDate,
  endDate: originalDate,
  recurrence: 'weekly',
  wasteFractionIds: ['paper'],
  status: 'published',
  ...timestamps,
};
const otherTour: WasteTourRecord = {
  ...tour,
  id: 'tour-2',
  name: 'Glass tour',
  firstDate: movedDate,
  endDate: movedDate,
  wasteFractionIds: ['glass'],
};

const setupCancellation = (shifts: readonly WasteTourDateShiftRecord[] = []) => {
  const query = vi.fn<QueryClient['query']>().mockResolvedValue({ rows: [], rowCount: 0 });
  const repository = {
    ...createWasteMasterDataRepository({ execute: vi.fn() }),
    listWasteTours: vi.fn().mockResolvedValue([tour, otherTour]),
    listWasteLocationTourLinks: vi.fn().mockResolvedValue(
      [tour, otherTour].map(({ id }) => ({
        id: 'link-' + id,
        tourId: id,
        locationId: 'location-1',
        ...timestamps,
      }))
    ),
    listWasteLocationTourPickupDates: vi.fn().mockResolvedValue([]),
    listWasteTourAssignments: vi.fn().mockResolvedValue([]),
    listWasteTourDateShifts: vi.fn().mockResolvedValue(shifts),
    listWasteGlobalDateShifts: vi
      .fn()
      .mockResolvedValue([
        {
          id: 'shift-1',
          originalDate,
          actualDate: movedDate,
          hasYear: true,
          tourIds: [tour.id],
          ...timestamps,
        },
      ]),
    listWasteHolidayRules: vi.fn().mockResolvedValue([]),
    listWasteCollectionLocations: vi
      .fn()
      .mockResolvedValue([{ id: 'location-1', cityId: 'city-1', active: true, ...timestamps }]),
    insertWasteTourDateShift: vi.fn().mockResolvedValue(undefined),
    upsertWasteTourDateShift: vi.fn().mockResolvedValue(undefined),
  };
  return { client: { query }, query, repository };
};

describe('waste tour pickup cancellation', () => {
  it('cancels the affected reminder and replans a grouped reminder with a retained pickup', async () => {
    const { client, query, repository } = setupCancellation();
    const candidate = {
      region_id: null,
      city_id: 'city-1',
      street_id: 'all',
      house_number_id: null,
    };
    const paperKey = `reminder:subscription:paper:slot:${movedDate}`;
    const glassKey = `reminder:subscription:glass:slot:${movedDate}`;
    query.mockImplementation(async (sql) => {
      if (sql.includes('FOR UPDATE OF o')) {
        return {
          rows: [
            { ...candidate, id: 'paper-reminder', member_keys: [paperKey] },
            { ...candidate, id: 'grouped-reminder', member_keys: [paperKey, glassKey] },
            { ...candidate, id: 'glass-reminder', member_keys: [glassKey] },
          ],
          rowCount: 3,
        };
      }
      return { rows: [], rowCount: 0 };
    });

    await writeWasteTourPickupCancellation(client, repository, cancellation, 'insert');

    expect(query).toHaveBeenCalledWith(expect.stringContaining('FOR UPDATE OF o'), [
      [movedDate],
      ['paper'],
      expect.any(String),
    ]);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE waste_email_reminder_outbox'),
      [
        ['paper-reminder'],
        ['grouped-reminder'],
        'reminder_replan_required',
        'mail_transport_not_available',
      ]
    );
    expect(repository.insertWasteTourDateShift).toHaveBeenCalledExactlyOnceWith(cancellation);
  });

  it('rejects stale dates and invalid origins before persisting a cancellation', async () => {
    const { client, query, repository } = setupCancellation();

    await expect(
      writeWasteTourPickupCancellation(client, repository, cancellation, 'insert', originalDate)
    ).rejects.toMatchObject({ reasonCode: 'tour_pickup_stale' });
    await expect(
      writeWasteTourPickupCancellation(
        client,
        repository,
        { ...cancellation, originalDate: '2026-06-19' },
        'insert'
      )
    ).rejects.toMatchObject({ reasonCode: 'tour_pickup_invalid_origin' });
    expect(query.mock.calls.every(([sql]) => !sql.includes('waste_email_reminder_outbox'))).toBe(
      true
    );
    expect(repository.insertWasteTourDateShift).not.toHaveBeenCalled();
  });

  it('updates existing cancellation metadata without reconciling reminders again', async () => {
    const { client, query, repository } = setupCancellation([{ ...cancellation, ...timestamps }]);
    const changed = { ...cancellation, description: 'Updated notice' };

    await writeWasteTourPickupCancellation(client, repository, changed, 'upsert');

    expect(query.mock.calls.every(([sql]) => !sql.includes('waste_email_reminder_outbox'))).toBe(
      true
    );
    expect(repository.upsertWasteTourDateShift).toHaveBeenCalledExactlyOnceWith(changed);
  });
});
