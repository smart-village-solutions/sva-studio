import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  StudioActionMenu,
  StudioDetailCard,
  StudioDetailPageTemplate,
  StudioDetailTabIcon,
  StudioDetailTabs,
  StudioDisclosure,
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
import { StudioSummaryCard } from '../StudioSummaryCard';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import type { ExampleProps } from './catalog';
import { ConfirmationsExample, DialogsExample } from './dialog-examples';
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
  const [disclosed, setDisclosed] = useState(false);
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
      <StudioDisclosure title={fixture('description')} open={disclosed} onOpenChange={setDisclosed}>
        <p>{fixture('longText')}</p>
      </StudioDisclosure>
      <StudioSummaryCard
        eyebrow={fixture('area')}
        value={8}
        description={fixture('tableCaption')}
      />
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
