import * as React from 'react';

import { Textarea } from './textarea.js';
import type { RichTextHtmlEditorToolbarLabels } from './rich-text-editor-types.js';

type RichTextEditorHtmlProps = Readonly<{
  id: string;
  labelId?: string;
  describedBy?: string;
  ariaInvalid: boolean;
  disabled: boolean;
  preserveSource: boolean;
  visualUnavailable: boolean;
  value: string;
  htmlDraft: string;
  setHtmlDraft: (value: string) => void;
  lastHtmlDraftEmission: React.RefObject<string | null>;
  onChange: (value: string) => void;
  sanitizeAndNormalizeHtml: (value: string) => string;
  toolbarLabels: RichTextHtmlEditorToolbarLabels;
}>;

export function RichTextEditorHtml({
  id,
  labelId,
  describedBy,
  ariaInvalid,
  disabled,
  preserveSource,
  visualUnavailable,
  value,
  htmlDraft,
  setHtmlDraft,
  lastHtmlDraftEmission,
  onChange,
  sanitizeAndNormalizeHtml,
  toolbarLabels,
}: RichTextEditorHtmlProps) {
  const htmlModeLabelId = `${id}-html-mode-label`;
  const notice = visualUnavailable ? toolbarLabels.visualModeUnavailable : undefined;
  const noticeId = `${id}-visual-mode-unavailable`;
  return (
    <>
      {notice ? (
        <p id={noticeId} role="status" className="px-4 py-2 text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}
      <span id={htmlModeLabelId} className="sr-only">
        {toolbarLabels.htmlMode}
      </span>
      <Textarea
        id={`${id}-html`}
        aria-labelledby={labelId ? `${labelId} ${htmlModeLabelId}` : htmlModeLabelId}
        aria-describedby={notice ? [describedBy, noticeId].filter(Boolean).join(' ') : describedBy}
        aria-invalid={ariaInvalid || undefined}
        value={htmlDraft}
        readOnly={disabled}
        spellCheck={false}
        className="min-h-56 resize-y rounded-none border-0 bg-background px-4 py-3 font-mono text-sm leading-6 focus-visible:ring-0"
        onChange={(event) => {
          const nextDraft = event.currentTarget.value;
          if (preserveSource) {
            onChange(nextDraft);
            return;
          }
          const sanitizedDraft = sanitizeAndNormalizeHtml(nextDraft);
          setHtmlDraft(nextDraft);
          lastHtmlDraftEmission.current = sanitizedDraft;
          onChange(sanitizedDraft);
        }}
        onBlur={() => {
          if (disabled || preserveSource) return;
          const sanitizedDraft = sanitizeAndNormalizeHtml(htmlDraft);
          setHtmlDraft(sanitizedDraft);
          if (sanitizedDraft !== value) {
            onChange(sanitizedDraft);
          }
        }}
      />
    </>
  );
}
