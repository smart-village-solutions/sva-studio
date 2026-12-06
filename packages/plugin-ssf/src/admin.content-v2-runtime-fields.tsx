/** Compose page-owned runtime field groups without owning persistence. */
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from '@sva/studio-ui-react';
import { useEffect, useRef, useState } from 'react';
import type { SsfV2EditorProps } from './admin.content-v2-field-control.js';
import { BrandingFields, FeedbackFields } from './admin.content-v2-fields.js';
import { GuestLanguages } from './admin.content-v2-guest-fields.js';
import { SsfLegalTextsEditor } from './admin.content-v2-legal-fields.js';
import { RecordingFields } from './admin.content-v2-recording-fields.js';
import { StaffFields } from './admin.content-v2-staff-fields.js';
import type { SsfSupportedLanguagesCatalog } from './content-v2-admin-contracts.js';
import type { SsfRuntimeContentV2Fields } from './content-v2-contracts.js';
export type SsfRuntimeEditorProps = SsfV2EditorProps<SsfRuntimeContentV2Fields> &
  Readonly<{
    supportedLanguages: SsfSupportedLanguagesCatalog | null;
    existingGuestLocales?: readonly string[];
    canFollowLinks?: boolean;
    initialGuestLocale?: string;
    recordingAccess?: { keys: boolean; transfer: boolean };
    savedTenantRetention?: number | null;
    part?: 'all' | 'metadata' | 'texts' | 'feedback';
  }>;
export type SsfGuestLanguage = SsfRuntimeContentV2Fields['guestLanguages'][number];
type Props = SsfRuntimeEditorProps;
type RuntimePage =
  | 'appearance'
  | 'languages'
  | 'recordings'
  | 'feedback'
  | 'default-configuration'
  | 'default-content';
type PageProps = Props & { page: RuntimePage };
const pageGroups = {
  appearance: ['appearance', 'staff', 'guests'],
  recordings: ['settings', 'retention', 'wording'],
  feedback: ['staff', 'guests'],
  'default-configuration': ['languages', 'settings', 'retention'],
  'default-content': ['appearance', 'staff', 'guests', 'wording', 'feedback'],
  languages: ['languages'],
} as const;
const errorGroup = (path: string, groups: readonly string[], page: RuntimePage): string => {
  if (path.startsWith('branding')) return 'appearance';
  if (path.startsWith('legalTexts') || path.startsWith('recording.texts')) return 'wording';
  if (
    ['recording.retention', 'recording.audit', 'recording.timestamp'].some((prefix) =>
      path.startsWith(prefix)
    )
  )
    return 'retention';
  if (path.startsWith('recording')) return 'settings';
  if (path.includes('feedback') && groups.includes('feedback')) return 'feedback';
  if (path.startsWith('guestLanguages'))
    return groups.includes('languages') ? 'languages' : 'guests';
  return page === 'languages' || page === 'default-configuration' ? 'languages' : 'staff';
};
function RecordingTextSections(props: Props) {
  const pt = usePluginTranslation('ssf');
  const prompts = useRef<HTMLDivElement>(null);
  const releases = useRef<HTMLDivElement>(null);
  const goTo = (section: HTMLDivElement | null) => {
    section?.focus({ preventScroll: true });
    section?.scrollIntoView?.({ block: 'start' });
  };
  return (
    <>
      <nav aria-label={pt('administration.sections.wording')} className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          className="max-w-full whitespace-normal"
          onClick={() => goTo(prompts.current)}
        >
          {pt('v2.recording.toPrompts')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="max-w-full whitespace-normal"
          onClick={() => goTo(releases.current)}
        >
          {pt('v2.legalTexts.toReleases')}
        </Button>
      </nav>
      <div
        role="region"
        aria-label={pt('administration.recordingWording')}
        tabIndex={-1}
        ref={prompts}
        className="scroll-mt-24 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
      >
        <RecordingFields {...props} section="wording" />
      </div>
      <div
        role="region"
        aria-label={pt('v2.legalTexts.title')}
        tabIndex={-1}
        ref={releases}
        className="scroll-mt-24 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
      >
        <SsfLegalTextsEditor {...props} />
      </div>
    </>
  );
}
const RuntimeGroup = ({ group, ...props }: PageProps & { group: string }) => {
  switch (group) {
    case 'appearance':
      return <BrandingFields {...props} scope="runtime" />;
    case 'languages':
      if (props.page === 'languages') return <GuestLanguages {...props} part="metadata" />;
      return (
        <>
          <StaffFields {...props} part="metadata" />
          <GuestLanguages {...props} part="metadata" />
        </>
      );
    case 'staff':
      return props.page === 'feedback' ? (
        <FeedbackFields {...props} path={['staff', 'feedback']} />
      ) : (
        <StaffFields {...props} part="texts" />
      );
    case 'guests':
      return <GuestLanguages {...props} part={props.page === 'feedback' ? 'feedback' : 'texts'} />;
    case 'settings':
      return <RecordingFields {...props} section="settings" />;
    case 'retention':
      return <RecordingFields {...props} section="retention" />;
    case 'wording':
      return <RecordingTextSections {...props} />;
    case 'feedback':
      return (
        <>
          <FeedbackFields {...props} path={['staff', 'feedback']} />
          <GuestLanguages {...props} part="feedback" />
        </>
      );
    default:
      return null;
  }
};
export const SsfRuntimeV2Editor = (props: PageProps) => {
  const pt = usePluginTranslation('ssf');
  const groups: readonly string[] = pageGroups[props.page];
  const firstGroup = pageGroups[props.page][0];
  const [initialGuestLocale] = useState(() => {
    if ((props.page !== 'feedback' && props.page !== 'appearance') || typeof window === 'undefined')
      return undefined;
    const locale = new URLSearchParams(window.location.hash.slice(1)).get('guest');
    return props.value.guestLanguages.find((entry) => entry.locale === locale)?.locale;
  });
  const [selected, setSelected] = useState<string>(initialGuestLocale ? 'guests' : firstGroup);
  useEffect(() => {
    const path = Object.keys(props.errors ?? {})[0];
    if (!path) return;
    const group = errorGroup(path, groups, props.page);
    if (groups.includes(group)) setSelected(group);
  }, [props.errors, props.page]);
  return (
    <div className="space-y-5">
      {!props.supportedLanguages ? (
        <p role="status">{pt('v2.languageCatalogUnavailable')}</p>
      ) : null}
      {groups.length === 1 ? (
        <RuntimeGroup {...props} group={firstGroup} />
      ) : (
        <Tabs value={selected} onValueChange={setSelected}>
          <TabsList
            className="flex max-w-full flex-wrap justify-start"
            aria-label={pt(`administration.pages.${props.page}`)}
          >
            {groups.map((group) => (
              <TabsTrigger key={group} value={group}>
                {pt(`administration.sections.${group}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          {groups.map((group) => (
            <TabsContent
              key={group}
              value={group}
              forceMount
              hidden={selected !== group}
              className={
                props.page === 'appearance' || props.page === 'feedback'
                  ? 'rounded-lg border border-border-subtle bg-card p-4 sm:p-6'
                  : 'space-y-5'
              }
            >
              <RuntimeGroup {...props} group={group} initialGuestLocale={initialGuestLocale} />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
};
