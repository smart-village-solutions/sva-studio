/** Guest metadata, content and feedback editor projections. */
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Input, StudioField, StudioSection } from '@sva/studio-ui-react';
import { useEffect, useRef, useState } from 'react';
import {
  SsfV2Field as Field,
  SsfLanguageVersionSelect,
  updateSsfV2Field,
} from './admin.content-v2-field-control.js';
import { FeedbackFields } from './admin.content-v2-fields.js';
import { AddLanguage, LanguageToggle } from './admin.content-v2-guest-membership.js';
import { GuestContentPreview } from './admin.content-v2-guest-preview.js';
import { StaffFields } from './admin.content-v2-staff-fields.js';
import type {
  SsfGuestLanguage as Language,
  SsfRuntimeEditorProps as Props,
} from './admin.content-v2-runtime-fields.js';
type GuestEntryProps = { props: Props; language: Language; index: number };
const GuestIconFields = ({ props, language, index }: GuestEntryProps) => {
  const pt = usePluginTranslation('ssf');
  return (
    <>
      <StudioField id={`ssf-v2-guest-${index}-icon-url`} label={pt('v2.iconUrl')}>
        <Input
          id={`ssf-v2-guest-${index}-icon-url`}
          type="url"
          disabled={props.disabled}
          value={language.icon?.url ?? ''}
          onChange={(event) => {
            const url = event.currentTarget.value;
            props.onChange(
              updateSsfV2Field(
                props.value,
                ['guestLanguages', index, 'icon'],
                url === '' ? null : { url, alternativeText: language.icon?.alternativeText ?? '' }
              )
            );
          }}
        />
      </StudioField>
      {language.icon ? (
        <Field
          {...props}
          path={['guestLanguages', index, 'icon', 'alternativeText']}
          labelKey="v2.alternativeText"
        />
      ) : null}
      {props.inherited ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-2">
          <span>
            {pt(
              JSON.stringify(language.icon ?? null) ===
                JSON.stringify(
                  props.inherited.guestLanguages.find((entry) => entry.locale === language.locale)
                    ?.icon ?? null
                )
                ? 'v2.inherited'
                : 'v2.overridden'
            )}
          </span>
          <Button
            type="button"
            variant="tertiary"
            disabled={props.disabled}
            onClick={() =>
              props.onChange(
                updateSsfV2Field(
                  props.value,
                  ['guestLanguages', index, 'icon'],
                  props.inherited?.guestLanguages.find((entry) => entry.locale === language.locale)
                    ?.icon
                ),
                ['guestLanguages', index, 'icon']
              )
            }
          >
            {pt('fields.inherit')}
          </Button>
        </div>
      ) : null}
    </>
  );
};

const LanguageTab = ({
  props,
  language,
  index,
}: {
  props: Props;
  language: Language;
  index: number;
}) => {
  const pt = usePluginTranslation('ssf');
  return (
    <div
      className={
        props.part === 'metadata' && props.inherited ? 'grid gap-5 sm:grid-cols-2' : 'space-y-5'
      }
    >
      {props.part === 'metadata' && !props.inherited && props.value.guestLanguages.length > 1 ? (
        <Button
          type="button"
          variant="secondary"
          disabled={props.disabled || !props.supportedLanguages}
          onClick={() =>
            props.onChange({
              ...props.value,
              guestLanguages: props.value.guestLanguages.filter(
                (entry) => entry.locale !== language.locale
              ),
            })
          }
        >
          {pt('v2.removeLanguage')}
        </Button>
      ) : null}
      {props.part === 'metadata' ? (
        <>
          <Field
            {...props}
            path={['guestLanguages', index, 'nativeName']}
            labelKey="v2.nativeName"
          />
          <Field {...props} path={['guestLanguages', index, 'staffName']} labelKey="v2.staffName" />
          <GuestIconFields props={props} language={language} index={index} />
          {!props.inherited &&
          props.existingGuestLocales &&
          !props.existingGuestLocales.includes(language.locale) ? (
            <StudioSection title={pt('administration.newLanguageContent')}>
              <p>{pt('administration.newLanguageContentHint')}</p>
              <Field
                {...props}
                path={['guestLanguages', index, 'guest', 'explanationHtml']}
                labelKey="v2.guestExplanation"
                kind="html"
              />
              <FeedbackFields {...props} path={['guestLanguages', index, 'feedback']} />
            </StudioSection>
          ) : null}
        </>
      ) : null}
      {props.part === 'texts' ? (
        <Field
          {...props}
          path={['guestLanguages', index, 'guest', 'explanationHtml']}
          labelKey="v2.guestExplanation"
          kind="html"
        />
      ) : null}
      {props.part === 'feedback' ? (
        <FeedbackFields {...props} path={['guestLanguages', index, 'feedback']} />
      ) : null}
    </div>
  );
};

export const GuestLanguages = (props: Props) => {
  const pt = usePluginTranslation('ssf');
  const hiddenLanguages = useRef(new Map<string, Language>());
  const [selected, setSelected] = useState(
    props.initialGuestLocale ?? props.value.guestLanguages[0]?.locale ?? ''
  );
  const tenantOffer = props.part === 'metadata' ? props.inherited?.guestLanguages : undefined;
  const choices = props.value.guestLanguages;
  const [previewLocale, setPreviewLocale] = useState<string>();
  const lastErrors = useRef(props.errors);
  const active = choices.some((entry) => entry.locale === selected)
    ? selected
    : (choices[0]?.locale ?? '');
  const index = props.value.guestLanguages.findIndex((entry) => entry.locale === active);
  useEffect(() => {
    // A validation round may reveal a language once; later edits respect manual selection.
    if (lastErrors.current === props.errors) return;
    lastErrors.current = props.errors;
    const path = Object.keys(props.errors ?? {}).find((key) => key.startsWith('guestLanguages.'));
    const language = path ? props.value.guestLanguages[Number(path.split('.')[1])] : undefined;
    if (language) {
      setSelected(language.locale);
      setPreviewLocale(undefined);
    }
  }, [props.errors, props.value.guestLanguages]);
  const selector = (
    <SsfLanguageVersionSelect
      entries={choices.map((entry) => ({
        id: entry.locale,
        locale: entry.locale,
        name: entry.nativeName,
      }))}
      selected={active}
      onSelect={(locale) => {
        setSelected(locale);
        setPreviewLocale(undefined);
      }}
      catalog={props.supportedLanguages}
    />
  );
  const selectedLanguage = props.value.guestLanguages[index];
  const details = selectedLanguage && (
    <LanguageTab key={active} props={props} language={selectedLanguage} index={index} />
  );
  if (tenantOffer) {
    const preview = previewLocale ?? active;
    const offered = choices.find((entry) => entry.locale === preview);
    const language = offered ?? tenantOffer.find((entry) => entry.locale === preview);
    return (
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-5 rounded-lg border border-border-subtle bg-card p-4 sm:p-6">
          <StaffFields {...props} part="metadata" />
          <StudioSection title={pt('v2.guestLanguages')}>
            {tenantOffer.map((language) => (
              <div
                key={language.locale}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <LanguageToggle
                  props={props}
                  language={language}
                  hiddenLanguages={hiddenLanguages}
                  onToggle={(enabled) => {
                    setPreviewLocale(language.locale);
                    if (enabled) setSelected(language.locale);
                  }}
                />
                {!choices.some((entry) => entry.locale === language.locale) && (
                  <Button
                    type="button"
                    variant="tertiary"
                    aria-label={`${pt('administration.viewTemplate')} · ${language.nativeName}`}
                    onClick={() => setPreviewLocale(language.locale)}
                  >
                    {pt('administration.viewTemplate')}
                  </Button>
                )}
              </div>
            ))}
          </StudioSection>
        </div>
        {language && (
          <GuestContentPreview
            language={language}
            active={!!offered}
            canFollowLinks={props.canFollowLinks === true}
          />
        )}
        {details && (
          <StudioSection
            className="rounded-lg border border-border-subtle bg-card p-4 sm:p-6 lg:col-span-2"
            title={`${pt('administration.languageDetails')} · ${selectedLanguage.staffName || active} (${active})`}
          >
            {selector}
            {details}
          </StudioSection>
        )}
      </div>
    );
  }
  return (
    <StudioSection title={pt('v2.guestLanguages')}>
      {props.part === 'metadata' ? <AddLanguage {...props} onAdded={setSelected} /> : null}
      {details && (
        <>
          {selector}
          {details}
        </>
      )}
    </StudioSection>
  );
};
