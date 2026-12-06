import { sanitizeRichTextHtml } from '@sva/core/rich-text-html';
import { z } from 'zod';

const name = z.string().trim().min(1).max(250);
const lengthKm = z.number().int().min(0).max(2_147_483_647);
const description = z.string().max(100_000).transform(sanitizeRichTextHtml).nullable();
const coordinate = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
const id = z.string().trim().min(1).max(250);
const revision = z.string().min(1).max(256);
const optionalText = z.string().trim().max(250).nullish();
const addressTextFields = {
  street: optionalText,
  addition: optionalText,
  zip: optionalText,
  city: optionalText,
};
const contactFields = {
  firstName: optionalText,
  lastName: optionalText,
  email: optionalText,
  phone: optionalText,
  fax: optionalText,
};
const addressesInput = z
  .array(
    z.strictObject({
      ...addressTextFields,
      id: z
        .string()
        .regex(/^[1-9][0-9]{0,9}$/)
        .refine((value) => Number(value) <= 2_147_483_647)
        .transform(Number)
        .optional(),
      kind: z.enum(['default', 'start', 'end']).nullish(),
      geoLocation: coordinate.nullish(),
    })
  )
  .max(100);
export const tourImageInput = z
  .strictObject({
    contentType: z.literal('image'),
    captionText: optionalText,
    copyright: optionalText,
    sourceUrl: z
      .strictObject({
        url: z
          .string()
          .trim()
          .max(2048)
          .pipe(z.url({ protocol: /^https$/ }))
          .refine((value) => {
            const url = URL.parse(value);
            return url !== null && !url.username && !url.password;
          }),
        description: optionalText,
      })
      .optional(),
  })
  .nullish();
export const audioInput = z.strictObject({
  id: id.optional(),
  contentType: z.literal('audio'),
  captionText: z.string().trim().max(250).optional(),
  copyright: z.string().trim().max(250).optional(),
  sourceUrl: z.strictObject({
    url: z.string().trim().min(1).max(2048),
    description: z.string().max(250).optional(),
  }),
});
const ownAudio = z.array(audioInput).max(20);
const toTourAudioInput = (media: z.output<typeof ownAudio>) =>
  media.map(({ contentType, captionText, copyright, sourceUrl }) => ({
    contentType,
    captionText,
    copyright,
    sourceUrl,
  }));
const readAudio = z
  .array(
    z.object({
      id,
      contentType: z.literal('audio'),
      captionText: z.string().nullish(),
      copyright: z.string().nullish(),
      sourceUrl: z
        .object({ url: z.string().nullish(), description: z.string().nullish() })
        .nullish(),
    })
  )
  .transform((entries) =>
    entries.flatMap((entry) => {
      const url = entry.sourceUrl?.url;
      return url?.trim() ? [{ ...entry, sourceUrl: { ...entry.sourceUrl, url } }] : [];
    })
  );
const patchInput = z
  .strictObject({
    name: name.optional(),
    lengthKm: lengthKm.optional(),
    description: description.optional(),
    categories: z.array(z.strictObject({ id })).max(100).optional(),
    addresses: addressesInput.optional(),
    contact: z
      .strictObject({
        ...contactFields,
        email: z.string().trim().max(250).pipe(z.email()).nullish(),
      })
      .optional(),
    operatingCompany: z.strictObject({ name }).optional(),
    tourImage: tourImageInput,
    mediaContents: ownAudio.optional(),
    geometryTourData: z
      .array(coordinate)
      .max(10_000)
      .refine((points) => points.length !== 1)
      .optional(),
    tourStops: z
      .array(
        z
          .strictObject({
            id: id.optional(),
            name: name.optional(),
            description: description.optional(),
            geoLocation: coordinate.nullable().optional(),
            mediaContents: ownAudio.optional(),
            pointOfInterestId: id.nullish(),
            stopImage: tourImageInput,
          })
          .refine((stop) => Boolean(stop.id || stop.name))
      )
      .max(200)
      .optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0);
export const updateInput = z.strictObject({ expectedRevision: revision, patch: patchInput });

export const toTourEditVariables = (id: string, input: z.output<typeof updateInput>) => {
  const { mediaContents, tourStops, ...fields } = input.patch;
  return {
    id,
    expectedRevision: input.expectedRevision,
    ...fields,
    ...(mediaContents === undefined ? {} : { mediaContents: toTourAudioInput(mediaContents) }),
    ...(tourStops === undefined
      ? {}
      : {
          tourStops: tourStops.map(({ mediaContents: audio, ...stop }) =>
            audio === undefined ? stop : { ...stop, mediaContents: toTourAudioInput(audio) }
          ),
        }),
  };
};

const readCoordinate = z.object({
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
});
const readImage = z
  .object({
    id,
    contentType: z.literal('image'),
    captionText: z.string().nullable(),
    copyright: z.string().nullable(),
    sourceUrl: z
      .object({ url: z.string().nullable(), description: z.string().nullable() })
      .nullable(),
  })
  .nullable();
const editableTour = z.object({
  id,
  revision,
  name: z.string().nullable(),
  lengthKm: z.number().int().nullable(),
  description: z.string().nullable(),
  categories: z.array(
    z.object({ id, name: z.string().nullable(), active: z.boolean(), editable: z.boolean() })
  ),
  addresses: z.array(
    z.object({
      id,
      street: z.string().nullable(),
      addition: z.string().nullable(),
      zip: z.string().nullable(),
      city: z.string().nullable(),
      kind: z.string().nullable(),
      geoLocation: readCoordinate.nullable(),
    })
  ),
  contact: z
    .object({
      firstName: z.string().nullable(),
      lastName: z.string().nullable(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
      fax: z.string().nullable(),
    })
    .nullable(),
  operatingCompany: z.object({ name: z.string().nullable() }).nullable(),
  tourImage: readImage,
  dataProvider: z.object({
    id,
    name: z
      .string()
      .nullable()
      .transform((value) => value ?? undefined),
  }),
  geometryTourData: z.array(readCoordinate),
  mediaContents: readAudio,
  tourStops: z.array(
    z.object({
      id,
      name: z.string().nullable(),
      description: z.string().nullable(),
      geoLocation: readCoordinate.nullable(),
      mediaContents: readAudio,
      inheritedPoiMediaContents: readAudio,
      pointOfInterestId: id.nullish(),
      stopImage: readImage.optional(),
    })
  ),
});
export const readResult = z.object({ editableTour: editableTour.nullable() });
export type TourEditorSnapshot = z.output<typeof editableTour>;
export const updateResult = z.object({ createTour: z.object({ editorialSnapshot: editableTour }) });
const audioFields = 'id contentType captionText copyright sourceUrl { url description }';
const editorFields = `
  id revision name lengthKm description
  dataProvider { id name }
  geometryTourData { latitude longitude }
  mediaContents { ${audioFields} }
  categories { id name active editable }
  addresses { id street addition zip city kind geoLocation { latitude longitude } }
  contact { firstName lastName email phone fax }
  operatingCompany { name }
  tourImage { ${audioFields} }
  tourStops {
    id name description pointOfInterestId geoLocation { latitude longitude }
    stopImage { ${audioFields} }
    mediaContents { ${audioFields} }
    inheritedPoiMediaContents { ${audioFields} }
  }
`;

export const editableTourDocument = `
  query SvaMainserverEditableTour($id: ID!) {
    editableTour(id: $id) { ${editorFields} }
  }
`;

export const editTourDocument = `
  mutation SvaMainserverEditTour(
    $id: ID!, $expectedRevision: String!, $name: String, $lengthKm: Int,
    $description: String, $geometryTourData: [GeoLocationInput!], $tourStops: [TourStopInput!],
    $mediaContents: [MediaContentInput!], $categories: [CategoryInput!], $addresses: [AddressInput!],
    $contact: ContactInput, $operatingCompany: OperatingCompanyInput, $tourImage: MediaContentInput
  ) {
    createTour(
      id: $id, expectedRevision: $expectedRevision, name: $name, lengthKm: $lengthKm,
      description: $description, geometryTourData: $geometryTourData, tourStops: $tourStops,
      mediaContents: $mediaContents, categories: $categories, addresses: $addresses,
      contact: $contact, operatingCompany: $operatingCompany, tourImage: $tourImage
    ) {
      editorialSnapshot { ${editorFields} }
    }
  }
`;
