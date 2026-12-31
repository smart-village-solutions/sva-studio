import React from 'react';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  ContentMediaPickerOverlay,
  StudioDetailTabs,
  useContentMediaPicker,
} from '@sva/studio-ui-react';
import {
  appConfigurationRegister,
  minAppVersionEffect,
} from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationDocument } from '@sva/sva-mainserver';
import { VariantDifference, text } from './-module-page';
import { fieldEditable } from './-module-fields';
import { ModuleFormFrame, tabState, type ModuleDocument } from './-module-form';
import { useMediaPermissionActions } from './-module-image';
import { moduleFieldEffect, type ModuleFormProps } from './-module-page-shell';
import { usePageSave, type PagePart } from './-page-save';
import { useFollowerDocument, type Follower } from './-follower-document';
import {
  conflictRows,
  fieldLabel,
  generalDisplay,
  pageErrors,
  settingsModule,
  type SettingsDraft,
  type SettingsField,
  type Tab,
} from './-general-draft';
import { introModule, type IntroDraft } from './-general-intro-draft';
import { GeneralLocationTab } from './-general-location-tab';
import { GeneralIntroTab } from './-general-intro-tab';

/** Fields and error keys of the tab „Standort“; a coordinate error has its own key. */
const locationKeys = [
  'locationService',
  'alternativeLocation',
  'locationDefaultPosition',
  'locationDefaultPosition.lat',
  'locationDefaultPosition.lng',
];

/**
 * Form of the page „Allgemein“: tabs „Standort“ and „Intro“ over `globalSettings` and
 * `appIntroSlides`, one save for both (decision 8; contract, decision 11).
 */
export function GeneralForm(props: ModuleFormProps) {
  const { follower, replace } = useFollowerDocument(
    'globalSettings',
    props.document.id,
    'appIntroSlides'
  );
  if (follower.status === 'loading') return <p role="status">{text('common.loading')}</p>;
  // A new follow document starts a new draft for both documents.
  const key = follower.status === 'ready' ? follower.document.id : follower.status;
  return <GeneralEditor key={key} {...props} follower={follower} onFollowerSaved={replace} />;
}

/** One media picker for the page; it fills the image of the slide that opened it. */
function useSlideImagePicker(editable: boolean, onImage: (uid: string, image: string) => void) {
  const target = React.useRef<string>(undefined);
  const set = (image: string) => target.current && onImage(target.current, image);
  const media = useContentMediaPicker({
    canEditContent: editable,
    imagesOnly: true,
    permissionActions: useMediaPermissionActions(),
    onSelect: (asset) => asset.persistentUrl && set(asset.persistentUrl),
  });
  const translate = usePluginTranslation('app-general');
  return {
    choose: (uid: string) => {
      target.current = uid;
      media.picker.openLibrary();
    },
    overlay: (
      <ContentMediaPickerOverlay
        media={media}
        translate={translate}
        onAddManual={(url) => {
          if (url) set(url);
          media.picker.close();
          return '';
        }}
      />
    ),
  };
}

function GeneralEditor({
  document,
  version,
  canWrite,
  others,
  reportDirty,
  onSaved,
  follower,
  onFollowerSaved,
}: ModuleFormProps & {
  follower: Follower;
  onFollowerSaved: (document: AppConfigurationDocument) => void;
}) {
  const [tab, setTab] = React.useState<Tab>('location');
  const parts = React.useMemo<PagePart[]>(
    () => [
      {
        key: 'settings',
        label: text('general.location.documentLabel'),
        document,
        module: settingsModule,
      },
      ...(follower.status === 'ready'
        ? [
            {
              key: 'intro',
              label: text('general.intro.documentLabel'),
              document: {
                ...follower.document,
                fields: follower.document.fields ?? {},
              } as ModuleDocument,
              module: introModule,
            },
          ]
        : []),
    ],
    // The editor is keyed by the follow document; the documents only change through a save.
    []
  );
  const state = usePageSave<Tab>({
    leadId: document.id,
    parts,
    version,
    onSaved: (key, saved) => (key === 'intro' ? onFollowerSaved(saved) : onSaved(saved)),
    onTab: setTab,
  });
  const settings = state.part<SettingsDraft>('settings');
  const intro = follower.status === 'ready' ? state.part<IntroDraft>('intro') : undefined;
  const editable = canWrite && version.editable;
  const { selected } = version;
  const effectOf = (field: SettingsField) => moduleFieldEffect(selected, field);
  const introEffect =
    follower.status === 'ready'
      ? minAppVersionEffect(follower.range, appConfigurationRegister.introSlides.minAppVersion)
      : 'none';
  const errors = pageErrors(
    { draft: settings.draft, initial: settings.initial },
    intro ? { draft: intro.draft, fields: intro.fields } : undefined,
    state.serverErrors
  );

  const picker = useSlideImagePicker(editable, (uid, image) => {
    if (!intro) return;
    state.change<IntroDraft>('intro', {
      slides: intro.draft.slides.map((slide) => (slide.uid === uid ? { ...slide, image } : slide)),
    });
  });

  const slideErrors = Object.keys(errors).filter((key) => key.startsWith('slide-'));
  return (
    <ModuleFormFrame
      state={state}
      version={version}
      canWrite={canWrite}
      conflictTitle={text('general.conflictTitle')}
      conflictRows={conflictRows(
        state.reviews as never,
        { settings: settings.fields, intro: intro?.fields },
        state.changes,
        intro?.draft.slides ?? []
      )}
      invalid={Object.keys(errors).length > 0}
      invalidStatus={
        // Only a typed coordinate is for the editor to correct; a server refusal names its field.
        Object.keys(errors).some((key) => key.startsWith('locationDefaultPosition.'))
          ? text('general.location.invalidStatus')
          : undefined
      }
      reportDirty={reportDirty}
    >
      {(lock) => (
        <>
          <StudioDetailTabs<Tab>
            ariaLabel={text('general.areas')}
            mobileSelectLabel={text('general.areas')}
            value={tab}
            onValueChange={setTab}
            keepMounted="all"
            tabs={[
              {
                id: 'location',
                label: text('general.location.tab'),
                icon: 'mapPin',
                title: null,
                ...tabState(locationKeys, state.changes, errors),
                panel: lock(
                  <GeneralLocationTab
                    draft={settings.draft}
                    fields={settings.fields}
                    errors={errors}
                    effectOf={effectOf}
                    editableFor={(field) =>
                      fieldEditable(editable, effectOf(field), settings.fields[field])
                    }
                    differ={(field) => (
                      <VariantDifference
                        field={field}
                        label={fieldLabel(field)}
                        selected={selected}
                        current={settings.fields}
                        others={others}
                        display={(value) => generalDisplay(field, value)}
                      />
                    )}
                    onChange={(next) => state.change<SettingsDraft>('settings', next)}
                  />
                ),
              },
              {
                id: 'intro',
                label: text('general.intro.tab'),
                icon: 'basis',
                title: null,
                ...tabState(['onboarding', 'introSlides', ...slideErrors], state.changes, errors),
                panel: lock(
                  <GeneralIntroTab
                    settings={settings.draft}
                    settingsFields={settings.fields}
                    onboardingEditable={fieldEditable(
                      editable,
                      effectOf('onboarding'),
                      settings.fields.onboarding
                    )}
                    onboardingEffect={effectOf('onboarding')}
                    onboardingDifference={
                      <VariantDifference
                        field="onboarding"
                        label={fieldLabel('onboarding')}
                        selected={selected}
                        current={settings.fields}
                        others={others}
                        display={(value) => generalDisplay('onboarding', value)}
                      />
                    }
                    follower={follower}
                    intro={intro ? { draft: intro.draft, fields: intro.fields } : undefined}
                    introEditable={
                      editable &&
                      introEffect !== 'none' &&
                      intro?.fields.introSlides?.state !== 'unsupported'
                    }
                    errors={errors}
                    chooseImage={picker.choose}
                    onSettings={(next) => state.change<SettingsDraft>('settings', next)}
                    onIntro={(next) => state.change<IntroDraft>('intro', next)}
                  />
                ),
              },
            ]}
          />
          {picker.overlay}
        </>
      )}
    </ModuleFormFrame>
  );
}
