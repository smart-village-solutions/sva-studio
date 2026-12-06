import { describe, expect, it } from 'vitest';

import {
  audioStopKeys,
  buildTourDraft,
  buildTourEdit,
  editableStops,
  preservesAudioStopOrder,
  tourAudioTarget,
  type EditableTour,
  type TourAudio,
} from '../src/tour-edit-data.js';

const clipInput = {
  contentType: 'audio',
  captionText: 'Rundgang',
  copyright: 'Stadtarchiv',
  sourceUrl: { url: 'https://example.test/rundgang.mp3' },
} as const;
const clip: TourAudio = { ...clipInput, id: 'media-42' };
const tour: EditableTour = {
  id: 'tour-1',
  name: 'Rundgang',
  lengthKm: 3,
  description: '',
  revision: 'revision-1',
  geometryTourData: [],
  mediaContents: [clip],
  tourStops: [
    { id: 'stop-1', name: 'Station 1', description: '', geoLocation: null },
    {
      id: 'stop-2',
      name: 'Station 2',
      description: '',
      geoLocation: { latitude: 49, longitude: 11 },
      mediaContents: [clip],
      inheritedPoiMediaContents: [
        { ...clip, id: 'poi-media', sourceUrl: { url: 'https://example.test/poi.mp3' } },
      ],
    },
    { id: 'stop-3', name: 'Station 3', description: '', geoLocation: null },
  ],
};

const tourForm = () => {
  const form = new FormData();
  form.set('name', tour.name ?? '');
  form.set('length', String(tour.lengthKm));
  return form;
};

describe('tour audio writes', () => {
  it('preserves audio reference order for text and audio-free station changes', () => {
    const original = {
      ...tour,
      tourStops: tour.tourStops.map((stop) =>
        stop.id === 'stop-1' ? { ...stop, mediaContents: [clip] } : stop
      ),
    };
    const [first, second, third] = editableStops(original);
    if (!first || !second || !third) throw new Error('Missing test stations');
    const locked = audioStopKeys(original);
    const safeChange = [{ ...first, name: 'Entlang des Flusses' }, third, second];

    expect(preservesAudioStopOrder(safeChange, locked)).toBe(true);
    expect(buildTourEdit(tourForm(), safeChange, original).patch).toEqual({
      tourStops: [
        { id: first.key, name: 'Entlang des Flusses' },
        { id: third.key },
        { id: second.key },
      ],
    });
    expect(preservesAudioStopOrder([second, first, third], locked)).toBe(false);
    expect(preservesAudioStopOrder([second, third], locked)).toBe(false);
  });

  it('uses ID-less media input, preserves station order and omits other station fields', () => {
    const changed = { ...clip, sourceUrl: { url: 'https://example.test/new.mp3' } };
    expect(
      buildTourEdit(tourForm(), editableStops(tour), tour, {
        [tourAudioTarget]: [clip],
        'stop-2': [changed],
      })
    ).toEqual({
      expectedRevision: 'revision-1',
      patch: {
        tourStops: [
          { id: 'stop-1' },
          { id: 'stop-2', mediaContents: [{ ...clipInput, sourceUrl: changed.sourceUrl }] },
          { id: 'stop-3' },
        ],
      },
    });
  });

  it('omits unchanged audio and distinguishes explicitly clearing a station', () => {
    expect(buildTourEdit(tourForm(), editableStops(tour), tour).patch).toEqual({});
    expect(
      buildTourEdit(tourForm(), editableStops(tour), tour, {
        'stop-2': [],
      }).patch
    ).toEqual({
      tourStops: [{ id: 'stop-1' }, { id: 'stop-2', mediaContents: [] }, { id: 'stop-3' }],
    });
  });

  it('merges one existing image with new tour and station audio on draft creation', () => {
    const form = tourForm();
    form.set('media', 'https://example.test/rundgang.jpg');
    form.set('caption', 'Cover');
    const stop = {
      key: 'new-stop',
      name: 'Station 1',
      description: '',
      latitude: '',
      longitude: '',
    };
    const draft = buildTourDraft(form, [stop], {
      [tourAudioTarget]: [clip],
      [stop.key]: [clip],
    });

    expect(draft.visible).toBe(false);
    expect(draft.mediaContents).toEqual([
      {
        contentType: 'image',
        sourceUrl: { url: 'https://example.test/rundgang.jpg' },
        captionText: 'Cover',
        copyright: undefined,
      },
      clipInput,
    ]);
    expect(draft.tourStops).toEqual([
      { name: 'Station 1', description: undefined, mediaContents: [clipInput] },
    ]);
  });
});

describe('tour metadata patches', () => {
  it('patches a station image and POI independently of existing audio', () => {
    const form = tourForm();
    form.set('stop-2-media', 'https://example.test/first.jpg');
    form.set('stop-2-caption', 'Station 2');
    const original: EditableTour = {
      ...tour,
      tourStops: tour.tourStops.map((stop) => ({
        ...stop,
        stopImage: null,
        pointOfInterestId: stop.id === 'stop-2' ? '42' : null,
      })),
    };
    const stops = editableStops(original).map((stop) =>
      stop.id === 'stop-2' ? { ...stop, pointOfInterestId: '' } : stop
    );
    expect(buildTourEdit(form, stops, original).patch.tourStops).toEqual([
      { id: 'stop-1' },
      {
        id: 'stop-2',
        pointOfInterestId: null,
        stopImage: {
          contentType: 'image',
          sourceUrl: { url: 'https://example.test/first.jpg' },
          captionText: 'Station 2',
        },
      },
      { id: 'stop-3' },
    ]);
  });

  it('includes the image and selected POI for a new station', () => {
    const form = tourForm();
    form.set('new-stop-media', 'https://example.test/first.jpg');
    const stop = {
      key: 'new-stop',
      name: 'Neue Station',
      description: '',
      latitude: '',
      longitude: '',
      pointOfInterestId: '42',
    };
    expect(buildTourDraft(form, [stop], {}).tourStops).toMatchObject([
      {
        pointOfInterestId: '42',
        stopImage: { contentType: 'image', sourceUrl: { url: 'https://example.test/first.jpg' } },
      },
    ]);
  });

  it('rejects station image metadata without an image on draft creation', () => {
    const form = tourForm();
    form.set('stop-2-caption', 'Ein Bild fehlt');
    expect(() => buildTourDraft(form, editableStops(tour), {})).toThrow('imageUrlInvalid');
  });

  const existing: EditableTour = {
    ...tour,
    categories: [
      { id: 'category-active', name: 'Wandern', active: true, editable: true },
      { id: 'category-historical', name: 'Historisch', active: false, editable: false },
    ],
    addresses: [
      {
        id: 'address-1',
        street: 'Am Wasser',
        addition: 'Haus 3',
        zip: '12345',
        city: 'Musterstadt',
        kind: 'start',
        geoLocation: { latitude: 49, longitude: 11 },
      },
      {
        id: 'address-2',
        street: 'Am Berg',
        addition: null,
        zip: '12346',
        city: 'Musterstadt',
        kind: 'end',
        geoLocation: null,
      },
    ],
    contact: {
      firstName: 'Ada',
      lastName: null,
      email: 'ada@example.test',
      phone: null,
      fax: null,
    },
    operatingCompany: { name: 'Touristik' },
    tourImage: {
      id: 'image-1',
      contentType: 'image',
      captionText: 'Alter Titel',
      copyright: 'Stadtarchiv',
      sourceUrl: { url: 'https://example.test/tour.jpg', description: 'Beschreibung' },
    },
  };
  const existingForm = () => {
    const form = tourForm();
    form.set('editableCategories', '1');
    form.set('category', 'category-active');
    form.set('operator', 'Touristik');
    form.set('firstName', 'Ada');
    form.set('email', 'ada@example.test');
    form.set('address-0-street', 'Am Wasser');
    form.set('address-0-addition', 'Haus 3');
    form.set('address-0-latitude', '49');
    form.set('address-0-longitude', '11');
    form.set('address-1-street', 'Am Berg');
    form.set('media', 'https://example.test/tour.jpg');
    form.set('caption', 'Alter Titel');
    form.set('copyright', 'Stadtarchiv');
    return form;
  };

  it('omits unchanged fields and omits categories while the choices are unavailable', () => {
    const form = existingForm();
    expect(buildTourEdit(form, editableStops(existing), existing).patch).toEqual({});

    form.delete('editableCategories');
    form.delete('category');
    expect(buildTourEdit(form, editableStops(existing), existing).patch).toEqual({});
  });

  it('ignores category controls for snapshots that do not identify editable categories', () => {
    const legacy = {
      ...existing,
      categories: [{ id: 'category-active', name: 'Wandern' }],
    } as EditableTour;
    const form = existingForm();
    form.set('category', 'different-category');

    expect(buildTourEdit(form, editableStops(legacy), legacy).patch).toEqual({});
  });

  it('writes only edited metadata, keeps the changed address ID and sends new addresses without an ID', () => {
    const form = existingForm();
    form.set('category', 'new-category');
    form.set('address-0-street', ' Uferweg ');
    form.set('address-0-longitude', '12');
    form.set('address-2-city', 'Nachbarstadt');
    form.set('email', '');
    form.set('operator', ' Touristik GmbH ');
    form.set('caption', 'Neuer Titel');

    expect(buildTourEdit(form, editableStops(existing), existing)).toEqual({
      expectedRevision: 'revision-1',
      patch: {
        categories: [{ id: 'new-category' }],
        addresses: [
          { id: 'address-1', street: 'Uferweg', geoLocation: { latitude: 49, longitude: 12 } },
          { city: 'Nachbarstadt' },
        ],
        contact: { email: null },
        operatingCompany: { name: 'Touristik GmbH' },
        tourImage: {
          contentType: 'image',
          captionText: 'Neuer Titel',
        },
      },
    });
  });

  it('leaves a historical image URL out of a caption-only change', () => {
    const url = 'http://example.test/legacy-image.jpg';
    const image = existing.tourImage;
    if (!image) throw new Error('Expected the existing tour to have an image');
    const legacy = { ...existing, tourImage: { ...image, sourceUrl: { url } } };
    const form = existingForm();
    form.set('media', url);
    form.set('caption', 'Archivbild');
    expect(buildTourEdit(form, editableStops(legacy), legacy).patch).toEqual({
      tourImage: { contentType: 'image', captionText: 'Archivbild' },
    });
  });

  it('clears only the relations explicitly selected for removal', () => {
    const form = existingForm();
    form.delete('category');
    form.set('clearAddresses', 'on');
    form.set('operator', '');
    form.set('clearTourImage', 'on');

    expect(buildTourEdit(form, editableStops(existing), existing).patch).toEqual({
      categories: [],
      addresses: [],
      tourImage: null,
    });
  });

  it('clears explicitly blank address coordinates without removing the address or changing its text', () => {
    const form = existingForm();
    form.set('address-0-latitude', '');
    form.set('address-0-longitude', '');

    expect(buildTourEdit(form, editableStops(existing), existing).patch).toEqual({
      addresses: [{ id: 'address-1', geoLocation: null }],
    });
  });
});
