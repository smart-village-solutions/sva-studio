import type { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Input,
  MainserverPrincipalControl,
  resolveMainserverPrincipalOptions,
  RichTextHtmlEditor,
  StudioDetailCard,
  StudioField,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useState, type ReactNode } from 'react';

import { TourCategoryField } from './tour-category-field.js';
import type { EditableTour } from './tour-edit-data.js';
import { tourContactFields } from './tour-edit-metadata.js';

type Translate = ReturnType<typeof usePluginTranslation>;
type Principal = MainserverPrincipalControlModel['value'];

type TourDescriptionProps = {
  pt: Translate;
  disabled: boolean;
  onChange: () => void;
  initialDescription?: string | null;
};

function TourDescription({ pt, disabled, onChange, initialDescription }: TourDescriptionProps) {
  const [description, setDescription] = useState(initialDescription ?? '');
  return (
    <div className="space-y-2">
      <p id="tour-description-label" className="text-sm font-medium">
        {pt('tourDescription')}
      </p>
      <input name="description" type="hidden" value={description} />
      <RichTextHtmlEditor
        id="tour-description"
        labelId="tour-description-label"
        value={description}
        onChange={(nextDescription) => {
          setDescription(nextDescription);
          onChange();
        }}
        disabled={disabled}
        blockTypeOptions={[
          { value: 'paragraph', label: pt('richText.paragraph') },
          { value: 'heading-2', label: pt('richText.heading') },
        ]}
        toolbarLabels={{
          mode: pt('richText.mode'),
          visualMode: pt('richText.visual'),
          htmlMode: pt('richText.html'),
          blockType: pt('richText.blockType'),
          bulletList: pt('richText.bullets'),
          orderedList: pt('richText.numbered'),
          bold: pt('richText.bold'),
          italic: pt('richText.italic'),
          underline: pt('richText.underline'),
          clearFormatting: pt('richText.clear'),
          undo: pt('richText.undo'),
          redo: pt('richText.redo'),
          link: pt('richText.link'),
          linkPrompt: pt('richText.linkPrompt'),
        }}
      />
    </div>
  );
}

export function TourPrincipalField({
  pt,
  principal,
  principalControl,
  mode,
  onChange,
}: {
  pt: Translate;
  principal: Principal;
  principalControl?: MainserverPrincipalControlModel;
  mode: 'create' | 'edit';
  onChange?: (principal: Principal) => void;
}) {
  const options = resolveMainserverPrincipalOptions(principalControl, {
    value: 'user',
    label: pt('personal'),
  });
  return (
    <MainserverPrincipalControl
      id="tour-principal"
      label={pt(mode === 'edit' ? 'editPrincipal' : 'principal')}
      description={mode === 'edit' ? pt('editPrincipalDescription') : undefined}
      value={principal}
      onChange={onChange ?? (() => undefined)}
      options={onChange ? options : options.filter(({ value }) => value === principal)}
      readinessByPrincipal={principalControl?.readinessByPrincipal}
      readinessMessage={principalControl?.readinessMessage}
    />
  );
}

export function TourEditorPrincipalField({
  field,
  locked,
  draftOpen,
  busy,
}: {
  field: ReactNode;
  locked: boolean;
  draftOpen?: boolean;
  busy?: boolean;
}) {
  if (!field) return null;
  return <fieldset disabled={locked || draftOpen || busy}>{field}</fieldset>;
}

export function TourBasisFields({
  pt,
  busy,
  children,
  onChange,
  existing,
}: {
  pt: Translate;
  busy: boolean;
  children?: ReactNode;
  onChange: () => void;
  existing?: EditableTour;
}) {
  return (
    <StudioDetailCard title={pt('basis')}>
      {children}
      <StudioField id="tour-name" label={pt('name')}>
        <Input
          id="tour-name"
          name="name"
          required={!existing || existing.name !== null}
          maxLength={250}
          defaultValue={existing?.name ?? undefined}
        />
      </StudioField>
      <StudioField id="tour-length" label={pt('length')}>
        <Input
          id="tour-length"
          name="length"
          required={!existing || existing.lengthKm !== null}
          type="number"
          min={0}
          max={2147483647}
          step={1}
          defaultValue={existing?.lengthKm ?? undefined}
        />
      </StudioField>
      <TourDescription
        pt={pt}
        disabled={busy}
        onChange={onChange}
        initialDescription={existing?.description}
      />
      {existing ? (
        <TourEditMetadata pt={pt} tour={existing} disabled={busy} onChange={onChange} />
      ) : (
        <TourCreateMetadata pt={pt} disabled={busy} onChange={onChange} />
      )}
    </StudioDetailCard>
  );
}

type MetadataProps = { pt: Translate; disabled: boolean; onChange: () => void };

function TourCreateMetadata({ pt, disabled, onChange }: MetadataProps) {
  return (
    <>
      <TourCategoryField pt={pt} disabled={disabled} onChange={onChange} />
      <div className="grid gap-3 sm:grid-cols-3">
        {(['operator', 'email', 'phone'] as const).map((name) => (
          <StudioField key={name} id={`tour-${name}`} label={pt(name)}>
            <Input
              id={`tour-${name}`}
              name={name}
              type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'}
              maxLength={250}
            />
          </StudioField>
        ))}
      </div>
    </>
  );
}

function TourEditMetadata({
  pt,
  tour,
  disabled,
  onChange,
}: MetadataProps & { tour: EditableTour }) {
  return (
    <>
      {tour.categories ? (
        <TourCategoryField
          pt={pt}
          existing={tour.categories}
          disabled={disabled}
          onChange={onChange}
        />
      ) : null}
      {tour.operatingCompany !== undefined ? (
        <StudioField id="tour-operator" label={pt('operator')}>
          <Input
            id="tour-operator"
            name="operator"
            maxLength={250}
            required={Boolean(tour.operatingCompany?.name?.trim())}
            defaultValue={tour.operatingCompany?.name ?? undefined}
          />
        </StudioField>
      ) : null}
      {tour.contact !== undefined ? (
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-medium">{pt('contact')}</legend>
          {tourContactFields.map((name) => (
            <StudioField key={name} id={`tour-${name}`} label={pt(name)}>
              <Input
                id={`tour-${name}`}
                name={name}
                inputMode={
                  name === 'email'
                    ? 'email'
                    : name === 'phone' || name === 'fax'
                      ? 'tel'
                      : undefined
                }
                maxLength={250}
                defaultValue={tour.contact?.[name] ?? undefined}
              />
            </StudioField>
          ))}
        </fieldset>
      ) : null}
    </>
  );
}
