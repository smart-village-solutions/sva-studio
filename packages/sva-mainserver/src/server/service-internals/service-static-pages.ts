import { createHash } from 'node:crypto';
import { compareUtf16CodeUnits } from '@sva/core';
import { sanitizeStaticPageHtml } from '@sva/core/rich-text-html';
import { normalizeStaticPageHtmlAttribute } from '@sva/core/rich-text-html-policy';
import { Parser } from 'htmlparser2';
import { z } from 'zod';
import type { SvaMainserverConnectionInput, SvaMainserverInstanceConfig } from '../../types.js';
import type { createServiceContext } from './service-context.js';

const idSchema = z
  .union([z.string(), z.int().positive()])
  .transform(String)
  .pipe(z.string().regex(/^[1-9]\d*$/));
const metadataSchema = z.object({
  id: idSchema,
  name: z.string().min(1),
  version: z
    .string()
    .nullable()
    .transform((value) => value || null),
  updatedAt: z.string().nullable(),
  createdAt: z.string().nullable(),
});
const htmlSchema = metadataSchema.extend({ content: z.string().nullable() });
const nameSchema = z
  .string()
  .max(255)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);
const contentSchema = z.string().max(65_535);
const fingerprintSchema = z.string().regex(/^[a-f0-9]{64}$/);
const baseCommand = { id: idSchema, baseline: fingerprintSchema };
export const staticPageCommandSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('create'),
    name: nameSchema,
    version: z
      .string()
      .max(60)
      .regex(/^\d{1,15}(?:\.\d{1,15}){0,2}$/)
      .regex(/[1-9]/)
      .nullable(),
    content: contentSchema,
  }),
  z.strictObject({ action: z.literal('update'), ...baseCommand, content: contentSchema }),
  z.strictObject({ action: z.literal('delete'), ...baseCommand }),
]);

type Command = z.input<typeof staticPageCommandSchema>;
type Metadata = z.output<typeof metadataSchema>;
type Html = z.output<typeof htmlSchema>;
type Detail = Metadata & {
  content: string;
  fingerprint: string;
  canCopySource: boolean;
};
type Outcome =
  | { status: 'saved'; page: Detail }
  | { status: 'deleted'; id: string }
  | { status: 'conflict' | 'missing' | 'unsupported' | 'unconfirmed' };

const fields = 'id name version updatedAt createdAt';
const listDocument = `query StudioStaticPageList { publicHtmlFiles { ${fields} } }`;
const detailDocument = `query StudioStaticPageDetail { publicHtmlFiles { ${fields} content } }`;
const writeDocument = `
  mutation StudioStaticPageWrite($id: ID, $name: String!, $version: String, $content: String!) {
    createOrUpdateStaticContent(id: $id, name: $name, version: $version, content: $content, dataType: "html") {
      id
    }
  }
`;
const deleteDocument = `
  mutation StudioStaticPageDelete($id: ID!) {
    destroyRecord(id: $id, recordType: "StaticContent") { id statusCode }
  }
`;
const listResponse = z.object({ publicHtmlFiles: z.array(metadataSchema) });
const detailResponse = z.object({ publicHtmlFiles: z.array(htmlSchema) });
const writeResponse = z.object({ createOrUpdateStaticContent: z.object({ id: idSchema }) });
const deleteResponse = z.object({
  destroyRecord: z.object({ id: idSchema, statusCode: z.literal(200) }),
});

const sameName = (left: string, right: string) => left.toLowerCase() === right.toLowerCase();

const comparableVersion = (version: string | null) =>
  version === null
    ? null
    : version
        .split('.')
        .map((part) => part.replace(/^0+(?=\d)/, ''))
        .join('.')
        .replace(/(?:\.0)+$/, '');

const fingerprint = (page: Html) =>
  createHash('sha256')
    .update(JSON.stringify([page.id, page.name, page.version, page.updatedAt, page.content]))
    .digest('hex');

const comparableHtml = (source: string) => {
  const tokens: string[][] = [];
  let text = '';
  const flushText = () => {
    if (!text) return;
    tokens.push(['text', text]);
    text = '';
  };
  const record = (...token: string[]) => {
    flushText();
    tokens.push(token);
  };
  new Parser({
    onopentag(name, attributes) {
      const comparable = { ...attributes };
      if (comparable.style) {
        comparable.style =
          normalizeStaticPageHtmlAttribute('style', comparable.style) ?? comparable.style;
      }
      if (name === 'a' && comparable.target === '_blank') {
        const rel = (comparable.rel ?? '').trim().toLowerCase().split(/\s+/u);
        // The sanitizer supplies both protections for links that open a tab.
        if (rel.every((value) => ['', 'noopener', 'noreferrer'].includes(value))) {
          comparable.rel = 'noopener noreferrer';
        }
      }
      const sortedAttributes = Object.entries(comparable).sort((left, right) =>
        compareUtf16CodeUnits(left.join(','), right.join(','))
      );
      record('open', name, ...sortedAttributes.flat());
    },
    ontext(value) {
      text += value;
    },
    onclosetag(name) {
      record('close', name);
    },
    oncomment(value) {
      record('comment', value);
    },
    onprocessinginstruction(name, value) {
      record('instruction', name, value);
    },
  }).end(source);
  flushText();
  return JSON.stringify(tokens);
};

const preservesHtml = (source: string, safe: string) =>
  safe === source || comparableHtml(source) === comparableHtml(safe);

const present = (page: Html): Detail => {
  const { content, ...metadata } = page;
  const source = content ?? '';
  return {
    ...metadata,
    content: source,
    fingerprint: fingerprint(page),
    canCopySource:
      nameSchema.safeParse(page.name).success &&
      preservesHtml(source, sanitizeStaticPageHtml(source)),
  };
};

type Context = Pick<
  ReturnType<typeof createServiceContext>,
  'executeGraphqlWithConfig' | 'loadValidatedInstanceConfig'
>;
type Connection = SvaMainserverConnectionInput & { staticPageConfig?: SvaMainserverInstanceConfig };

export const createStaticPageService = (context: Context) => {
  const configFor = (input: Connection) =>
    input.staticPageConfig ?? context.loadValidatedInstanceConfig(input, 'load_instance_config');
  const readAll = async (input: Connection, config: Awaited<ReturnType<typeof configFor>>) =>
    detailResponse.parse(
      await context.executeGraphqlWithConfig<unknown>(
        { ...input, document: detailDocument, operationName: 'StudioStaticPageDetail' },
        config
      )
    ).publicHtmlFiles;
  const listAll = async (input: Connection, config: Awaited<ReturnType<typeof configFor>>) =>
    listResponse.parse(
      await context.executeGraphqlWithConfig<unknown>(
        { ...input, document: listDocument, operationName: 'StudioStaticPageList' },
        config
      )
    ).publicHtmlFiles;

  return {
    listStaticPages: async (input: Connection) => listAll(input, await configFor(input)),
    getStaticPage: async (input: Connection, id: string) => {
      const expectedId = idSchema.parse(id);
      const current = (await readAll(input, await configFor(input))).find(
        (page) => page.id === expectedId
      );
      return current ? present(current) : null;
    },
    mutateStaticPage: async (input: Connection, command: Command): Promise<Outcome> => {
      const parsed = staticPageCommandSchema.parse(command);
      const config = await configFor(input);
      if (parsed.action === 'create') {
        const pages = await listAll(input, config);
        if (
          pages.some(
            (page) =>
              sameName(page.name, parsed.name) &&
              comparableVersion(page.version) === comparableVersion(parsed.version)
          )
        )
          return { status: 'conflict' };
        return write(context, readAll, input, config, parsed, undefined);
      }

      const current = (await readAll(input, config)).find((page) => page.id === parsed.id);
      if (!current) return { status: 'missing' };
      if (fingerprint(current) !== parsed.baseline) return { status: 'conflict' };
      if (parsed.action === 'delete') return remove(context, listAll, input, config, current.id);
      return write(
        context,
        readAll,
        input,
        config,
        { ...current, content: parsed.content },
        current.id
      );
    },
  };
};

async function write(
  context: Context,
  readAll: (input: Connection, config: SvaMainserverInstanceConfig) => Promise<Html[]>,
  input: Connection,
  config: SvaMainserverInstanceConfig,
  target: Pick<Html, 'name' | 'version'> & { content: string },
  id: string | undefined
): Promise<Outcome> {
  const content = sanitizeStaticPageHtml(target.content);
  if (!preservesHtml(target.content, content)) return { status: 'unsupported' };
  let responseId = id;
  let acknowledged = false;
  try {
    const response = writeResponse.parse(
      await context.executeGraphqlWithConfig<unknown>(
        {
          ...input,
          document: writeDocument,
          operationName: 'StudioStaticPageWrite',
          allowRetry: false,
          variables: { id, name: target.name, version: target.version, content },
        },
        config
      )
    );
    responseId = response.createOrUpdateStaticContent.id;
    acknowledged = id === undefined || responseId === id;
  } catch {
    // The response can fail after commit. The independent read must still run.
  }

  try {
    const matching = (await readAll(input, config)).find((page) => page.id === responseId);
    if (
      acknowledged &&
      matching?.name === target.name &&
      matching.version === target.version &&
      matching.content === content
    )
      return { status: 'saved', page: present(matching) };
  } catch {
    // An unavailable or malformed readback cannot establish the outcome.
  }
  return { status: 'unconfirmed' };
}

async function remove(
  context: Context,
  listAll: (input: Connection, config: SvaMainserverInstanceConfig) => Promise<Metadata[]>,
  input: Connection,
  config: SvaMainserverInstanceConfig,
  id: string
): Promise<Outcome> {
  let acknowledged = false;
  try {
    const response = deleteResponse.parse(
      await context.executeGraphqlWithConfig<unknown>(
        {
          ...input,
          document: deleteDocument,
          operationName: 'StudioStaticPageDelete',
          allowRetry: false,
          variables: { id },
        },
        config
      )
    );
    acknowledged = response.destroyRecord.id === id;
  } catch {
    // A transport error does not establish that the entry still exists.
  }
  try {
    const existing = (await listAll(input, config)).some((page) => page.id === id);
    if (acknowledged && !existing) return { status: 'deleted', id };
  } catch {
    // Keep the outcome open while the list cannot be read.
  }
  return { status: 'unconfirmed' };
}
