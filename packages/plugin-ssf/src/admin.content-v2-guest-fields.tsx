/** Guest metadata, content and feedback editor projections. */
import { usePluginTranslation } from '@sva/plugin-sdk';
import { conversationEndTextFields } from './content-v2-contracts.js';
import { Button, Input, StudioField, StudioSection } from '@sva/studio-ui-react';
import { useRef } from 'react';
import {
  SsfV2Field as Field,
  SsfLanguageVersionSelect,
  updateSsfV2Field,
} from './admin.content-v2-field-control.js';
import { FeedbackFields } from './admin.content-v2-fields.js';
import {
  AddLanguage,
  LanguageToggle,
  useGuestLanguageSelection,
} from './admin.content-v2-guest-membership.js';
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
          hint="languageIcon"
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

const LanguageTab = ({ props, language, index }: GuestEntryProps) => {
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
            hint="nativeName"
          />
          <Field
            {...props}
            path={['guestLanguages', index, 'staffName']}
            labelKey="v2.staffName"
            hint="staffName"
          />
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
                hint="guestExplanation"
                kind="html"
              />
              <FeedbackFields {...props} path={['guestLanguages', index, 'feedback']} />
            </StudioSection>
          ) : null}
        </>
      ) : null}
      {props.part === 'texts' ? (
        <>
          <Field
            {...props}
            path={['guestLanguages', index, 'guest', 'explanationHtml']}
            labelKey="v2.guestExplanation"
            hint="guestExplanation"
            kind="html"
          />
          <fieldset className="min-w-0 space-y-4">
            <legend className="font-semibold">{pt('v2.conversationEnd')}</legend>
            {conversationEndTextFields.map((key) => (
              <Field
                key={key}
                {...props}
                path={['guestLanguages', index, 'guest', key]}
                labelKey={`v2.${key}`}
                kind="textarea"
              />
            ))}
          </fieldset>
        </>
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
  const { active, selectedLanguage, index, select, setSelected, previewLocale, setPreviewLocale } =
    useGuestLanguageSelection(props);
  const tenantOffer = props.part === 'metadata' ? props.inherited?.guestLanguages : undefined;
  const choices = props.value.guestLanguages;
  const selector = (
    <SsfLanguageVersionSelect
      entries={choices.map((entry) => ({
        id: entry.locale,
        locale: entry.locale,
        name: entry.nativeName,
      }))}
      selected={active}
      onSelect={select}
      catalog={props.supportedLanguages}
    />
  );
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
          <StudioSection
            title={pt('v2.guestLanguages')}
            description={pt('fieldHelp.hints.guestOffer')}
          >
            {tenantOffer.map((language) => (
              <LanguageToggle
                key={language.locale}
                props={props}
                language={language}
                hiddenLanguages={hiddenLanguages}
                onPreview={() => setPreviewLocale(language.locale)}
                onToggle={(enabled) => {
                  setPreviewLocale(language.locale);
                  if (enabled) setSelected(language.locale);
                }}
              />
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
