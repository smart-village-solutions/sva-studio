import { withInstanceScopedDb, type AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import { sanitizeRichTextHtml } from '@sva/core/rich-text-html';
import { z } from 'zod';
import { errorJson, json } from './content-route-core.js';
import { authorizeOrResponse, validateMutationRequest } from './events-route-access.js';

const text = z.string().max(2048);
const field = text.optional();
const address = z.object({
  addition: field,
  street: field,
  zip: field,
  city: field,
  kind: field,
  geoLocation: z.object({ latitude: text, longitude: text }).optional(),
});
const links = z.array(z.object({ url: text, description: field })).max(100);
const contact = z.object({
  firstName: field,
  lastName: field,
  phone: field,
  fax: field,
  email: field,
  webUrls: links.optional(),
});
const number = z.number().finite().optional();
const time = z
  .string()
  .regex(/^(?:([01]\d|2[0-3]):[0-5]\d)?$/)
  .optional();
const draft = z.object({
  title: text,
  categories: z.array(text).max(100),
  pointOfInterestId: text.nullable(),
  description: z
    .string()
    .max(100000)
    .transform((value) => sanitizeRichTextHtml(value)),
  dates: z.array(z.object({ timeStart: time, timeEnd: time })).max(100),
  addresses: z.array(address).max(100),
  contacts: z.array(contact).max(100),
  urls: links,
  organizer: z.object({ name: field, address: address.optional(), contact: contact.optional() }),
  priceInformations: z
    .array(
      z.object({
        name: field,
        description: field,
        category: field,
        amount: number,
        groupPrice: z.boolean().optional(),
        ageFrom: number,
        ageTo: number,
        minAdultCount: number,
        maxAdultCount: number,
        minChildrenCount: number,
        maxChildrenCount: number,
      })
    )
    .max(100),
  registrationRequired: z.boolean(),
  maximumAttendees: z.string().regex(/^\d{0,10}$/),
  media: z
    .array(
      z.object({
        persistentUrl: z.string().url().max(4096).startsWith('https://'),
        role: text,
        assetId: field,
        altText: text,
        caption: text,
        credit: text,
        license: field,
      })
    )
    .max(100),
});
const removal = z.object({ id: z.string().uuid(), organizationId: z.string().uuid() });
const creation = z.object({
  organizationId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  draft,
});
const change = creation.extend({ id: z.string().uuid() });
const methods = {
  GET: 'events.create',
  POST: 'events.create',
  PATCH: 'events.update',
  DELETE: 'events.delete',
} as const;

export async function handleEventTemplates(request: Request, ctx: AuthenticatedRequestContext) {
  const method = request.method;
  if (method !== 'GET' && method !== 'POST' && method !== 'PATCH' && method !== 'DELETE')
    return errorJson(405, 'method_not_allowed', 'Ungültige Methode.');
  if (method !== 'GET') {
    const denied = validateMutationRequest(request);
    if (denied) return denied;
  }
  const actor = await authorizeOrResponse(ctx, 'events', methods[method]);
  if (actor instanceof Response) return actor;
  const organizationId = actor.activeOrganizationId;
  if (!organizationId || organizationId !== ctx.activeOrganizationId)
    return errorJson(403, 'forbidden', 'Keine aktive Organisation.');
  const scope = [actor.instanceId, organizationId];
  if (method === 'GET')
    return withInstanceScopedDb(actor.instanceId, async (client) => {
      const result = await client.query(
        'SELECT id,name,draft FROM iam.event_templates WHERE instance_id=$1 AND organization_id=$2 ORDER BY lower(name)',
        scope
      );
      return json({ organizationId, data: result.rows });
    });
  return writeTemplate(request, method, actor.instanceId, organizationId);
}

async function writeTemplate(
  request: Request,
  method: 'POST' | 'PATCH' | 'DELETE',
  instanceId: string,
  organizationId: string
) {
  const scope = [instanceId, organizationId];
  const schema = method === 'POST' ? creation : method === 'PATCH' ? change : removal;
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success || JSON.stringify(input.data).length > 300000)
    return errorJson(400, 'invalid_request', 'Ungültige Vorlage.');
  const value = input.data;
  if (value.organizationId !== organizationId)
    return errorJson(409, 'stale_context', 'Organisation gewechselt.');
  try {
    return await withInstanceScopedDb(instanceId, async (client) => {
      const result = !('draft' in value)
        ? await client.query(
            'DELETE FROM iam.event_templates WHERE instance_id=$1 AND organization_id=$2 AND id=$3 RETURNING id',
            [...scope, value.id]
          )
        : 'id' in value
          ? await client.query(
              'UPDATE iam.event_templates SET name=$4,draft=$5 WHERE instance_id=$1 AND organization_id=$2 AND id=$3 RETURNING id',
              [...scope, value.id, value.name, JSON.stringify(value.draft)]
            )
          : await client.query(
              'INSERT INTO iam.event_templates(instance_id,organization_id,name,draft) VALUES ($1,$2,$3,$4) RETURNING id',
              [...scope, value.name, JSON.stringify(value.draft)]
            );
      return result.rows.length
        ? json({ data: result.rows[0] })
        : errorJson(404, 'not_found', 'Vorlage fehlt.');
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === '23505')
      return errorJson(409, 'duplicate_name', 'Name bereits vergeben.');
    throw error;
  }
}
