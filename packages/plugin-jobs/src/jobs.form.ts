import type { JobMediaDraft } from './jobs.media.js';
import type { JobInput } from './contract.js';
export type JobDraft = Omit<JobInput, 'mediaContents'> & { mediaContents: JobMediaDraft[] };
export type JobFormProps = Readonly<{
  draft: JobDraft;
  change: <K extends keyof JobDraft>(key: K, value: JobDraft[K]) => void;
  errors: readonly string[];
  categories: readonly { id: string; name: string }[];
  categoriesLoading?: boolean;
  categoryError?: boolean;
  canPublish: boolean;
  disabled: boolean;
}>;
export const jobFieldId = (path: string) => {
  if (!path.startsWith('mediaContents')) return `job-${path.replace(/\./g, '-')}`;
  const url = /^mediaContents\.(\d+)\.sourceUrl\.url$/.exec(path);
  if (url) return `job-mediaContents-${url[1]}-sourceUrl-url`;
  return 'job-mediaContents-summary';
};
