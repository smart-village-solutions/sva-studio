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
  t: Translator;
};

function VariantSwitch({
  openId,
  allowed,
  pending,
  publish,
  go,
  stay,
  t,
}: {
  openId: string;
  allowed: boolean;
  pending: boolean;
  publish: (id: string) => Promise<void>;
  go: (id: string) => void;
  stay: () => void;
  t: Translator;
}) {
  return (
    <section className="space-y-2 rounded-md border p-3" aria-label={t('switch.title')}>
      <p>{t('switch.title')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!allowed} onClick={() => void publish(openId)}>
          {t('switch.publish')}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => go(openId)}>
          {t('switch.discard')}
        </Button>
        <Button type="button" variant="tertiary" onClick={() => stay()}>
          {t('switch.stay')}
        </Button>
      </div>
    </section>
  );
}

export function DetailContent({ page, variants, actions, t }: Props) {
  const { allowed, dirty, freshContent, go, markDirty, pending, publish, setValue, value } =
    actions;
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <StudioField id="static-page-variant" label={t('fields.selection')}>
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
                {versionLabel(item.version, t)}
              </option>
            ))}
          </Select>
        </StudioField>
        {page.canCopy ? (
          <Button asChild variant="secondary">
            <Link to="/admin/static-pages/new" search={{ sourceId: page.id }}>
              {t('actions.copy')}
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
          t={t}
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
          t={t}
        />
      ) : (
        <p role="status">{t('outcome.unsupported')}</p>
      )}
      <Preview html={value} t={t} />
      {freshContent !== undefined && freshContent !== value ? (
        <details>
          <summary className="cursor-pointer text-sm">{t('outcome.current')}</summary>
          <Preview html={freshContent} t={t} />
        </details>
      ) : null}
    </div>
  );
}
