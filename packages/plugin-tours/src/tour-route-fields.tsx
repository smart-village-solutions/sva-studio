import type { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  Input,
  StudioDetailCard,
  StudioErrorState,
  StudioField,
  Textarea,
} from '@sva/studio-ui-react';
import { useRef, useState, type ChangeEvent } from 'react';

import { tourAddressFields, type TourAddress } from './tour-edit-metadata.js';
import { readTourRouteFile, type RouteImportError } from './tour-route-import.js';

type Translate = ReturnType<typeof usePluginTranslation>;

const addressKinds = ['default', 'start', 'end'] as const;
const addressKindLabels = {
  default: 'addressKindDefault',
  start: 'addressKindStart',
  end: 'addressKindEnd',
} as const;

function TourAddressFields({
  pt,
  index,
  address,
}: {
  pt: Translate;
  index: number;
  address?: TourAddress;
}) {
  const prefix = `address-${index}-`;
  const kind = address?.kind;
  return (
    <fieldset disabled={address?.id === null} className="grid gap-3 sm:grid-cols-3">
      <legend className="mb-2 text-sm font-medium">
        {address ? pt('addressNumber', { number: index + 1 }) : pt('newAddress')}
      </legend>
      {tourAddressFields
        .filter((field) => field !== 'kind')
        .map((field) => (
          <StudioField key={field} id={`${prefix}${field}`} label={pt(field)}>
            <Input
              id={`${prefix}${field}`}
              name={`${prefix}${field}`}
              maxLength={250}
              defaultValue={address?.[field] ?? undefined}
            />
          </StudioField>
        ))}
      <StudioField id={`${prefix}kind`} label={pt('addressKind')}>
        <select
          id={`${prefix}kind`}
          name={`${prefix}kind`}
          defaultValue={kind ?? ''}
          className="min-h-9 w-full rounded-md border bg-background px-3 text-sm"
        >
          <option value="">{pt('unknown')}</option>
          {kind && !addressKinds.some((option) => option === kind) ? (
            <option value={kind}>{kind}</option>
          ) : null}
          {addressKinds.map((value) => (
            <option key={value} value={value}>
              {pt(addressKindLabels[value])}
            </option>
          ))}
        </select>
      </StudioField>
      {(['latitude', 'longitude'] as const).map((field) => (
        <StudioField key={field} id={`${prefix}${field}`} label={pt(field)}>
          <Input
            id={`${prefix}${field}`}
            name={`${prefix}${field}`}
            inputMode="decimal"
            defaultValue={address?.geoLocation?.[field] ?? undefined}
          />
        </StudioField>
      ))}
    </fieldset>
  );
}

function TourAddresses({ pt, addresses }: { pt: Translate; addresses: readonly TourAddress[] }) {
  const [clear, setClear] = useState(false);
  const [adding, setAdding] = useState(addresses.length === 0);
  return (
    <div className="space-y-4">
      {addresses.length > 0 ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="clearAddresses"
            checked={clear}
            onChange={(event) => setClear(event.target.checked)}
          />
          {pt('clearAddresses')}
        </label>
      ) : null}
      <fieldset disabled={clear} className="space-y-4">
        {addresses.map((address, index) => (
          <TourAddressFields key={address.id ?? index} pt={pt} index={index} address={address} />
        ))}
        {adding ? (
          <TourAddressFields pt={pt} index={addresses.length} />
        ) : (
          <Button type="button" variant="secondary" onClick={() => setAdding(true)}>
            {pt('addAddress')}
          </Button>
        )}
      </fieldset>
    </div>
  );
}

type RouteFilePreview =
  | { kind: 'reading' }
  | { kind: 'error'; error: RouteImportError }
  | { kind: 'ready'; name: string; route: string; count: number };

function TourRouteImport({ pt, onApply }: { pt: Translate; onApply: (route: string) => void }) {
  const [preview, setPreview] = useState<RouteFilePreview>();
  const currentRead = useRef(0);

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    event.stopPropagation();
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = '';
    const readId = ++currentRead.current;
    setPreview({ kind: 'reading' });
    const result = await readTourRouteFile(file);
    if (readId !== currentRead.current) return;
    if ('error' in result) {
      setPreview({ kind: 'error', error: result.error });
      return;
    }
    const route = result.points
      .map(({ latitude, longitude }) => `${latitude} ${longitude}`)
      .join('\n');
    setPreview({ kind: 'ready', name: file.name, route, count: result.points.length });
  };

  return (
    <div className="space-y-3">
      <StudioField
        id="tour-route-file"
        label={pt('routeImportFile')}
        description={pt('routeImportHint')}
        descriptionId="tour-route-file-hint"
      >
        <Input
          id="tour-route-file"
          type="file"
          accept=".gpx,.kml"
          aria-describedby="tour-route-file-hint"
          onChange={(event) => void readFile(event)}
        />
      </StudioField>
      {preview?.kind === 'reading' ? <p role="status">{pt('routeImportReading')}</p> : null}
      {preview?.kind === 'error' ? <StudioErrorState>{pt(preview.error)}</StudioErrorState> : null}
      {preview?.kind === 'ready' ? (
        <div className="space-y-2">
          <p role="status">
            {pt('routeImportPreview', { name: preview.name, count: preview.count })}
          </p>
          <details>
            <summary>{pt('routeImportShowPoints')}</summary>
            <Textarea readOnly aria-label={pt('routeImportShowPoints')} value={preview.route} />
          </details>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onApply(preview.route);
              setPreview(undefined);
            }}
          >
            {pt('routeImportApply')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function TourRouteFields({
  pt,
  initialRoute,
  addresses,
  onImport,
}: {
  pt: Translate;
  initialRoute?: string;
  addresses?: readonly TourAddress[];
  onImport: () => void;
}) {
  const [route, setRoute] = useState(initialRoute ?? '');
  const routeInput = useRef<HTMLTextAreaElement>(null);
  return (
    <StudioDetailCard
      title={pt(initialRoute === undefined || addresses ? 'routeAndLocation' : 'route')}
    >
      {addresses ? <TourAddresses pt={pt} addresses={addresses} /> : null}
      {initialRoute === undefined && (
        <div className="grid gap-3 sm:grid-cols-3">
          {(['street', 'zip', 'city'] as const).map((name) => (
            <StudioField key={name} id={`tour-${name}`} label={pt(name)}>
              <Input id={`tour-${name}`} name={name} maxLength={250} />
            </StudioField>
          ))}
        </div>
      )}
      <TourRouteImport
        pt={pt}
        onApply={(value) => {
          routeInput.current?.focus();
          if (value !== route) {
            setRoute(value);
            onImport();
          }
        }}
      />
      <StudioField id="tour-route" label={pt('route')}>
        <Textarea
          ref={routeInput}
          id="tour-route"
          name="route"
          aria-describedby="tour-route-hint"
          value={route}
          onChange={(event) => setRoute(event.currentTarget.value)}
        />
      </StudioField>
      <p id="tour-route-hint" className="text-sm text-muted-foreground">
        {pt('routeHint')}
      </p>
    </StudioDetailCard>
  );
}
