import { Link } from '@tanstack/react-router';
import { Button, Select, StudioField } from '@sva/studio-ui-react';
import { useState } from 'react';
import { Editor, Preview } from './editor-controls.js';
import type { useDetailActions } from './detail-actions.js';
import { type Detail, type Variant, type Translator, versionLabel } from './static-pages-api.js';

type Props = {
  page: Detail;
  variants: Variant[];
  actions: ReturnType<typeof useDetailActions>;
  pt: Translator;
};

function VariantSwitch({
  openId,
  allowed,
  pending,
  publish,
  go,
  stay,
  pt,
}: {
  openId: string;
  allowed: boolean;
  pending: boolean;
  publish: (id: string) => Promise<void>;
  go: (id: string) => void;
  stay: () => void;
  pt: Translator;
}) {
  return (
    <section className="space-y-2 rounded-md border p-3" aria-label={pt('switch.title')}>
      <p>{pt('switch.title')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!allowed} onClick={() => void publish(openId)}>
          {pt('switch.publish')}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => go(openId)}>
          {pt('switch.discard')}
        </Button>
        <Button type="button" variant="tertiary" onClick={() => stay()}>
          {pt('switch.stay')}
        </Button>
      </div>
    </section>
  );
}

export function DetailContent({ page, variants, actions, pt }: Props) {
  const { allowed, dirty, freshContent, go, markDirty, pending, publish, setValue, value } =
    actions;
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <StudioField id="static-page-variant" label={pt('fields.selection')}>
          <Select
            id="static-page-variant"
            value={openId ?? page.id}
            disabled={pending}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (next === page.id) setOpenId(null);
              else if (dirty) setOpenId(next);
              else go(next);
            }}
          >
            {variants.map((item) => (
              <option key={item.id} value={item.id}>
                {versionLabel(item.version, pt)}
              </option>
            ))}
          </Select>
        </StudioField>
        {page.canCopy ? (
          <Button asChild variant="secondary">
            <Link to="/admin/static-pages/new" search={{ sourceId: page.id }}>
              {pt('actions.copy')}
            </Link>
          </Button>
        ) : null}
      </div>

      {openId ? (
        <VariantSwitch
          openId={openId}
          allowed={allowed}
          pending={pending}
          publish={publish}
          go={go}
          stay={() => setOpenId(null)}
          pt={pt}
        />
      ) : null}
      {page.canEditHtml ? (
        <Editor
          value={value}
          setValue={(next) => {
            markDirty();
            setValue(next);
          }}
          disabled={!allowed}
          pt={pt}
        />
      ) : (
        <p role="status">{pt('outcome.unsupported')}</p>
      )}
      <Preview html={value} pt={pt} />
      {freshContent !== undefined && freshContent !== value ? (
        <details>
          <summary className="cursor-pointer text-sm">{pt('outcome.current')}</summary>
          <Preview html={freshContent} pt={pt} />
        </details>
      ) : null}
    </div>
  );
}
