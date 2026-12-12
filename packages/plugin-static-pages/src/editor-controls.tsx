import { Link, useLocation } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  RichTextHtmlEditor,
  StudioErrorState,
  StudioPersistentActionResult,
} from '@sva/studio-ui-react';
import { useState, type Ref } from 'react';
import { request, type Translator } from './static-pages-api.js';

export const base = '/admin/static-pages' as const;
export const detailPath = '/admin/static-pages/$id' as const;

export function Editor({
  value,
  setValue,
  disabled,
  pt,
}: {
  value: string;
  setValue: (value: string) => void;
  disabled: boolean;
  pt: Translator;
}) {
  const rt = usePluginTranslation('static-pages');
  return (
    <section className="space-y-2" aria-labelledby="static-page-content-label">
      <p id="static-page-content-label" className="text-sm font-medium">
        {pt('fields.body')}
      </p>
      <RichTextHtmlEditor
        id="static-page-content"
        labelId="static-page-content-label"
        value={value}
        disabled={disabled}
        preserveMarkup
        onChange={setValue}
        blockTypeOptions={[
          { value: 'paragraph', label: rt('editor.paragraph') },
          ...([1, 2, 3, 4, 5, 6] as const).map((level) => ({
            value: `heading-${level}` as const,
            label: rt('editor.heading', { level }),
          })),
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

export function Preview({ html, pt }: { html: string; pt: Translator }) {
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
    <section className="space-y-3" aria-label={pt('preview')}>
      <Button type="button" variant="tertiary" disabled={pending} onClick={() => void load()}>
        {pt('preview')}
      </Button>
      {failed ? <StudioErrorState>{pt('error')}</StudioErrorState> : null}
      {preview?.source === html ? (
        <iframe
          title={pt('preview')}
          sandbox=""
          className="min-h-72 w-full rounded-md border bg-white"
          srcDoc={preview.content}
        />
      ) : null}
    </section>
  );
}

export const Back = ({
  pt,
  cancel = false,
  focusRef,
}: {
  pt: Translator;
  cancel?: boolean;
  focusRef?: Ref<HTMLAnchorElement>;
}) => (
  <Button asChild variant="secondary">
    <Link ref={focusRef} to={base} search={true} state={(previous) => previous}>
      {pt(cancel ? 'actions.cancel' : 'actions.back')}
    </Link>
  </Button>
);

export const publishLabels = (pt: Translator, action: 'update' | 'publish') => ({
  idle: pt(`actions.${action}`),
  saving: pt('actions.publishing'),
  saved: pt('actions.published'),
});

export function PublishResult({
  status,
  onCheck,
  pending,
  pt,
}: {
  status?: string;
  onCheck?: () => void;
  pending: boolean;
  pt: Translator;
}) {
  if (!status || status === 'saved') return null;
  const isPositive = status === 'reloaded' || status === 'reconciliation';
  return (
    <StudioPersistentActionResult
      kind={isPositive ? 'success' : 'error'}
      title={pt(`outcome.${status}`)}
      actions={
        onCheck ? (
          <Button type="button" variant="secondary" disabled={pending} onClick={onCheck}>
            {pt('actions.refresh')}
          </Button>
        ) : undefined
      }
    />
  );
}

export function ReconciliationNotice({ pt }: { pt: Translator }) {
  const state = useLocation({ select: (location) => location.state });
  return state && 'staticPageReconciliation' in state && state.staticPageReconciliation === true ? (
    <PublishResult status="reconciliation" pending={false} pt={pt} />
  ) : null;
}
