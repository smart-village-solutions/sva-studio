import { eventParticipationSchema as browserSchema } from '@sva/plugin-events';
import { describe, expect, it } from 'vitest';

import { parseEventInput, eventParticipationSchema } from './events-route-input.js';

describe('event participation contract', () => {
  it.each([
    {},
    { registrationRequired: true, maximumAttendees: 0 },
    { registrationRequired: false, maximumAttendees: 2_147_483_647 },
    { maximumAttendees: null },
    { maximumAttendees: -1 },
    { maximumAttendees: 2.5 },
    { maximumAttendees: 2_147_483_648 },
    { maximumAttendees: '25' },
    { registrationRequired: 'true' },
  ])('validates %j the same way in the editor and the host', (value) => {
    expect(browserSchema.safeParse(value).success).toBe(
      eventParticipationSchema.safeParse(value).success
    );
  });
});

it('distinguishes removing a POI from omission and validates exception days', async () => {
  const parse = (data: object) =>
    parseEventInput(
      new Request('https://studio.test/', {
        method: 'POST',
        body: JSON.stringify({ title: 'Markt', ...data }),
      })
    );
  expect(await parse({ pointOfInterestId: null, recurringExceptions: [] })).toMatchObject({
    event: { pointOfInterestId: null, recurringExceptions: [] },
  });
  expect(await parse({})).not.toHaveProperty('event.pointOfInterestId');
  expect(await parse({ recurringExceptions: ['2027-02-29'] })).toMatchObject({ status: 400 });
});
