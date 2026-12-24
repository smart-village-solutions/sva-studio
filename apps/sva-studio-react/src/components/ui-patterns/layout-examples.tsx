import {
  Alert,
  AlertDescription,
  AlertTitle,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  StudioActionMenu,
  StudioConfirmDialog,
  StudioDestructiveActionDialog,
  StudioDetailCard,
  StudioDetailPageTemplate,
  StudioDetailTabIcon,
  StudioDetailTabs,
  StudioEditSurface,
  StudioEmptyState,
  StudioErrorState,
  StudioField,
  StudioFormActionBar,
  StudioInsetPanel,
  StudioListPageTemplate,
  StudioLoadingState,
  StudioNotice,
  StudioOverviewPageTemplate,
  StudioPageHeader,
  StudioPageTitleAccessoryProvider,
  StudioPersistentActionResult,
  StudioPersistentFormError,
  StudioResourceHeader,
  StudioSaveButton,
  StudioSection,
  StudioStateBlock,
  StudioStatusBadge,
  StudioTableActionButton,
  StudioTableValueAction,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TablerIcon,
  useStudioSaveFeedback,
} from '@sva/studio-ui-react';
import { useState, type ComponentType } from 'react';

import { t } from '../../i18n';
import { AppBreadcrumbs } from '../AppBreadcrumbs';
import { ConfirmDialog } from '../ConfirmDialog';
import { ModalDialog } from '../ModalDialog';
import { StudioSummaryCard } from '../StudioSummaryCard';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import { Sheet, SheetContent } from '../ui/sheet';
import type { ExampleProps } from './catalog';
import { demoRecords, ExampleTable, initialDemoListContext } from './example-table';
import { demoSaveLabels } from './news-example';

const fixture = (key: string) => t(`uiPatterns.fixture.${key}`);

function MenuExample({ state }: ExampleProps) {
  const [result, setResult] = useState('');
  return (
    <>
      <StudioActionMenu
        items={[
          {
            id: 'preview',
            label: fixture('preview'),
            onSelect: () => setResult(fixture('preview')),
          },
          {
            id: 'edit',
            label: fixture('edit'),
            disabled: state === 'disabled',
            onSelect: () => setResult(fixture('edit')),
          },
          {
            id: 'delete',
            label: fixture('destructive'),
            variant: 'destructive',
            onSelect: () => setResult(fixture('destructive')),
          },
        ]}
      />
      {result ? (
        <p className="mt-3 text-sm" role="status">
          {result}
        </p>
      ) : null}
    </>
  );
}

function NavigationExample() {
  const sections = ['content', 'settings'] as const;
  return (
    <div className="space-y-5">
      <AppBreadcrumbs pathname="/ui-patterns" />
      <Tabs defaultValue="content">
        <TabsList aria-label={fixture('context')}>
          {sections.map((key) => (
            <TabsTrigger key={key} value={key}>
              {fixture(key)}
            </TabsTrigger>
          ))}
        </TabsList>
        {sections.map((key) => (
          <TabsContent key={key} value={key} className="p-3">
            {fixture(key)}
          </TabsContent>
        ))}
      </Tabs>
      <StudioDetailTabs
        ariaLabel={fixture('content')}
        tabs={sections.map((id) => ({
          id,
          label: fixture(id),
          icon: id,
          panel: <p>{fixture('longText')}</p>,
        }))}
      />
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="secondary">
            <StudioDetailTabIcon name="basis" />
            {fixture('tertiary')}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3">{fixture('longText')}</CollapsibleContent>
      </Collapsible>
    </div>
  );
}

function TableExample({ state }: ExampleProps) {
  const [list, setList] = useState(initialDemoListContext);
  const [tableState, setTableState] = useState(state);
  const [opened, setOpened] = useState('');
  return (
    <div className="space-y-3">
      <ExampleTable
        records={demoRecords()}
        list={list}
        onListChange={setList}
        state={tableState}
        onOpen={(row) => setOpened(row.title)}
        onRecover={() => setTableState('default')}
      />
      {opened ? <StudioNotice tone="info" title={opened} role="status" /> : null}
    </div>
  );
}

function TableCellsExample({ state }: ExampleProps) {
  const [result, setResult] = useState('');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <StudioStatusBadge tone="neutral">{fixture('draft')}</StudioStatusBadge>
        <StudioStatusBadge tone="success">{fixture('published')}</StudioStatusBadge>
        <StudioStatusBadge tone="warning">{t('uiPatterns.states.warning')}</StudioStatusBadge>
        <StudioStatusBadge tone="danger">{t('uiPatterns.states.error')}</StudioStatusBadge>
        <StudioTableActionButton
          label={fixture('edit')}
          icon={<TablerIcon name="edit" size={18} />}
          disabled={state === 'disabled'}
          onClick={() => setResult(fixture('edit'))}
        />
        <StudioTableValueAction
          emphasis="primary"
          disabled={state === 'disabled'}
          onClick={() => setResult(fixture('text'))}
        >
          {fixture('text')}
        </StudioTableValueAction>
      </div>
      {result ? <p role="status">{result}</p> : null}
    </div>
  );
}

function PageLayoutExample() {
  const [result, setResult] = useState(false);
  return (
    <StudioPageTitleAccessoryProvider
      accessory={<Badge variant="outline">{fixture('draft')}</Badge>}
    >
      <div className="space-y-6">
        <StudioOverviewPageTemplate
          titleAs="h3"
          title={t('uiPatterns.overview')}
          description={fixture('longText')}
          primaryAction={
            <Button variant="secondary" onClick={() => setResult(!result)}>
              {fixture('preview')}
            </Button>
          }
        >
          {result ? <StudioNotice tone="info" title={fixture('preview')} /> : null}
        </StudioOverviewPageTemplate>
        <StudioListPageTemplate
          titleAs="h3"
          title={fixture('tableCaption')}
          tabs={['content', 'history'].map((id) => ({
            id,
            label: fixture(id),
            content: <p>{fixture('longText')}</p>,
          }))}
        />
      </div>
    </StudioPageTitleAccessoryProvider>
  );
}

function DetailLayoutExample() {
  const [saved, setSaved] = useState(false);
  return (
    <StudioDetailPageTemplate title={fixture('edit')} titleAs="h3">
      <StudioResourceHeader
        titleAs="h4"
        title={fixture('text')}
        description={fixture('longText')}
        status={<Badge variant="secondary">{fixture('draft')}</Badge>}
        metadata={[{ id: 'area', label: fixture('area'), value: fixture('option3') }]}
      />
      <StudioInsetPanel>
        <StudioSection title={fixture('content')} titleAs="h4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setSaved(true);
            }}
          >
            <StudioEditSurface
              footer={
                <StudioFormActionBar>
                  <Button type="submit">{fixture('primary')}</Button>
                </StudioFormActionBar>
              }
            >
              <StudioField id="pattern-detail-layout-title" label={fixture('title')}>
                <Input
                  id="pattern-detail-layout-title"
                  defaultValue={fixture('text')}
                  onChange={() => setSaved(false)}
                />
              </StudioField>
              {saved ? <StudioNotice tone="success" title={fixture('saved')} /> : null}
            </StudioEditSurface>
          </form>
        </StudioSection>
      </StudioInsetPanel>
    </StudioDetailPageTemplate>
  );
}

function CardsExample() {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="grid gap-3 @min-[640px]:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{fixture('text')}</CardTitle>
          <CardDescription>{fixture('description')}</CardDescription>
        </CardHeader>
        {expanded ? <CardContent>{fixture('longText')}</CardContent> : null}
        <CardFooter>
          <Button
            variant="secondary"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {fixture('tertiary')}
          </Button>
        </CardFooter>
      </Card>
      <StudioDetailCard title={fixture('settings')} description={fixture('description')}>
        <p>{fixture('longText')}</p>
      </StudioDetailCard>
      <StudioSummaryCard
        eyebrow={fixture('area')}
        value={8}
        description={fixture('tableCaption')}
      />
    </div>
  );
}

function DialogsExample({ state }: ExampleProps) {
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

function ConfirmationsExample({ state }: ExampleProps) {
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

function NoticesExample({ state }: ExampleProps) {
  const tone = state === 'success' || state === 'warning' || state === 'error' ? state : 'info';
  return (
    <div className="space-y-3">
      <StudioNotice tone={tone} title={t(`uiPatterns.states.${state}`)}>
        {fixture('longText')}
      </StudioNotice>
      <Alert className={state === 'error' ? 'border-destructive text-destructive' : undefined}>
        <AlertTitle aria-level={3}>{fixture('description')}</AlertTitle>
        <AlertDescription>{fixture('longText')}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap gap-2">
        {(['default', 'secondary', 'outline', 'destructive'] as const).map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function StateBlocksExample({ state }: ExampleProps) {
  const [recovered, setRecovered] = useState(false);
  if (state === 'loading') return <StudioLoadingState>{fixture('loading')}</StudioLoadingState>;
  if (state === 'empty') return <StudioEmptyState>{fixture('noRows')}</StudioEmptyState>;
  if (state === 'error' && !recovered)
    return (
      <StudioErrorState>
        {fixture('error')}{' '}
        <Button variant="secondary" onClick={() => setRecovered(true)}>
          {fixture('retry')}
        </Button>
      </StudioErrorState>
    );
  return (
    <StudioStateBlock
      title={fixture('tableCaption')}
      description={fixture(recovered ? 'done' : 'longText')}
    />
  );
}

function SaveExample({ state }: ExampleProps) {
  const feedback = useStudioSaveFeedback(state === 'success');
  const [simulated, setSimulated] = useState(true);
  const clearAndSave = () => {
    setSimulated(false);
    feedback.showSaved();
  };
  return (
    <div className="space-y-3">
      <StudioPageHeader title={fixture('edit')} titleAs="h3" description={fixture('help')} />
      {state === 'dirty' ? <StudioNotice tone="warning" title={fixture('discardTitle')} /> : null}
      {state === 'error' && simulated ? (
        <StudioPersistentFormError
          message={fixture('error')}
          retryLabel={fixture('retry')}
          onRetry={clearAndSave}
        />
      ) : null}
      <StudioSaveButton
        status={state === 'loading' && simulated ? 'saving' : feedback.status}
        labels={demoSaveLabels()}
        onClick={clearAndSave}
      />
    </div>
  );
}

const examples: Readonly<Record<string, ComponentType<ExampleProps>>> = {
  menu: MenuExample,
  navigation: NavigationExample,
  table: TableExample,
  'table-cells': TableCellsExample,
  'page-layout': PageLayoutExample,
  'detail-layout': DetailLayoutExample,
  cards: CardsExample,
  dialogs: DialogsExample,
  confirmations: ConfirmationsExample,
  notices: NoticesExample,
  states: StateBlocksExample,
  save: SaveExample,
};

export default function LayoutExamples(props: ExampleProps) {
  const Example = examples[props.id];
  return <Example {...props} />;
}
