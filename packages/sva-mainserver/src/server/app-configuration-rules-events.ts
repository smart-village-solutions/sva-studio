import { eventsSuggestionCheck } from '../app-configuration-events.js';
import { appConfigurationRegister as register } from '../app-configuration-register.js';
import { nodeExists } from './app-configuration-json.js';
import type { Effective, ModuleRules, Rule, RuleContext } from './app-configuration-rules-types.js';

const buttonFollowers = [
  'eventsSuggestionTitle',
  'eventsSuggestionUrl',
  'eventsSuggestionFormIntro',
] as const;

/**
 * "Kein Button" removes every button key that is in the file, also one stored as `null` or `""`,
 * so no app version from 3.1.3 on shows a button (decision 4).
 */
const noButton = (effective: Effective, { raw }: RuleContext): Effective => {
  const button = effective.eventsSuggestionButton;
  if (!button || !('remove' in button)) return effective;
  const next = { ...effective };
  for (const field of buttonFollowers)
    if (!next[field] && nodeExists(raw, register[field].path)) next[field] = { remove: true };
  return next;
};

/** HTML stock is overwritten or removed only with `replaceHtml` (decision 5). */
const htmlStock: Rule = (effective, { current }) => {
  const change = effective.eventsSuggestionFormIntro;
  const stored = current.eventsSuggestionFormIntro;
  if (!change || change.replaceHtml || stored?.state !== 'value' || !stored.html) return [];
  return [{ field: 'eventsSuggestionFormIntro', code: 'htmlReplaceRequired' }];
};

const eventListIntroKeys = new Set([
  'introText',
  'buttonType',
  'buttonTitle',
  'url',
  'formIntroText',
]);

export const eventsRules: ModuleRules = {
  // The hint text above the list stays editable; the button keys are locked together.
  lockedTogether: [
    [
      'eventsSuggestionButton',
      'eventsSuggestionTitle',
      'eventsSuggestionUrl',
      'eventsSuggestionFormIntro',
    ],
  ],
  expand: noButton,
  rules: [htmlStock, (effective, { current }) => eventsSuggestionCheck(effective, current)],
  // An eventListIntro left with known keys the app treats as absent shows an empty divider in
  // the app; it is removed. Any other key keeps it (decision 7), and so does a `buttonType` of
  // `""`: it is `unsupported` (decision 10) and stays for the SVS team.
  pruneOnRemove: [
    {
      path: ['sections', 'eventListIntro'],
      isEmptyKey: (key, value) =>
        eventListIntroKeys.has(key) && (value === null || (value === '' && key !== 'buttonType')),
    },
  ],
  derive: {
    eventsHomeSectionHidden: (json) =>
      (json as { sections?: { showEvents?: unknown } } | null)?.sections?.showEvents === false,
  },
};
