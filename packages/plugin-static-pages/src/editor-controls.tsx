import { Link } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  RichTextHtmlEditor,
  StudioErrorState,
  StudioPersistentActionResult,
} from '@sva/studio-ui-react';
import { useState } from 'react';
import { request, type Translator } from './static-pages-api.js';

export const base = '/admin/static-pages' as const;
export const detailPath = '/admin/static-pages/$id' as const;

export function Editor({
  value,
  setValue,
  disabled,
  t,
}: {
  value: string;
  setValue: (value: string) => void;
  disabled: boolean;
  t: Translator;
}) {
  const rt = usePluginTranslation('static-pages');
  return (
    <section className="space-y-2" aria-labelledby="static-page-content-label">
      <h2 id="static-page-content-label" className="text-sm font-medium">
        {t('fields.body')}
      </h2>
      <RichTextHtmlEditor
        id="static-page-content"
        labelId="static-page-content-label"
        value={value}
        disabled={disabled}
        onChange={setValue}
        blockTypeOptions={[
          { value: 'paragraph', label: rt('editor.paragraph') },
          { value: 'heading-2', label: rt('editor.heading') },
          { value: 'blockquote', label: rt('editor.quote') },
        ]}
        toolbarLabels={{
          mode: rt('editor.mode'),
          visualMode: rt('editor.visual'),
          htmlMode: rt('editor.html'),
          blockType: rt('editor.block'),
          bulletList: rt('editor.bullets'),
          orderedList: rt('editor.numbers'),
          bold: rt('editor.bold'),
          italic: rt('editor.italic'),
          underline: rt('editor.underline'),
          clearFormatting: rt('editor.clear'),
          undo: rt('editor.undo'),
          redo: rt('editor.redo'),
          link: rt('editor.link'),
          linkPrompt: rt('editor.linkPrompt'),
        }}
      />
    </section>
  );
}

export function Preview({ html, t }: { html: string; t: Translator }) {
  const [preview, setPreview] = useState<{ source: string; content: string }>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setPending(true);
    setFailed(false);
    try {
      const result = await request<{ content: string }>('/preview', {
        method: 'POST',
        body: { content: html },
      });
      setPreview({ source: html, content: result.content });
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };
  return (
    <section className="space-y-3" aria-label={t('preview')}>
      <Button type="button" variant="tertiary" disabled={pending} onClick={() => void load()}>
        {t('preview')}
      </Button>
      {failed ? <StudioErrorState>{t('error')}</StudioErrorState> : null}
      {preview?.source === html ? (
        <iframe
          title={t('preview')}
          sandbox=""
          className="min-h-72 w-full rounded-md border bg-white"
          srcDoc={preview.content}
        />
      ) : null}
    </section>
  );
}

export const Back = ({ t }: { t: Translator }) => (
  <Button asChild variant="secondary">
    <Link to={base}>{t('actions.back')}</Link>
  </Button>
);

export const publishLabels = (t: Translator, action: 'update' | 'publish') => ({
  idle: t(`actions.${action}`),
  saving: t('actions.publishing'),
  saved: t('actions.published'),
});

export function PublishResult({
  status,
  onCheck,
  pending,
  t,
}: {
  status?: string;
  onCheck?: () => void;
  pending: boolean;
  t: Translator;
}) {
  if (!status || status === 'saved') return null;
  const isPositive = status === 'reloaded' || status === 'reconciliation';
  return (
    <StudioPersistentActionResult
      kind={isPositive ? 'success' : 'error'}
      title={t(`outcome.${status}`)}
      actions={
        onCheck ? (
          <Button type="button" variant="secondary" disabled={pending} onClick={onCheck}>
            {t('actions.refresh')}
          </Button>
        ) : undefined
      }
    />
  );
}
