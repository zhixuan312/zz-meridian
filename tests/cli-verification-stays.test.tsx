// Named cli-* so the payload leaves it out: it draws the sample's own views, which a product replaces.
import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Tooltip } from 'radix-ui';
import { describe, expect, it } from 'vitest';

import { readReleases, readRuns } from '@/data/engineering';
import { DEMO_NOW } from '@/data/sample';
import { ReleasesView } from '@/views/releases';
import { TestsView } from '@/views/tests';

/**
 * Tests promises why a run failed and Releases what holds a release. Beside the open assistant, and on a tablet, the
 * tables dropped the one or cut the other, and nothing else on the page said it.
 */
const now = DEMO_NOW.toISOString();
const draw = (view: ReactElement) => render(<Tooltip.Provider>{view}</Tooltip.Provider>).container;
const dropsBelow = (name: RegExp) => screen.getByRole('columnheader', { name }).getAttribute('data-hide-below');
const cells = (container: HTMLElement, column: RegExp) => {
  const at = screen.getAllByRole('columnheader').indexOf(screen.getByRole('columnheader', { name: column }));
  return [...container.querySelectorAll('tbody tr')].map((tr) => tr.children[at] as HTMLElement);
};
const cuts = (cell: HTMLElement) => cell.querySelector('.truncate') !== null;

describe('why a run failed', () => {
  it('stays in the table at every width, uncut, while the release and the duration give way', async () => {
    const { rows } = await readRuns();
    const container = draw(<TestsView rows={rows} now={now} />);
    expect(dropsBelow(/^Why it failed/)).toBeNull();
    expect(dropsBelow(/^Release/)).toBe('lg');
    expect(dropsBelow(/^Duration/)).toBe('lg');
    const reasons = cells(container, /^Why it failed/);
    expect(reasons.filter(cuts)).toEqual([]);
    // A card draws it as a fact, and a run with no reason is marked, so its card draws no dot before nothing.
    for (const cell of reasons) expect(cell.dataset.mobile).toBe('fact');
    const failed = rows.filter((r) => r.failure);
    expect(failed.length).toBeGreaterThan(0);
    for (const r of failed) expect(reasons.some((c) => c.textContent!.includes(r.failure!)), r.failure!).toBe(true);
    expect(reasons.filter((c) => c.querySelector('[data-no-reason]')).length).toBe(rows.length - failed.length);
  });

  it('leaves the version beside the verification, for the widths that drop the Release column', async () => {
    const run = (await readRuns()).rows.find((r) => r.release)!;
    const container = draw(<TestsView rows={[run, { ...run, id: 'orphan', release: undefined }] as typeof run[]} now={now} />);
    const [named, orphan] = cells(container, /^Verification/);
    expect(named.textContent).toContain(`on ${run.release!.version}`);
    expect(orphan.textContent).toContain('release unavailable');
  });
});

describe('what holds a release', () => {
  it('stays in the table at every width, uncut, each line opening with its verdict', async () => {
    const { rows } = await readReleases();
    const container = draw(<ReleasesView rows={rows} now={now} />);
    expect(dropsBelow(/^Verification/)).toBeNull();
    const held = cells(container, /^Verification/);
    expect(held.filter(cuts)).toEqual([]);
    const text = held.map((c) => c.textContent).join('\n');
    const unresolved = rows.flatMap((r) => r.verification.unresolved);
    expect(unresolved.length).toBeGreaterThan(0);
    const verdict = { failed: 'Failed', skipped: 'Skipped', missing: 'No run yet' } as const;
    for (const u of unresolved) expect(text).toContain(`${verdict[u.state]}: ${u.suite} on ${u.endpointId}`);
  });
});
