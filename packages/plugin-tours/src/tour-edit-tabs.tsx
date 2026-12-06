import { usePluginTranslation } from '@sva/plugin-sdk';
import { StudioDetailTabs, type StudioDetailTabDefinition } from '@sva/studio-ui-react';
import type { ComponentProps } from 'react';

import { TourAudioFields, type useTourAudio } from './tour-audio.js';
import { TourBasisFields } from './tour-create-fields.js';
import { TourMediaFields } from './tour-create-media.js';
import { Stations } from './tour-create-stations.js';
import { TourHistory } from './tour-detail-content.js';
import { routeValue, tourAudioTarget, type EditableTour } from './tour-edit-data.js';
import { TourRouteFields } from './tour-route-fields.js';
import { isTourFormField } from './tour-save.js';

export type TourTab = 'basis' | 'route' | 'stops' | 'media' | 'history';

type TourEditTabsProps = Pick<
  ComponentProps<typeof Stations>,
  'stops' | 'lockedAudioStops' | 'setStops' | 'principal' | 'poiLabels'
> & {
  tour: EditableTour;
  disabled: boolean;
  activeTab: TourTab;
  setActiveTab: (tab: TourTab) => void;
  audio: ReturnType<typeof useTourAudio>;
  markChanged: () => void;
};

export function TourEditTabs(props: TourEditTabsProps) {
  const { tour, audio, activeTab, setActiveTab, markChanged } = props;
  const pt = usePluginTranslation('tours');
  const tabs: StudioDetailTabDefinition<TourTab>[] = [
    {
      id: 'basis',
      label: pt('basis'),
      icon: 'basis',
      panel: (
        <TourBasisFields pt={pt} busy={props.disabled} existing={tour} onChange={markChanged} />
      ),
    },
    {
      id: 'route',
      label: pt('routeAndLocation'),
      icon: 'route',
      panel: (
        <TourRouteFields
          pt={pt}
          onImport={markChanged}
          initialRoute={routeValue(tour)}
          addresses={tour.addresses}
        />
      ),
    },
    {
      id: 'stops',
      label: pt('stops'),
      icon: 'mapPin',
      panel: <TourEditorStops {...props} />,
    },
    {
      id: 'media',
      label: pt('media'),
      icon: 'content',
      panel: (
        <TourEditorMedia
          tour={tour}
          audio={audio}
          disabled={props.disabled}
          markChanged={markChanged}
        />
      ),
    },
    {
      id: 'history',
      label: pt('history.tableLabel'),
      icon: 'history',
      panel: activeTab === 'history' ? <TourHistory id={tour.id} pt={pt} /> : null,
    },
  ];
  return (
    <StudioDetailTabs<TourTab>
      ariaLabel={pt('editorTabs')}
      value={activeTab}
      onValueChange={setActiveTab}
      keepMounted="all"
      tabs={tabs.map(({ panel, ...tab }) => ({
        ...tab,
        title: null,
        panel: (
          <div
            data-tour-tab={tab.id}
            onChange={(event) => {
              if (isTourFormField(event.target)) markChanged();
            }}
          >
            {panel}
          </div>
        ),
      }))}
    />
  );
}

function TourEditorStops({
  tour,
  audio,
  stops,
  lockedAudioStops,
  setStops,
  markChanged,
  principal,
  disabled,
  poiLabels,
}: TourEditTabsProps) {
  const pt = usePluginTranslation('tours');
  const storedStops = new Map(tour.tourStops.map((stop) => [stop.id, stop]));
  return (
    <Stations
      pt={pt}
      stops={stops}
      lockedAudioStops={lockedAudioStops}
      principal={principal}
      poiLabels={poiLabels}
      disabled={disabled}
      instanceId={audio.mediaInstanceId}
      onImageChange={markChanged}
      setStops={(next) => {
        markChanged();
        setStops(next);
      }}
      renderAudio={(stop) => {
        const stored = stop.id ? storedStops.get(stop.id) : undefined;
        const inherited =
          (stop.pointOfInterestId || null) === (stored?.pointOfInterestId ?? null)
            ? stored?.inheritedPoiMediaContents
            : undefined;
        return <TourAudioFields editor={audio} target={stop.key} inherited={inherited} />;
      }}
    />
  );
}

function TourEditorMedia({
  tour,
  audio,
  disabled,
  markChanged,
}: Pick<TourEditTabsProps, 'tour' | 'audio' | 'disabled' | 'markChanged'>) {
  const pt = usePluginTranslation('tours');
  return (
    <div className="space-y-5">
      {tour.tourImage !== undefined ? (
        <TourMediaFields
          pt={pt}
          instanceId={audio.mediaInstanceId}
          existing={tour.tourImage}
          disabled={disabled}
          onChange={markChanged}
        />
      ) : null}
      <TourAudioFields editor={audio} target={tourAudioTarget} />
    </div>
  );
}

export function revealInvalidTourField(
  form: HTMLFormElement,
  setActiveTab: (tab: TourTab) => void
) {
  const invalid = form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    ':is(input, select, textarea):invalid'
  );
  if (!invalid) return false;

  // Reveal the invalid field before asking the browser to focus it.
  const tab = invalid.closest<HTMLElement>('[data-tour-tab]')?.dataset.tourTab as
    TourTab | undefined;
  if (tab) setActiveTab(tab);
  requestAnimationFrame(() => invalid.reportValidity());
  return true;
}
