import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  StudioConfirmDialog,
  StudioDestructiveActionDialog,
  StudioPersistentActionResult,
} from '@sva/studio-ui-react';
import { useState } from 'react';

import { t } from '../../i18n';
import { ConfirmDialog } from '../ConfirmDialog';
import { ModalDialog } from '../ModalDialog';
import { Sheet, SheetContent } from '../ui/sheet';
import type { ExampleProps } from './catalog';

const fixture = (key: string) => t(`uiPatterns.fixture.${key}`);

export function DialogsExample({ state }: ExampleProps) {
  const [sheet, setSheet] = useState(false);
  const [modal, setModal] = useState(false);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Dialog defaultOpen={state === 'open'}>
          <DialogTrigger asChild>
            <Button>{fixture('open')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{fixture('text')}</DialogTitle>
              <DialogDescription>{fixture('longText')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{fixture('close')}</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Button variant="secondary" onClick={() => setModal(true)}>
          ModalDialog
        </Button>
        <Button className="lg:hidden" variant="secondary" onClick={() => setSheet(true)}>
          Sheet
        </Button>
      </div>
      <p className="hidden text-sm text-muted-foreground lg:block">{fixture('narrowSheet')}</p>
      <ModalDialog
        open={modal}
        title={fixture('text')}
        description={fixture('longText')}
        onClose={() => setModal(false)}
      >
        <Button variant="secondary" onClick={() => setModal(false)}>
          {fixture('close')}
        </Button>
      </ModalDialog>
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent
          aria-label={fixture('tertiary')}
          description={fixture('longText')}
          closeLabel={fixture('close')}
          side="right"
        >
          <p className="p-4 pt-16">{fixture('longText')}</p>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function ConfirmationsExample({ state }: ExampleProps) {
  const [dialog, setDialog] = useState<'shared' | 'host' | 'destructive' | null>(
    state === 'destructive' ? 'destructive' : null
  );
  const [result, setResult] = useState(state === 'success');
  const [error, setError] = useState(state === 'error');
  const close = () => setDialog(null);
  const confirm = () => {
    close();
    setResult(true);
    setError(false);
  };
  const discardLabels = {
    title: fixture('discardTitle'),
    description: fixture('discardBody'),
    confirmLabel: fixture('discard'),
    cancelLabel: fixture('cancel'),
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setDialog('shared')}>
          {t('uiPatterns.confirmation.reviewSelection')}
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="secondary">AlertDialog</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{discardLabels.title}</AlertDialogTitle>
              <AlertDialogDescription>{discardLabels.description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{discardLabels.cancelLabel}</AlertDialogCancel>
              <AlertDialogAction onClick={confirm}>{discardLabels.confirmLabel}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Button variant="secondary" onClick={() => setDialog('host')}>
          ConfirmDialog
        </Button>
        <Button variant="destructive" onClick={() => setDialog('destructive')}>
          {fixture('destructive')}
        </Button>
      </div>
      <StudioConfirmDialog
        open={dialog === 'shared'}
        title={t('uiPatterns.confirmation.selectionTitle')}
        description={t('uiPatterns.confirmation.selectionDescription')}
        confirmLabel={fixture('selection')}
        confirmVariant="primary"
        cancelLabel={fixture('cancel')}
        onConfirm={confirm}
        onCancel={close}
      />
      <ConfirmDialog
        {...discardLabels}
        open={dialog === 'host'}
        onConfirm={confirm}
        onCancel={close}
      />
      <StudioDestructiveActionDialog
        open={dialog === 'destructive'}
        title={t('uiPatterns.confirmation.deleteTitle')}
        description={t('uiPatterns.confirmation.deleteDescription', { name: fixture('record1') })}
        confirmLabel={fixture('destructive')}
        cancelLabel={fixture('cancel')}
        onConfirm={confirm}
        onCancel={close}
        pendingLabel={fixture('loading')}
        errorMessage={error ? fixture('error') : undefined}
      />
      {error || result ? (
        <StudioPersistentActionResult
          kind={error ? 'error' : 'success'}
          title={fixture(error ? 'error' : 'done')}
          dismissLabel={fixture('close')}
          onDismiss={() => {
            setError(false);
            setResult(false);
          }}
        />
      ) : null}
    </div>
  );
}
