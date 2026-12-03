import type { TranslationVariables } from '@sva/core';
import { isWasteReminderTime } from '@sva/waste-management-contracts';
import { IconCalendarPlus, IconDownload, IconFileTypePdf, IconMail } from '@tabler/icons-react';
import { useId } from 'react';

import type { PublicWasteCalendarResponse } from '../lib/public-waste-api.js';
import type { PublicWasteResolvedSelection } from '../lib/public-waste-contract.js';
import {
  createPublicWasteTranslator,
  type PublicWasteTranslationKey,
} from '../lib/public-waste-translations.js';
import { usePublicWasteActionState } from './public-waste-reminder-selection.js';

type ActionPanel = 'calendar' | 'pdf' | 'email';
type Props = Readonly<{
  selection: PublicWasteResolvedSelection;
  selectionSummary: string;
  locationKey: string;
  selectedFractions: readonly string[];
  calendarReminderOptions?: PublicWasteCalendarResponse['calendarReminderOptions'];
  reminderSignup?: PublicWasteCalendarResponse['reminderSignup'];
  pdfYears: readonly number[];
  pdfRunningYear: number | null;
  pdfError: string | null;
  downloadPdf: (year: number) => Promise<void>;
}>;
type State = ReturnType<typeof usePublicWasteActionState>;

const REMINDER_ERROR_ID = 'public-waste-reminder-error';
const triggerId = (panel: ActionPanel): string => `public-waste-action-trigger-${panel}`;
const panelId = (panel: ActionPanel): string => `public-waste-action-panel-${panel}`;
const t = (key: PublicWasteTranslationKey, variables?: TranslationVariables): string =>
  createPublicWasteTranslator(
    typeof document === 'undefined' ? 'de' : document.documentElement.lang || 'de'
  )(key, variables);

const ActionToolbar = ({
  activePanel,
  togglePanel,
  emailAvailable,
}: Pick<State, 'activePanel' | 'togglePanel'> & { emailAvailable: boolean }) => (
  <div className="action-hub-toolbar" role="group" aria-label="Export- und Erinnerungsaktionen">
    {(
      [
        ['calendar', IconCalendarPlus, t('calendarExport.action')],
        ['pdf', IconFileTypePdf, t('pdf.action')],
        ['email', IconMail, t('reminder.action')],
      ] as const
    )
      .filter(([panel]) => panel !== 'email' || emailAvailable)
      .map(([panel, Icon, label]) => (
        <button
          key={panel}
          type="button"
          id={triggerId(panel)}
          aria-controls={panelId(panel)}
          aria-expanded={activePanel === panel}
          className={`action-hub-trigger${activePanel === panel ? ' is-active' : ''}`}
          onClick={() => togglePanel(panel)}
        >
          <Icon size={20} stroke={1.8} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
  </div>
);

const ReminderTimingFields = ({
  items,
  updateTiming,
}: {
  items: State['calendarItems'];
  updateTiming: State['updateCalendarTiming'];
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

const CalendarAction = ({
  selectedFractions,
  state,
}: {
  selectedFractions: readonly string[];
  state: State;
}) => (
  <div className="action-panel-body">
    {state.calendarSelectionComplete ? (
      <>
        <h3 className="section-title">{t('calendarExport.reminders')}</h3>
        <ReminderTimingFields
          items={state.calendarItems}
          updateTiming={state.updateCalendarTiming}
        />
      </>
    ) : (
      <p
        className={
          state.calendarContext.supportedFractions.length > 0
            ? 'action-warning'
            : 'action-panel-copy'
        }
      >
        {t(
          state.calendarContext.supportedFractions.length > 0
            ? 'calendarExport.partialSupport'
            : 'calendarExport.noReminders'
        )}
      </p>
    )}
    <a
      href={selectedFractions.length > 0 ? state.calendarExportUrl : undefined}
      className={
        'action-cta-link calendar-download' +
        (selectedFractions.length === 0 || !state.calendarExportUrl ? ' is-disabled' : '')
      }
      aria-disabled={selectedFractions.length === 0 || !state.calendarExportUrl}
    >
      <IconDownload size={20} stroke={1.8} aria-hidden="true" />
      {t('calendarExport.download')}
    </a>
    {state.calendarSelectionComplete ? (
      <p className="action-panel-copy">{t('calendarExport.hint')}</p>
    ) : null}
  </div>
);

const PdfAction = ({ props }: { props: Props }) => (
  <div className="action-panel-body">
    {props.pdfError ? (
      <p className="action-warning" role="alert">
        {props.pdfError}
      </p>
    ) : null}
    {props.pdfYears.length === 0 ? <p className="action-panel-copy">{t('pdf.noYears')}</p> : null}
    {props.pdfYears.map((year) => (
      <button
        key={year}
        type="button"
        className="action-cta-button"
        disabled={props.pdfRunningYear !== null}
        onClick={() => void props.downloadPdf(year)}
      >
        {t(props.pdfRunningYear === year ? 'pdf.downloadingYear' : 'pdf.downloadYear', { year })}
      </button>
    ))}
  </div>
);

const ReminderFields = ({ props, state }: { props: Props; state: State }) => (
  <>
    <p className="action-panel-copy">{t('reminder.description')}</p>
    <ReminderTimingFields items={state.emailItems} updateTiming={state.updateEmailTiming} />
    <p className="action-panel-copy">{t('reminder.sendTime')}</p>
    <label className="action-field">
      <span>{t('reminder.email')}</span>
      <input
        aria-label={t('reminder.email')}
        aria-describedby={state.error ? REMINDER_ERROR_ID : undefined}
        aria-invalid={state.error ? 'true' : undefined}
        type="email"
        autoComplete="email"
        value={state.email}
        onChange={(event) => state.setEmail(event.target.value)}
      />
    </label>
    <label className="reminder-consent">
      <input
        type="checkbox"
        aria-describedby={state.error ? REMINDER_ERROR_ID : undefined}
        aria-invalid={state.error ? 'true' : undefined}
        checked={state.consentAccepted}
        onChange={(event) => state.setConsentAccepted(event.target.checked)}
      />
      <span>{props.reminderSignup?.consentLabel ?? t('reminder.consentFallback')}</span>
      {props.reminderSignup?.privacyPolicyUrl ? (
        <a href={props.reminderSignup.privacyPolicyUrl} target="_blank" rel="noopener noreferrer">
          {t('reminder.privacy')}
        </a>
      ) : null}
    </label>
  </>
);

const ReminderForm = ({ props, state }: { props: Props; state: State }) => (
  <>
    {state.emailContext.isFullySupported ? (
      <ReminderFields props={props} state={state} />
    ) : (
      <p className="action-warning">{t('reminder.unsupported')}</p>
    )}
    {state.error ? (
      <p id={REMINDER_ERROR_ID} className="action-warning" role="alert">
        {state.error}
      </p>
    ) : null}
    <button
      type="button"
      className="action-cta-button"
      disabled={!state.canSubmit}
      onClick={() => void state.submit()}
    >
      {state.submitting ? t('reminder.submitting') : t('reminder.submit')}
    </button>
  </>
);

const EmailAction = ({ props, state }: { props: Props; state: State }) => (
  <div className="action-panel-body">
    {state.success ? (
      <div className="reminder-feedback reminder-feedback-success" role="status" aria-live="polite">
        <strong>{state.success.headline}</strong>
        <p className="body-copy">{state.success.message}</p>
      </div>
    ) : (
      <ReminderForm props={props} state={state} />
    )}
  </div>
);

const ActiveAction = ({ props, state }: { props: Props; state: State }) => {
  if (state.activePanel === 'calendar') {
    return <CalendarAction selectedFractions={props.selectedFractions} state={state} />;
  }
  if (state.activePanel === 'pdf') return <PdfAction props={props} />;
  return <EmailAction props={props} state={state} />;
};

export function PublicWasteActionHub(props: Props) {
  const state = usePublicWasteActionState(props);
  const emailAvailable = props.reminderSignup?.enabled === true;
  const activePanel = state.activePanel === 'email' && !emailAvailable ? null : state.activePanel;
  const description =
    props.selectedFractions.length === 0
      ? 'Wählen Sie rechts mindestens eine Fraktion aus, um diese Aktion zu nutzen.'
      : `Aktiv ausgewählt: ${props.selectedFractions.length} Fraktion${props.selectedFractions.length === 1 ? '' : 'en'}.`;
  return (
    <section className="action-hub" aria-label="Kalenderaktionen">
      <ActionToolbar
        activePanel={activePanel}
        togglePanel={state.togglePanel}
        emailAvailable={emailAvailable}
      />
      {activePanel ? (
        <div
          id={panelId(activePanel)}
          className="action-panel"
          role="region"
          aria-labelledby={triggerId(activePanel)}
        >
          <p className="action-panel-intro">{description}</p>
          <ActiveAction props={props} state={state} />
        </div>
      ) : null}
    </section>
  );
}
