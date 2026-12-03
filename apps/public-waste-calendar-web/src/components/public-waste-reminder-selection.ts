import React from 'react';
import {
  isWasteReminderTime,
  wasteManagementMasterDataContract,
  type WasteReminderTiming,
} from '@sva/waste-management-contracts';
import { PublicWasteApiOriginContext } from '../lib/public-waste-api-context.js';

import {
  buildPublicWasteIcalUrl,
  requestPublicWasteReminderSignup,
  type PublicWasteCalendarResponse,
} from '../lib/public-waste-api.js';
import type {
  PublicWasteReminderFractionOption,
  PublicWasteReminderSelectionItem,
  PublicWasteResolvedSelection,
} from '../lib/public-waste-contract.js';
import {
  createPublicWasteTranslator,
  type PublicWasteTranslationKey,
} from '../lib/public-waste-translations.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const reminderText = (key: PublicWasteTranslationKey): string =>
  createPublicWasteTranslator(
    typeof document === 'undefined' ? 'de' : document.documentElement.lang || 'de'
  )(key);

const resolveReminderContext = (
  activeFractionIds: readonly string[],
  reminderFractions: readonly PublicWasteReminderFractionOption[]
) => {
  const reminderFractionMap = new Map(reminderFractions.map((fraction) => [fraction.id, fraction]));
  const supportedFractions = activeFractionIds
    .map((fractionId) => reminderFractionMap.get(fractionId))
    .filter((fraction): fraction is PublicWasteReminderFractionOption => fraction !== undefined);
  return {
    supportedFractions,
    isFullySupported:
      activeFractionIds.length > 0 &&
      supportedFractions.length === activeFractionIds.length &&
      supportedFractions.length > 0,
  };
};

type ActionStateInput = Readonly<{
  selection: PublicWasteResolvedSelection;
  selectionSummary: string;
  locationKey: string;
  selectedFractions: readonly string[];
  calendarReminderOptions?: PublicWasteCalendarResponse['calendarReminderOptions'];
  reminderSignup?: PublicWasteCalendarResponse['reminderSignup'];
}>;

const EMPTY_REMINDER_FRACTIONS: readonly PublicWasteReminderFractionOption[] = [];

const useReminderFeedback = (locationKey: string, fractionKey: string) => {
  const [activePanel, setActivePanel] = React.useState<'calendar' | 'pdf' | 'email' | null>(null);
  const [email, setEmail] = React.useState('');
  const [consentAccepted, setConsentAccepted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<null | { headline: string; message: string }>(null);
  const previousFractionKey = React.useRef(fractionKey);

  React.useEffect(() => {
    setActivePanel(null);
    setError(null);
    setSuccess(null);
    setConsentAccepted(false);
    setEmail('');
  }, [locationKey]);
  React.useEffect(() => {
    if (previousFractionKey.current === fractionKey) return;
    previousFractionKey.current = fractionKey;
    setError(null);
    setSuccess(null);
  }, [fractionKey]);

  const togglePanel = (panel: 'calendar' | 'pdf' | 'email') => {
    setActivePanel((current) => (current === panel ? null : panel));
    setError(null);
  };
  return {
    activePanel,
    consentAccepted,
    email,
    error,
    setConsentAccepted,
    setEmail,
    setError,
    setSuccess,
    success,
    togglePanel,
  };
};

const useReminderSubmission = (
  input: ActionStateInput,
  emailItems: readonly PublicWasteReminderSelectionItem[],
  emailSelectionComplete: boolean,
  feedback: ReturnType<typeof useReminderFeedback>
) => {
  const apiOrigin = React.useContext(PublicWasteApiOriginContext);
  const [submitting, setSubmitting] = React.useState(false);
  const submit = async () => {
    if (!input.reminderSignup?.enabled) {
      feedback.setError(reminderText('reminder.unavailable'));
      return;
    }
    if (
      !emailSelectionComplete ||
      !feedback.consentAccepted ||
      !EMAIL_PATTERN.test(feedback.email.trim())
    ) {
      feedback.setError(reminderText('reminder.invalidInput'));
      return;
    }
    setSubmitting(true);
    feedback.setError(null);
    try {
      const response = await requestPublicWasteReminderSignup(
        {
          selection: input.selection,
          email: feedback.email.trim(),
          items: emailItems.map(({ fractionId, slotId, timing }) => ({
            fractionId,
            slotId,
            timing,
          })),
          consentAccepted: true,
        },
        apiOrigin
      );
      feedback.setSuccess({ headline: response.headline, message: response.message });
    } catch (requestError) {
      feedback.setError(
        requestError instanceof Error
          ? requestError.message
          : reminderText('reminder.requestFailed')
      );
    } finally {
      setSubmitting(false);
    }
  };
  return { submit, submitting };
};

const useReminderSettings = (
  context: ReturnType<typeof resolveReminderContext>,
  locationKey: string
) => {
  const [overrides, setOverrides] = React.useState<{
    locationKey: string;
    byFraction: ReadonlyMap<string, WasteReminderTiming>;
  }>();
  const items = context.supportedFractions.flatMap((fraction) => {
    const slot = fraction.slots[0];
    if (!slot) return [];

    const maxLeadDays = Math.min(
      slot.maxLeadDays,
      wasteManagementMasterDataContract.fractionReminderLeadDayMax
    );
    const override =
      overrides?.locationKey === locationKey ? overrides.byFraction.get(fraction.id) : undefined;
    return [
      {
        fractionId: fraction.id,
        slotId: slot.id,
        label: fraction.label,
        maxLeadDays,
        timing: {
          leadDays: Math.min(override?.leadDays ?? slot.defaultLeadDays, maxLeadDays),
          time: override?.time ?? '09:00',
        },
      },
    ];
  });
  const updateTiming = (fractionId: string, timing: WasteReminderTiming) => {
    setOverrides((current) => {
      const byFraction = new Map(
        current?.locationKey === locationKey ? current.byFraction : undefined
      );
      byFraction.set(fractionId, timing);
      return { locationKey, byFraction };
    });
  };
  return {
    items,
    updateTiming,
    complete: context.isFullySupported && items.length === context.supportedFractions.length,
    valid: items.every(({ timing }) => isWasteReminderTime(timing.time)),
  };
};

export const usePublicWasteActionState = (input: ActionStateInput) => {
  const apiOrigin = React.useContext(PublicWasteApiOriginContext);
  const feedback = useReminderFeedback(input.locationKey, input.selectedFractions.join('|'));
  const emailContext = React.useMemo(
    () =>
      resolveReminderContext(
        input.selectedFractions,
        input.reminderSignup?.fractions ?? EMPTY_REMINDER_FRACTIONS
      ),
    [input.reminderSignup?.fractions, input.selectedFractions]
  );
  const calendarContext = React.useMemo(
    () =>
      resolveReminderContext(
        input.selectedFractions,
        input.calendarReminderOptions?.fractions ?? EMPTY_REMINDER_FRACTIONS
      ),
    [input.calendarReminderOptions?.fractions, input.selectedFractions]
  );
  const email = useReminderSettings(emailContext, input.locationKey);
  const calendar = useReminderSettings(calendarContext, input.locationKey);
  const emailSelectionComplete = email.complete && email.valid;
  const submission = useReminderSubmission(input, email.items, emailSelectionComplete, feedback);

  return {
    activePanel: feedback.activePanel,
    calendarContext,
    calendarExportUrl:
      !calendar.complete || calendar.valid
        ? buildPublicWasteIcalUrl(
            {
              selection: input.selection,
              calendarName: input.selectionSummary,
              fractionIds: input.selectedFractions,
              reminderItems: calendar.complete ? calendar.items : [],
            },
            apiOrigin
          )
        : undefined,
    calendarItems: calendar.items,
    calendarSelectionComplete: calendar.complete,
    updateCalendarTiming: calendar.updateTiming,
    emailItems: email.items,
    updateEmailTiming: email.updateTiming,
    canSubmit:
      emailSelectionComplete &&
      feedback.consentAccepted &&
      EMAIL_PATTERN.test(feedback.email.trim()) &&
      !submission.submitting,
    consentAccepted: feedback.consentAccepted,
    email: feedback.email,
    emailContext,
    error: feedback.error,
    setConsentAccepted: feedback.setConsentAccepted,
    setEmail: feedback.setEmail,
    submit: submission.submit,
    submitting: submission.submitting,
    success: feedback.success,
    togglePanel: feedback.togglePanel,
  };
};
