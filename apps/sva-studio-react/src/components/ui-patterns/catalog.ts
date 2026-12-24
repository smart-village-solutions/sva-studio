import type { routePaths } from '@sva/routing';
import type * as SharedUi from '@sva/studio-ui-react';

export const patternsPath: typeof routePaths.ui.uiPatterns = '/ui-patterns';

export const groups = [
  'foundations',
  'actions',
  'forms',
  'tables',
  'feedback',
  'editors',
  'workflows',
] as const;

export type PatternGroup = (typeof groups)[number];
export type PatternState =
  | 'default'
  | 'disabled'
  | 'loading'
  | 'empty'
  | 'error'
  | 'success'
  | 'readonly'
  | 'selected'
  | 'destructive'
  | 'dirty'
  | 'open'
  | 'warning'
  | 'no-results';
export type ExampleProps = Readonly<{ id: string; state: PatternState }>;

const hostSources = {
  AppBreadcrumbs: 'AppBreadcrumbs.tsx',
  AppShell: 'AppShell.tsx',
  Collapsible: 'ui/collapsible.tsx',
  ConfirmDialog: 'ConfirmDialog.tsx',
  HostSearchableSelect: 'ui/searchable-select.tsx',
  Label: 'ui/label.tsx',
  ModalDialog: 'ModalDialog.tsx',
  Sheet: 'ui/sheet.tsx',
  StudioFilterSurface: 'StudioFilterSurface.tsx',
  StudioSummaryCard: 'StudioSummaryCard.tsx',
  StudioTableSurface: 'StudioTableSurface.tsx',
} as const;

type Pattern = Readonly<{
  id: string;
  group: PatternGroup;
  family: 'primitive' | 'layout' | 'specialized' | 'news';
  shared?: readonly (keyof typeof SharedUi)[];
  host?: readonly (keyof typeof hostSources)[];
  states?: readonly PatternState[];
  related?: readonly string[];
  figma?: string;
}>;

export const patterns: readonly Pattern[] = [
  { id: 'tokens', group: 'foundations', family: 'primitive' },
  {
    id: 'button',
    group: 'actions',
    family: 'primitive',
    shared: ['Button', 'TablerIcon'],
    states: ['disabled', 'loading'],
    figma: '23-29470',
  },
  {
    id: 'menu',
    group: 'actions',
    family: 'layout',
    shared: ['StudioActionMenu'],
    states: ['disabled'],
    figma: '148-3546',
  },
  {
    id: 'navigation',
    group: 'actions',
    family: 'layout',
    host: ['AppBreadcrumbs', 'Collapsible'],
    shared: [
      'Tabs',
      'TabsList',
      'TabsTrigger',
      'TabsContent',
      'StudioDetailTabs',
      'StudioDetailTabIcon',
    ],
  },
  {
    id: 'input',
    group: 'forms',
    family: 'primitive',
    host: ['Label'],
    shared: [
      'Input',
      'Textarea',
      'StudioField',
      'StudioFieldGroup',
      'StudioFormSummary',
      'StudioFormSummaryErrors',
    ],
    states: ['disabled', 'readonly', 'error'],
    figma: '23-32345',
  },
  {
    id: 'repeatable-fields',
    group: 'forms',
    family: 'primitive',
    shared: ['Button', 'Input', 'StudioField', 'StudioFieldGroup'],
    states: ['empty'],
    related: ['input'],
  },
  {
    id: 'choices',
    group: 'forms',
    family: 'primitive',
    shared: ['Checkbox', 'StudioSwitch', 'Radio'],
    states: ['disabled', 'selected'],
  },
  {
    id: 'select',
    group: 'forms',
    family: 'primitive',
    shared: [
      'Select',
      'StudioSelectLabelsProvider',
      'SearchableSelect',
      'SearchableSelectOptionList',
    ],
    host: ['HostSearchableSelect'],
    states: ['disabled', 'error', 'selected', 'no-results'],
    figma: '147-3558',
  },
  {
    id: 'multi-select',
    group: 'forms',
    family: 'primitive',
    shared: ['SearchableMultiSelect'],
    states: ['disabled', 'error', 'loading', 'selected', 'no-results'],
  },
  {
    id: 'date-time',
    group: 'forms',
    family: 'primitive',
    shared: [
      'Calendar',
      'DatePicker',
      'DateInput',
      'FormDateInput',
      'TimeInput',
      'LocalDateTimeInput',
      'InstantInput',
    ],
    states: ['disabled', 'error', 'readonly', 'selected'],
    figma: '113-700',
  },
  {
    id: 'icon-picker',
    group: 'forms',
    family: 'specialized',
    shared: ['IconPicker'],
    states: ['empty', 'selected', 'disabled', 'readonly', 'error'],
    figma: '262-5037',
  },
  {
    id: 'table',
    group: 'tables',
    family: 'layout',
    shared: ['StudioDataTable', 'StudioPagination', 'StudioTableQueryProvider'],
    host: ['StudioTableSurface', 'StudioFilterSurface'],
    related: ['select', 'page-layout', 'table-cells'],
    states: ['loading', 'empty', 'error', 'selected'],
    figma: '119-581',
  },
  {
    id: 'table-cells',
    group: 'tables',
    family: 'layout',
    shared: ['StudioStatusBadge', 'StudioTableActionButton', 'StudioTableValueAction'],
    states: ['disabled'],
  },
  {
    id: 'page-layout',
    group: 'tables',
    family: 'layout',
    shared: [
      'StudioPageHeader',
      'StudioPageTitle',
      'StudioPageTitleAccessoryProvider',
      'StudioOverviewPageTemplate',
      'StudioListPageTemplate',
    ],
    host: ['AppShell'],
    related: ['table', 'detail-layout'],
  },
  {
    id: 'detail-layout',
    group: 'tables',
    family: 'layout',
    shared: [
      'StudioDetailPageTemplate',
      'StudioResourceHeader',
      'StudioSection',
      'StudioEditSurface',
      'StudioInsetPanel',
      'StudioFormActionBar',
    ],
  },
  {
    id: 'cards',
    group: 'tables',
    family: 'layout',
    shared: [
      'Card',
      'CardHeader',
      'CardTitle',
      'CardDescription',
      'CardContent',
      'CardFooter',
      'StudioDetailCard',
    ],
    host: ['StudioSummaryCard'],
  },
  {
    id: 'dialogs',
    group: 'feedback',
    family: 'layout',
    shared: [
      'Dialog',
      'DialogClose',
      'DialogContent',
      'DialogDescription',
      'DialogFooter',
      'DialogHeader',
      'DialogOverlay',
      'DialogPortal',
      'DialogTitle',
      'DialogTrigger',
    ],
    host: ['Sheet', 'ModalDialog'],
    states: ['open'],
  },
  {
    id: 'confirmations',
    group: 'feedback',
    family: 'layout',
    shared: [
      'AlertDialog',
      'AlertDialogAction',
      'AlertDialogCancel',
      'AlertDialogContent',
      'AlertDialogDescription',
      'AlertDialogFooter',
      'AlertDialogHeader',
      'AlertDialogOverlay',
      'AlertDialogPortal',
      'AlertDialogTitle',
      'AlertDialogTrigger',
      'StudioConfirmDialog',
      'StudioDestructiveActionDialog',
      'StudioPersistentActionResult',
    ],
    host: ['ConfirmDialog'],
    states: ['destructive', 'error', 'success'],
  },
  {
    id: 'notices',
    group: 'feedback',
    family: 'layout',
    shared: ['Alert', 'AlertTitle', 'AlertDescription', 'Badge', 'StudioNotice'],
    states: ['success', 'warning', 'error'],
  },
  {
    id: 'states',
    group: 'feedback',
    family: 'layout',
    shared: ['StudioStateBlock', 'StudioLoadingState', 'StudioEmptyState', 'StudioErrorState'],
    states: ['loading', 'empty', 'error'],
  },
  {
    id: 'save',
    group: 'feedback',
    family: 'layout',
    shared: ['StudioSaveButton', 'StudioPersistentFormError'],
    states: ['dirty', 'loading', 'success', 'error'],
  },
  {
    id: 'technical-status',
    group: 'feedback',
    family: 'specialized',
    shared: [
      'StudioTechnicalStatusPanel',
      'StudioJobSummaryCard',
      'MainserverPrincipalControl',
      'MainserverDeviationSummary',
    ],
    states: ['loading', 'success', 'warning', 'error'],
  },
  {
    id: 'rich-text',
    group: 'editors',
    family: 'specialized',
    shared: ['RichTextHtmlEditor'],
    states: ['readonly', 'disabled'],
  },
  {
    id: 'media',
    group: 'editors',
    family: 'specialized',
    related: ['image-focus', 'dialogs'],
    shared: [
      'StudioMediaPickerOverlay',
      'ContentMediaPickerOverlay',
      'MediaReferenceField',
      'ContentMediaUsageBlock',
      'StudioMediaReferenceRetryAction',
      'MediaIntakePanel',
    ],
    states: ['empty', 'open', 'loading', 'error', 'selected'],
    figma: '115-4451',
  },
  {
    id: 'image-focus',
    group: 'editors',
    family: 'specialized',
    shared: ['StudioMediaImageFocus', 'StudioMediaImageExamples', 'StudioMediaImagePreview'],
  },
  { id: 'map', group: 'editors', family: 'specialized', shared: ['StudioMapStyleControl'] },
  {
    id: 'ownership',
    group: 'editors',
    family: 'specialized',
    shared: [
      'ContentOwnershipPanel',
      'ContentOwnershipPanelSlot',
      'ContentOwnershipSlotsProvider',
      'ContentOwnershipDialog',
    ],
    states: ['error', 'success'],
  },
  {
    id: 'history',
    group: 'editors',
    family: 'specialized',
    shared: ['StudioContentHistory'],
    states: ['empty', 'loading', 'error'],
  },
  {
    id: 'news-draft',
    group: 'workflows',
    family: 'news',
    related: ['table', 'detail-layout', 'save'],
    shared: ['StudioEditorLeaveGuardProvider'],
    states: ['loading', 'empty', 'error', 'dirty'],
    figma: '644-602',
  },
];

export const statesFor = (pattern: Pattern): readonly PatternState[] => [
  'default',
  ...(pattern.states ?? []),
];

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

export const matchesPattern = (pattern: Pattern, query: string, title: string) => {
  const searchable = normalize(
    [title, pattern.id, ...(pattern.shared ?? []), ...(pattern.host ?? [])].join(' ')
  );
  return normalize(query.trim())
    .split(/\s+/)
    .every((word) => searchable.includes(word));
};

export const patternsFigmaUrl =
  'https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio';
const repository = 'https://github.com/smart-village-solutions/sva-studio';
export const patternsDocumentationUrl = `${repository}/blob/main/docs/development/README.md#klickbare-studio-muster`;
export const patternHostSource = (name: keyof typeof hostSources) =>
  `${repository}/blob/main/apps/sva-studio-react/src/components/${hostSources[name]}`;

export const pluginReferenceUrl = (plugin: {
  sourceType: string;
  sourceRef: string;
  releaseRepository?: string;
}) =>
  plugin.sourceType === 'workspace'
    ? `${repository}/tree/main/${plugin.sourceRef}`
    : `https://github.com/${plugin.releaseRepository}`;

type PluginPatternSource = Readonly<{ plugin: string; file: string }>;

export const pluginPatternCandidates: readonly Readonly<{
  id: string;
  sources: readonly PluginPatternSource[];
  example?: string;
}>[] = [
  {
    id: 'repeatableFields',
    example: 'repeatable-fields',
    sources: [
      { plugin: 'events', file: 'events.detail-content-repeater-sections.tsx' },
      { plugin: 'poi', file: 'poi.detail-links-tab.tsx' },
      { plugin: 'generic-items', file: 'generic-items.content-links-media.tsx' },
    ],
  },
  {
    id: 'reorderRows',
    example: 'repeatable-fields',
    sources: [
      { plugin: 'surveys', file: 'surveys.question-option-item.parts.tsx' },
      { plugin: 'tours', file: 'tour-station-rows.tsx' },
    ],
  },
  {
    id: 'openingHours',
    sources: [
      { plugin: 'poi', file: 'poi.detail-opening-hours-tab.tsx' },
      { plugin: 'generic-items', file: 'generic-items.content-schedule-openinghours.tsx' },
    ],
  },
  {
    id: 'location',
    sources: [
      { plugin: 'poi', file: 'poi.detail-location-section.tsx' },
      { plugin: 'events', file: 'events.detail-content-location-sections.tsx' },
      { plugin: 'generic-items', file: 'generic-items.geo-location-fields.tsx' },
    ],
  },
  {
    id: 'fileImport',
    sources: [
      { plugin: 'tours', file: 'tour-route-fields.tsx' },
      { plugin: 'waste-management', file: 'waste-management.tools.import-section.tsx' },
    ],
  },
];

export const pluginDomainReferences = [
  { plugin: 'search', file: 'search-results.tsx' },
  { plugin: 'app-translations', file: 'catalog.page.releases.tsx' },
] as const;

export const pluginPatternSourceUrl = ({ plugin, file }: PluginPatternSource) =>
  `${repository}/blob/main/packages/plugin-${plugin}/src/${file}`;
