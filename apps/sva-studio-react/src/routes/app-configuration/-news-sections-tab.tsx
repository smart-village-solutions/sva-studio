import React from 'react';
import { Badge, Button, StudioConfirmDialog, StudioNotice } from '@sva/studio-ui-react';
import { appConfigurationRegister, newsSections } from '@sva/sva-mainserver/app-configuration';
import type { AppVersionRange } from '@sva/sva-mainserver';
import { text } from './-module-page';
import { effectHelp, FormCard } from './-module-fields';
import type { NewsCategories } from './-news-categories';
import { loadedSections, sectionTitle, type Section } from './-news-draft';
import type { NewsTabProps } from './-news-form';
import { NewsSectionRow, type SectionFocus } from './-news-section';

let newSections = 0;
const newSection = (): Section => ({ uid: `new-${(newSections += 1)}`, origin: null });

/** Where the focus goes after the list changed; the row or the add button takes it. */
type Focus = { uid: string; target: SectionFocus } | 'add' | undefined;

/** Tab „Nachrichtenbereiche“ (decisions 4, 8 and 9; Figma frames 02 and 04). */
export function NewsSectionsTab({
  tab,
  selected,
  categories,
  open,
  onOpen,
}: {
  tab: NewsTabProps;
  selected: AppVersionRange;
  categories: NewsCategories;
  open: string | undefined;
  onOpen: (uid: string | undefined) => void;
}) {
  const { sections } = tab.draft;
  const loaded = loadedSections(tab.fields);
  const editable = tab.editableFor('newsSections');
  const unsupported = tab.fields.newsSections?.state === 'unsupported';
  const effect = tab.effectOf('newsSections');
  const [focus, setFocus] = React.useState<Focus>();
  const [moved, setMoved] = React.useState('');
  const [confirming, setConfirming] = React.useState(false);
  const addRef = React.useRef<HTMLButtonElement>(null);
  const categoriesRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => {
    if (focus !== 'add') return;
    addRef.current?.focus();
    setFocus(undefined);
  }, [focus]);

  const put = (next: Section[]) => tab.onChange({ sections: next });
  const add = () => {
    const section = newSection();
    put([...sections, section]);
    onOpen(section.uid);
    setFocus({ uid: section.uid, target: 'first' });
  };
  const move = (index: number, step: 1 | -1) => {
    const section = sections[index];
    const other = sections[index + step];
    if (!section || !other) return;
    const next = [...sections];
    next[index] = other;
    next[index + step] = section;
    put(next);
    setFocus({ uid: section.uid, target: step < 0 ? 'up' : 'down' });
    setMoved(
      text('news.sections.moved', {
        title: sectionTitle(section),
        position: index + step + 1,
        count: sections.length,
      })
    );
  };
  const remove = (index: number) => {
    const next = sections.filter((_, position) => position !== index);
    const neighbour = next[Math.min(index, next.length - 1)];
    put(next);
    onOpen(undefined);
    setFocus(neighbour ? { uid: neighbour.uid, target: 'header' } : 'add');
  };

  const growable = newsSections.isSizeAllowed(sections.length + 1, loaded.length);
  return (
    <FormCard title={text('news.sections.tab')} description={text('news.sections.description')}>
      <p role="status" className="sr-only">
        {moved}
      </p>
      {effect !== 'full' && (
        <p className="text-xs text-muted-foreground">
          {effectHelp(effect, appConfigurationRegister.newsSections.minAppVersion, [])}
        </p>
      )}
      {/* Always there, so the focus of „Erneut laden“ has a place while its notice goes away. */}
      <p
        ref={categoriesRef}
        role="status"
        tabIndex={-1}
        className={categories.notice ? 'text-sm text-muted-foreground' : 'sr-only'}
      >
        {categories.notice}
      </p>
      {categories.status === 'error' && (
        <StudioNotice
          tone="error"
          role="alert"
          title={text('news.categories.error')}
          actions={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                categories.retry();
                categoriesRef.current?.focus();
              }}
            >
              {text('news.categories.retry')}
            </Button>
          }
        >
          {text('news.categories.errorText')}
        </StudioNotice>
      )}
      {unsupported && (
        <div className="space-y-1">
          <Badge variant="secondary">{text('unsupported')}</Badge>
          <p className="text-sm text-muted-foreground">{text('unsupportedHelp')}</p>
        </div>
      )}
      {!unsupported && sections.length === 0 && (
        <p className="text-base text-muted-foreground">
          {text('news.sections.missing')}
          {editable && ` ${text('news.sections.missingAction')}`}
        </p>
      )}
      {sections.map((section, index) => (
        <NewsSectionRow
          key={section.uid}
          section={section}
          loaded={newsSections.loadedOf(section, loaded)}
          position={index + 1}
          count={sections.length}
          selected={selected}
          categories={categories}
          editable={editable}
          errors={tab.errors}
          open={open === section.uid}
          onOpenChange={(next) => onOpen(next ? section.uid : undefined)}
          focus={typeof focus === 'object' && focus.uid === section.uid ? focus.target : undefined}
          onFocused={() => setFocus(undefined)}
          onChange={(next) =>
            put(sections.map((other) => (other.uid === section.uid ? { ...other, ...next } : other)))
          }
          onMove={(step) => move(index, step)}
          onRemove={() => (sections.length === 1 ? setConfirming(true) : remove(index))}
        />
      ))}
      {editable && growable && (
        <Button ref={addRef} type="button" variant="secondary" onClick={add}>
          {text(sections.length ? 'news.sections.add' : 'news.sections.addFirst')}
        </Button>
      )}
      {editable && !growable && (
        <p className="text-sm text-muted-foreground">
          {text('news.sections.limitReached', { max: newsSections.maxSections })}
        </p>
      )}
      {tab.errors.newsSections && (
        <p role="alert" className="text-xs text-destructive">
          {tab.errors.newsSections}
        </p>
      )}
      {tab.differ('newsSections')}
      <StudioConfirmDialog
        open={confirming}
        title={text('news.sections.removeLastTitle')}
        description={text('news.sections.removeLastText')}
        confirmLabel={text('news.sections.remove')}
        cancelLabel={text('news.sections.cancel')}
        onConfirm={() => {
          setConfirming(false);
          remove(0);
        }}
        onCancel={() => setConfirming(false)}
      />
    </FormCard>
  );
}
