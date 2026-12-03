import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@sva/studio-ui-react';
import type { fieldHelpDe } from './field-help.translations.de.js';

export type SsfHint = keyof typeof fieldHelpDe.hints;
type Detail = keyof typeof fieldHelpDe.details;
const titles = {
  passphrase: 'v2.recording.passphraseFileEnabled',
  legal: 'v2.legalTexts.title',
  idCheck: 'v2.recording.idCheck',
  verificationRequired: 'v2.recording.verificationRequired',
  recoveryMode: 'v2.recording.recoveryMode',
  signature: 'v2.recording.signature',
  inheritance: 'fields.inherit',
  scope: 'v2.template',
  keyVersions: 'keys.version',
  transfer: 'transfer.selectedGroups',
} satisfies Record<Detail, string>;

function hasDetail(hint: SsfHint): hint is Extract<SsfHint, Detail> {
  return hint in titles;
}

export function SsfFieldHelp({ hint }: { hint: SsfHint }) {
  const pt = usePluginTranslation('ssf');
  const summary = pt(`fieldHelp.hints.${hint}`);
  return (
    <>
      {summary}
      {hasDetail(hint) && (
        <>
          {' '}
          <SsfHelpDialog topic={hint} />
        </>
      )}
    </>
  );
}

export function SsfHelpDialog({ topic }: { topic: Detail }) {
  const pt = usePluginTranslation('ssf');
  const title = pt(titles[topic]);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="tertiary"
          className="align-middle p-0"
          aria-label={pt('fieldHelp.open', { topic: title })}
        >
          <span
            aria-hidden="true"
            className="inline-flex size-4 items-center justify-center rounded-full border border-current text-xs font-semibold"
          >
            ?
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md space-y-4">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {pt(`fieldHelp.details.${topic}`)}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              {pt('fieldHelp.close')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
