import type { ConstructionSiteMediaDraft } from './construction-sites.media.js';
import type { ConstructionSiteInput, ConstructionSiteSourcePreview } from './contract.js';
export type ConstructionSiteDraft = Omit<ConstructionSiteInput, 'mediaContents'> & {
  mediaContents: ConstructionSiteMediaDraft[];
};
export type ConstructionSiteFormProps = Readonly<{
  draft: ConstructionSiteDraft;
  sourcePreview?: ConstructionSiteSourcePreview;
  change: <K extends keyof ConstructionSiteDraft>(key: K, value: ConstructionSiteDraft[K]) => void;
  errors: readonly string[];
  categories: readonly { id: string; name: string }[];
  categoriesLoading?: boolean;
  categoryError?: boolean;
  canPublish: boolean;
  disabled: boolean;
  geometryDrawing?: boolean;
  onGeometryDrawingChange?: (drawing: boolean) => void;
}>;
export const constructionSiteFieldId = (path: string) => {
  if (path.startsWith('geometry')) return 'cs-geometry';
  if (!path.startsWith('mediaContents')) return `cs-${path.replace(/\./g, '-')}`;
  const url = /^mediaContents\.(\d+)\.sourceUrl\.url$/.exec(path);
  if (url) return `cs-mediaContents-${url[1]}-sourceUrl-url`;
  return 'cs-mediaContents-summary';
};
