import { isWasteReminderTime } from '@sva/waste-management-contracts';
import { useId } from 'react';

import type { createPublicWasteTranslator } from '../lib/public-waste-translations.js';
import type { usePublicWasteActionState } from './public-waste-reminder-selection.js';

type State = ReturnType<typeof usePublicWasteActionState>;

export const ReminderTimingFields = ({
  items,
  updateTiming,
  t,
}: {
  items: State['calendarItems'];
  updateTiming: State['updateCalendarTiming'];
  t: ReturnType<typeof createPublicWasteTranslator>;
}) => {
  const fieldId = useId();
  return (
    <>
      {items.map(({ fractionId, label, maxLeadDays, timing }) => {
        const invalidTime = !isWasteReminderTime(timing.time);
        const errorId = fieldId + '-' + fractionId;
        return (
          <fieldset className="calendar-reminder-fraction" key={fractionId}>
            <legend>{label}</legend>
            <div className="calendar-reminder-fields">
              <label className="action-field">
                <span>{t('calendarExport.leadDays')}</span>
                <select
                  value={timing.leadDays}
                  onChange={(event) =>
                    updateTiming(fractionId, { ...timing, leadDays: Number(event.target.value) })
                  }
                >
                  <option value={0}>{t('calendarExport.collectionDay')}</option>
                  <option value={1}>{t('calendarExport.oneDayBefore')}</option>
                  {Array.from({ length: maxLeadDays - 1 }, (_, index) => {
                    const days = index + 2;
                    return (
                      <option key={days} value={days}>
                        {t('calendarExport.daysBefore', { days })}
                      </option>
                    );
                  })}
                </select>
              </label>
              <label className="action-field">
                <span>{t('calendarExport.time')}</span>
                <input
                  type="time"
                  required
                  value={timing.time}
                  aria-invalid={invalidTime || undefined}
                  aria-describedby={invalidTime ? errorId : undefined}
                  onChange={(event) =>
                    updateTiming(fractionId, { ...timing, time: event.target.value })
                  }
                />
              </label>
            </div>
            {invalidTime ? (
              <p id={errorId} role="alert" className="action-warning">
                {t('calendarExport.invalidTime')}
              </p>
            ) : null}
          </fieldset>
        );
      })}
    </>
  );
};
