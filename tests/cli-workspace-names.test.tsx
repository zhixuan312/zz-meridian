// Named cli-* so the payload leaves it out: it is about the sample's own customer page, which a product replaces.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// A product that renamed two workspaces in its configuration, as `workspaces`' own comment says it may.
vi.mock('@/app.config', async (orig) => {
  const real = await orig<typeof import('@/app.config')>();
  return { ...real, workspaces: { ...real.workspaces, business: { ...real.workspaces.business, label: 'Commerce' }, engineering: { ...real.workspaces.engineering, label: 'Platform' } } };
});

import { CustomerTrail } from '@/views/customer-trail';

describe('a workspace renamed in the configuration', () => {
  it('is named so in the trail above a customer', () => {
    expect(renderToStaticMarkup(<CustomerTrail />)).toMatch(/>Commerce</);
  });
});
