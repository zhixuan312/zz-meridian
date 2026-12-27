// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { RELEASE_MIGRATIONS, releaseMigrations } from '../cli/src/migrations.ts';

const tmp: string[] = [];
afterAll(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });
const project = (files: Record<string, string>) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-mig-'));
  tmp.push(root);
  for (const [p, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), c); }
  return root;
};
const byId = (id: string) => {
  const m = RELEASE_MIGRATIONS.find((x) => x.id === id);
  if (!m) throw new Error(`no migration ${id}`);
  return m;
};

const OLD = {
  'app/(dashboard)/layout.tsx': "import { AppShell } from '@/components/base/shell';\nexport default async function L({ children }) { const assistant = true; return <AppShell rail={null} assistant={assistant}>{children}</AppShell>; }\n",
  'src/views/settings.tsx': "const available = useAssistantAvailable();\nif (!available) return null;\n",
  'src/views/services.tsx': "<Freshness updatedAt={at} />\nformatRelative(at)\n",
  'next.config.ts': 'export default { reactStrictMode: true };\n',
  'app/(dashboard)/members/page.tsx': "await connection();\nconst { rows } = await members.query({});\n",
  'app/(dashboard)/members/actions.ts': "'use server';\nexport async function add() { await members.create!({}); }\n",
  'src/data/collections.ts': 'export const members = {};\n',
  'app/api/assistant/route.ts': 'export async function POST() { return new Response(null); }\n',
};
const NEW = {
  'app/(dashboard)/layout.tsx': "import { AppShell } from '@/components/base/shell';\nimport { LiveProvider } from '@/lib/live';\nexport default function L({ children }) { const assistant = connection().then(() => true); return <AppShell rail={null} assistant={assistant}><LiveProvider refresh={refreshCollections} scopeKey=\"demo/owner\">{children}</LiveProvider></AppShell>; }\n",
  'src/views/settings.tsx': 'const available = use(useAssistantAvailable());\n',
  'src/views/services.tsx': '<Freshness updatedAt={at} now={observedAt} />\nformatRelative(at, observedAt)\n',
  'next.config.ts': 'export default { cacheComponents: true, partialPrefetching: true };\n',
  'app/(dashboard)/members/page.tsx': "const { rows, observedAt } = await read('members');\n",
  'app/(dashboard)/members/actions.ts': "'use server';\nexport async function add() { const scope = await resolveAccess(); await collectionFor(scope, 'members').create!({}); updateTag(collectionTag(scope.tenantId, 'members')); }\n",
  'src/data/collections.ts': 'export const members = {};\n',
  'src/data/live-actions.ts': "'use server';\nexport async function refreshCollections() {}\n",
  'app/api/assistant/route.ts': 'export async function POST() { const scope = await resolveAccess(); return new Response(null); }\n',
};
const IDS = ['shell-assistant-promise', 'assistant-available-promise', 'clock-now-required', 'cache-components-config', 'connection-boundaries', 'authorized-read', 'scoped-invalidation', 'live-provider', 'authorized-endpoints'];

describe("this release's migrations", () => {  it('are all declared for 0.5.0', () => {
    for (const id of IDS) expect(byId(id).since, id).toBe('0.5.0');
  });
  it('apply to a project on the old shapes, naming the files', () => {
    const root = project(OLD);
    for (const id of IDS) {
      const paths = byId(id).applies(root, '0.35.0');
      expect(paths, id).not.toBeNull();
      expect(paths!.length, id).toBeGreaterThan(0);
    }
  });
  it('do not apply once the project is on the new shapes', () => {
    const root = project(NEW);
    for (const id of IDS) expect(byId(id).applies(root, '0.35.0'), id).toBeNull();
  });
  it('do not apply to a project without the files they concern', () => {
    const root = project({ 'package.json': '{}' });
    for (const id of IDS.filter((i) => i !== 'cache-components-config')) expect(byId(id).applies(root, '0.35.0'), id).toBeNull();
  });
  // An adopted project keeps its own Next config, so a project adopted after 0.5.0 can lack the two flags that make a
  // build write the prerender modes route-policy reads: the update reports the migration on every later upgrade, not
  // only when crossing 0.5.0 (run 42600180906: an adopted 0.38.0 project finalized red on `dynamic route /`).
  it('report the missing cache-components flags on an upgrade past 0.5.0', () => {
    const lacking = releaseMigrations(project({ 'next.config.ts': 'export default { reactStrictMode: true };\n' }), '0.38.0', '0.39.0');
    expect(lacking.find((m) => m.id === 'cache-components-config')).toEqual(expect.objectContaining({ paths: ['next.config.ts'], checks: ['test:t1', 'build'] }));
    const set = releaseMigrations(project({ 'next.config.ts': 'export default { cacheComponents: true, partialPrefetching: true };\n' }), '0.38.0', '0.39.0');
    expect(set.some((m) => m.id === 'cache-components-config')).toBe(false);
  });
});

// 0.39.0 replaced gate, verify and the rest with the three test commands. The 0.5.0 entry never fired on a 0.38.0 to
// 0.39.0 update, and read package.json and shell files only (issue #142).
describe('the commands 0.39.0 removed', () => {
  const withManifest = (files: Record<string, string>) => project({ '.meridian/manifest.json': '{"files":{}}\n', ...files });
  const pathsOn = (root: string, source = '0.38.0', target = '0.39.0') => releaseMigrations(root, source, target).find((m) => m.id === 'verify-modes')?.paths ?? null;
  it('is reported when crossing 0.39.0 and on every later update while a mention remains', () => {
    const root = withManifest({ 'package.json': JSON.stringify({ scripts: { ci: 'pnpm gate && pnpm verify --full' } }) });
    expect(pathsOn(root)).toEqual(['package.json']);
    expect(pathsOn(root, '0.39.0', '0.39.1')).toEqual(['package.json']);
    expect(byId('verify-modes').recurring).toBe(true);
  });
  it('names every surface a stale command hides in: a workflow, a document, a shell file and a comment', () => {
    const root = withManifest({
      'package.json': JSON.stringify({ scripts: { ci: 'pnpm verify' } }),
      '.github/workflows/ci.yml': 'jobs:\n  test:\n    steps:\n      - run: pnpm verify --full\n',
      'README.md': 'Run `pnpm gate` before you push.\n',
      'scripts/team.sh': '#!/bin/sh\npnpm verify\n',
      'scripts/team.ts': '// old loop: pnpm gate\nexport const x = 1;\n',
      'src/views/team.ts': '// run pnpm run audit before shipping\nexport const y = 2;\n',
    });
    expect(pathsOn(root)).toEqual(['.github/workflows/ci.yml', 'README.md', 'package.json', 'scripts/team.sh', 'scripts/team.ts', 'src/views/team.ts']);
  });
  it('names package.json for a script named for a removed command too, which reconcile removes or reports', () => {
    const root = withManifest({ 'package.json': JSON.stringify({ scripts: { gate: 'node scripts/gate.ts', verify: 'node scripts/verify.ts', 'test:t1': 'node scripts/test-run.ts t1' } }) });
    expect(pathsOn(root)).toEqual(['package.json']);
  });
  it('does not mistake test:t1 for the removed test script, or verify.config for verify.ts', () => {
    const root = withManifest({
      'package.json': JSON.stringify({ scripts: { 'test:t1': 'node scripts/test-run.ts t1', 'test:t2': 'node scripts/test-run.ts t2', 'test:release': 'node scripts/test-run.ts release' } }),
      'docs/notes.md': 'The config is `scripts/verify.config.ts`; `test:t1` picks the tests.\n',
    });
    expect(pathsOn(root)).toBeNull();
  });
  it('is not reported on a project that never named one', () => {
    expect(pathsOn(withManifest({ 'package.json': '{}' }), '0.5.0', '0.6.0')).toBeNull();
  });
});

describe('App Router migration paths', () => {
  it.each(['app', 'src/app'])('finds the old 0.5.0 shapes under %s and clears them after migration', (app) => {
    const relocate = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([rel, src]) => [rel.startsWith('app/') ? `${app}/${rel.slice(4)}` : rel, src]));
    const old = project(relocate(OLD));
    const current = project(relocate(NEW));
    for (const id of IDS) {
      expect(byId(id).applies(old, '0.3.0'), id).not.toBeNull();
      expect(byId(id).applies(current, '0.3.0'), id).toBeNull();
    }
    const reported = releaseMigrations(old, '0.3.0', '0.5.0');
    expect(reported.find((m) => m.id === 'connection-boundaries')?.paths).toEqual([`${app}/(dashboard)/members/page.tsx`]);
    expect(reported.find((m) => m.id === 'authorized-read')?.paths).toEqual([`${app}/(dashboard)/members/page.tsx`]);
    expect(reported.find((m) => m.id === 'authorized-endpoints')?.paths).toEqual([`${app}/(dashboard)/members/actions.ts`, `${app}/api/assistant/route.ts`]);
  });

  it.each(['app', 'src/app'])('reports route, font and page-spec migrations under %s', (app) => {
    const route = `${app}/api/assistant/route.ts`;
    const layout = `${app}/layout.tsx`;
    const dashboard = `${app}/(dashboard)/orders/README.md`;
    const embed = `${app}/embed/orders/README.md`;
    const root = project({
      [route]: 'function onPage() {}\nrespond({ collections });\nconst today = clock().toISOString().slice(0, 10);\n',
      [layout]: "import { Geist } from 'next/font/google';\nconst face = Geist({ variable: '--font-face-sans' });\n",
      [dashboard]: '# Orders\n\n## Agents\n\nNot applicable.\n',
      [embed]: '# Orders\n\n## Agents\n\nNot applicable.\n',
      'src/lib/assistant/tools.ts': 'export function assistantTools() {}\n',
      'src/lib/assistant/respond.ts': 'export function respond() {}\n',
    });
    const reported = releaseMigrations(root, '0.8.0', '0.35.0');
    expect(reported.find((m) => m.id === 'assistant-view-tools')?.paths).toEqual(['src/lib/assistant/tools.ts', 'src/lib/assistant/respond.ts', route]);
    expect(reported.find((m) => m.id === 'view-page-matched-as-next')?.paths).toEqual([route]);
    expect(reported.find((m) => m.id === 'today-in-timezone')?.paths).toEqual([route]);
    expect(reported.find((m) => m.id === 'self-hosted-fonts')?.paths).toEqual([layout]);
    expect(reported.find((m) => m.id === 'agent-reads-section')?.paths).toEqual([dashboard, embed]);
    for (const [rel, src] of Object.entries({
      [route]: 'respond({ views: viewTools, today: dayOf(clock()) });\n',
      [layout]: "import localFont from 'next/font/local';\n",
      [dashboard]: '# Orders\n\n## Agents\n\n### What the agent reads\n\nOrder totals.\n',
      [embed]: '# Orders\n\n## Agents\n\n### What the agent reads\n\nOrder totals.\n',
      'src/lib/assistant/tools.ts': 'import type { ViewTool } from "@/lib/shared-context";\n',
      'src/lib/assistant/respond.ts': 'function limitsOf() {}\n',
    })) fs.writeFileSync(path.join(root, rel), src);
    const after = releaseMigrations(root, '0.8.0', '0.35.0');
    for (const id of ['assistant-view-tools', 'view-page-matched-as-next', 'today-in-timezone', 'self-hosted-fonts', 'agent-reads-section']) expect(after.some((m) => m.id === id), id).toBe(false);
  });
});

describe('the 0.9.0 migrations', () => {
  it('find a view that shares a sentence and an object, and a page README with no "What the agent reads"', () => {
    const old = project({
      'app/embed/overview/view.tsx': "useShareView(`Overview: ${n} requests`, { view: 'overview', period });\n",
      'app/(dashboard)/orders/README.md': '# Orders\n\nThe orders.\n\n## Agents\n\nNot applicable.\n',
    });
    expect(byId('share-view-context').applies(old, '0.35.0')).toEqual(['app/embed/overview/view.tsx']);
    expect(byId('agent-reads-section').applies(old, '0.35.0')).toEqual(['app/(dashboard)/orders/README.md']);
    const current = project({
      'app/embed/overview/view.tsx': 'useShareView(overviewContext(data, index));\n',
      'app/(dashboard)/orders/README.md': '# Orders\n\nThe orders.\n\n## Agents\n\nThe page shares its context.\n\n### What the agent reads\n\nEvery order.\n',
    });
    expect(byId('share-view-context').applies(current, '0.35.0')).toBeNull();
    expect(byId('agent-reads-section').applies(current, '0.35.0')).toBeNull();
  });
});

describe('the 0.10.0 migration', () => {
  it('finds an assistant whose route-side code predates view tools, and leaves a current one alone', () => {
    const old = project({ 'app/api/assistant/route.ts': 'respond({ collections });\n', 'src/lib/assistant/tools.ts': 'export function assistantTools(collections, writer, guard) {}\n', 'src/lib/assistant/respond.ts': 'export async function respond() {}\n' });
    expect(byId('assistant-view-tools').applies(old, '0.35.0')).toEqual(['src/lib/assistant/tools.ts', 'src/lib/assistant/respond.ts', 'app/api/assistant/route.ts']);
    const current = project({ 'app/api/assistant/route.ts': 'respond({ collections, views: viewTools });\n', 'src/lib/assistant/tools.ts': "import type { ViewTool } from '@/lib/shared-context';\n", 'src/lib/assistant/respond.ts': 'function limitsOf() {}\n' });
    expect(byId('assistant-view-tools').applies(current, '0.35.0')).toBeNull();
    expect(byId('assistant-view-tools').applies(project({ 'app/page.tsx': 'x' }), '0.35.0')).toBeNull();
  });
});

describe('the 0.13.0 migration', () => {
  it('finds a nav item with no need, and leaves a nav whose every item has one alone', () => {
    const old = project({
      'src/app.config.ts': "import { LayoutGrid } from 'lucide-react';\n\nexport const nav: NavItem[] = [\n  { href: '/', label: 'Overview', icon: LayoutGrid },\n  { href: '/requests', label: 'Requests', icon: LayoutGrid, needs: 'requests:read' },\n];\n",
    });
    expect(byId('nav-needs').applies(old, '0.35.0')).toEqual(['src/app.config.ts']);
    // One item without one is the whole change: the rail asks each destination's need, and a missing one is a type error.
    const current = project({
      'src/app.config.ts': "import { LayoutGrid } from 'lucide-react';\n\nexport const nav: NavItem[] = [\n  { href: '/', label: 'Overview', icon: LayoutGrid, needs: 'public' },\n  { href: '/requests', label: 'Requests', icon: LayoutGrid, needs: FEATURES.requests.needs },\n];\n",
    });
    expect(byId('nav-needs').applies(current, '0.35.0')).toBeNull();
    // The shape every project's `src/app.config.ts` actually has: groups, each opening on a line of its own. A group is
    // not a destination and has no `needs` to carry, so a nav whose every *item* has one is not this migration's.
    const grouped = project({
      'src/app.config.ts': "export const nav: NavGroup[] = [\n  {\n    items: [\n      { href: '/', label: 'Overview', icon: LayoutGrid, needs: 'public' },\n      { href: '/keys', label: 'API keys', icon: KeyRound, needs: 'keys:read' },\n    ],\n  },\n  {\n    label: 'Workspace',\n    items: [\n      { href: '/settings', label: 'Settings', icon: Settings, needs: 'public' },\n    ],\n  },\n];\n",
    });
    expect(byId('nav-needs').applies(grouped, '0.35.0')).toBeNull();
    // ...and one item without a need inside a group is still the change: the group's own line is not what is read.
    const groupedOld = project({
      'src/app.config.ts': "export const nav: NavGroup[] = [\n  {\n    items: [\n      { href: '/', label: 'Overview', icon: LayoutGrid },\n    ],\n  },\n];\n",
    });
    expect(byId('nav-needs').applies(groupedOld, '0.35.0')).toEqual(['src/app.config.ts']);
    // No nav at all, and no app.config.ts at all: nothing of the team's to change.
    expect(byId('nav-needs').applies(project({ 'src/app.config.ts': "export const brand = {};\n" }), '0.35.0')).toBeNull();
    expect(byId('nav-needs').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
    // Every item has a need and the type 0.12.3 wrote, its fields ending in semicolons, does not: still the change.
    const items = "\nexport const nav: NavGroup[] = [\n  { items: [{ href: '/', label: 'Overview', icon: LayoutGrid, needs: 'public' }] },\n];\n";
    expect(byId('nav-needs').applies(project({ 'src/app.config.ts': `export type NavItem = { href: string; label: string; icon: LucideIcon; badge?: string };${items}` }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(byId('nav-needs').applies(project({ 'src/app.config.ts': `export type NavItem = { href: string; label: string; icon: LucideIcon; needs: Need };${items}` }), '0.35.0')).toBeNull();
  });

  it('reads an item however many lines it is written over', () => {
    // A team that formats its editor's way: an item spread over its keys, with the `needs` two lines below its `href`.
    // Read by line, the `href` line carries no `needs` and the migration was reported for a file that has none of the
    // old shape left in it.
    const spread = project({
      'src/app.config.ts': "export const nav: NavGroup[] = [\n  {\n    items: [\n      {\n        href: '/',\n        label: 'Overview',\n        icon: LayoutGrid,\n        needs: 'public',\n      },\n      {\n        href: '/keys',\n        label: 'API keys',\n        icon: KeyRound,\n        needs: 'keys:read',\n      },\n    ],\n  },\n];\n",
    });
    expect(byId('nav-needs').applies(spread, '0.35.0')).toBeNull();
    // And one spread item without a need is still the change.
    const spreadOld = project({
      'src/app.config.ts': "export const nav: NavGroup[] = [\n  {\n    items: [\n      {\n        href: '/',\n        label: 'Overview',\n        icon: LayoutGrid,\n      },\n    ],\n  },\n];\n",
    });
    expect(byId('nav-needs').applies(spreadOld, '0.35.0')).toEqual(['src/app.config.ts']);
  });
});

describe('the 0.15.0 migration', () => {
  // The gate's rule followed a folder named (dashboard); 0.15.0 follows whatever route group the project keeps, so an
  // adopted project with its own group meets the rule for the first time and is told so before its gate fails.
  it('finds a page README under the project\'s own route group with no "What the agent reads"', () => {
    const old = project({
      'app/(dash)/teams/README.md': '# Teams\n\nThe teams.\n\n## Agents\n\nNot applicable.\n',
      'app/(dash)/people/README.md': '# People\n\nThe people.\n\n## Agents\n\nShared.\n\n### What the agent reads\n\nEvery person.\n',
      'app/sign-in/README.md': '# Sign in\n\nThe way in.\n',
    });
    expect(byId('agent-reads-own-group').since).toBe('0.15.0');
    expect(byId('agent-reads-own-group').applies(old, '0.35.0')).toEqual(['app/(dash)/teams/README.md']);
  });

  it('leaves the template\'s own group to the rule that has covered it since 0.9.0, and finds nothing in a project on the new shape', () => {
    expect(byId('agent-reads-own-group').applies(project({ 'app/(dashboard)/orders/README.md': '# Orders\n\nThe orders.\n\n## Agents\n\nNot applicable.\n' }), '0.35.0')).toBeNull();
    expect(byId('agent-reads-own-group').applies(project({ 'src/app/(console)/orders/README.md': '# Orders\n\nThe orders.\n\n## Agents\n\nShared.\n\n### What the agent reads\n\nEvery order.\n' }), '0.35.0')).toBeNull();
    expect(byId('agent-reads-own-group').applies(project({ 'src/app/(console)/orders/README.md': '# Orders\n\nThe orders.\n' }), '0.35.0')).toEqual(['src/app/(console)/orders/README.md']);
    expect(byId('agent-reads-own-group').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
  });
});

describe('the 0.16.0 migrations', () => {
  it('finds a configuration that does not say what a refused address draws, and leaves one that does alone', () => {
    expect(byId('refusal-declared').since).toBe('0.16.0');
    expect(byId('refusal-declared').applies(project({ 'src/app.config.ts': "export const app = { name: 'Rota' } as const;\n" }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(byId('refusal-declared').applies(project({ 'src/app.config.ts': "export const refusal: 'explain' | 'absent' = 'explain';\n" }), '0.35.0')).toBeNull();
    expect(byId('refusal-declared').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
  });

  it('are all declared for 0.16.0', () => {
    for (const id of ['managed-exports-removed', 'view-tool-page-explore', 'agent-does-here-section', 'sample-pages-renamed']) expect(byId(id).since, id).toBe('0.16.0');
  });

  // The sample's 0.15.0 names, spelled in parts: the repository holds the whole names out of everything but its history.
  const [O, A, H] = ['overview', 'analytics', 'health'];

  it('finds the files of the team that still import an export the release removed from a managed module', () => {
    // The lines a project created at 0.15.0 holds: the Overview context, the assistant's tools and a shipped test.
    const old = project({
      [`src/views/${O}-context.ts`]: "import { deviations, largest, runs, sameWeekdayBaseline, weekday, weekendRatio, median } from '@/lib/insight';\n",
      'src/lib/assistant/tools.ts': "import { patchOf, queryInput, writableFields, type AnyCollection } from '@/lib/collection';\n",
      'tests/shared-context.test.tsx': "import { deviations, median, runs, weekendRatio } from '@/lib/insight';\n",
      'src/views/trend.ts': "import * as insight from '../lib/insight';\nexport const r = insight.weekendRatio([], []);\n",
      'src/views/customers-context.ts': "import { median } from '@/lib/insight';\n",
      // A managed module is Meridian's and arrives with the update: it is never the team's to change.
      'src/lib/facts.ts': "import { largest } from '@/lib/insight';\n",
    });
    expect(byId('managed-exports-removed').applies(old, '0.35.0')).toEqual(['src/lib/assistant/tools.ts', `src/views/${O}-context.ts`, 'src/views/trend.ts', 'tests/shared-context.test.tsx']);
    expect(byId('managed-exports-removed').applies(project({ 'src/views/home-context.ts': "import { median, sameWeekdayBaseline } from '@/lib/insight';\nimport { patchOf } from '@/lib/collection';\n" }), '0.35.0')).toBeNull();
    expect(byId('managed-exports-removed').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
  });

  it('finds the team files that import the band rule a release moved out of src/lib/facts.ts', () => {
    // What 0.39.2's sample holds: the day rule and the steady fact, read from the module that no longer exports them.
    const old = project({
      'src/data/collections.ts': "import { inBand } from '@/lib/facts';\n",
      'src/logic/now-parts.ts': "import { run, steady } from '@/lib/facts';\n",
      'src/logic/day.ts': "import type { DayService } from '@/lib/facts';\n",
      'src/logic/neutral.ts': "import { first, record } from '@/lib/facts';\n",
    });
    expect(byId('managed-exports-removed').applies(old, '0.39.2')).toEqual(['src/data/collections.ts', 'src/logic/day.ts', 'src/logic/now-parts.ts']);
  });

  it('finds a view tool without the page it renders or its prepared query, and not a key inside its code', () => {
    // 0.15.0's shape: the keys of the object itself, where `page` also names a field of the input and of the data.
    const tool = (extra: string) => `export const requestsTool = defineViewTool({\n  name: 'requests',\n  description: 'The log, filtered {by status}.',\n  needs: FEATURES.requests.needs,\n${extra}  input: z.object({ page: z.number().optional() }),\n  async read(input) { const data = { page: 1, explore: null }; return { context: requestsContext(data), data }; },\n});\n`;
    expect(byId('view-tool-page-explore').applies(project({ 'src/views/tools.ts': tool('') }), '0.35.0')).toEqual(['src/views/tools.ts']);
    expect(byId('view-tool-page-explore').applies(project({ 'src/views/tools.ts': tool("  page: '/requests',\n") }), '0.35.0')).toEqual(['src/views/tools.ts']);
    expect(byId('view-tool-page-explore').applies(project({ 'src/views/tools.ts': tool("  page: '/requests',\n  explore: requestsExplore,\n") }), '0.35.0')).toBeNull();
    // A definition of its own is not a call, and a project with no view tools has nothing to change.
    expect(byId('view-tool-page-explore').applies(project({ 'src/lib/views.ts': 'export function defineViewTool(t) { return t; }\n' }), '0.35.0')).toBeNull();
    expect(byId('view-tool-page-explore').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
  });

  it("finds the specification of a view tool's page with no \"What the agent does here\"", () => {
    const tool = (name: string, page: string | null) => `defineViewTool({ name: '${name}', ${page === null ? '' : `page: '${page}', `}explore: q, read });\n`;
    const spec = (title: string, does: boolean) => `# ${title}\n\nThe ${title}.\n\n## Agents\n\nShared.\n\n### What the agent reads\n\nEvery row.\n${does ? '\n### What the agent does here\n\nProtagonist: Rows.\n' : ''}`;
    const specs = {
      'app/(dashboard)/requests/README.md': spec('Requests', false),
      'app/(dashboard)/customers/[id]/README.md': spec('One customer', true),
      'app/(dashboard)/settings/README.md': spec('Settings', false),
      'app/embed/requests/README.md': spec('Requests embed', false),
    };
    // With every tool naming its page, the gate's rule is exact: the pages named, never Settings or an embed view.
    const named = project({ ...specs, 'src/views/tools.ts': tool('requests', '/requests') + tool('customer', '/customers/[id]') });
    expect(byId('agent-does-here-section').applies(named, '0.35.0')).toEqual(['app/(dashboard)/requests/README.md']);
    // A tool of 0.15.0 names no page, and the rule fires once it does: every console page without the part is listed.
    const unnamed = project({ ...specs, 'src/views/tools.ts': tool('requests', null) + tool('customer', '/customers/[id]') });
    expect(byId('agent-does-here-section').applies(unnamed, '0.35.0')).toEqual(['app/(dashboard)/requests/README.md', 'app/(dashboard)/settings/README.md']);
    expect(byId('agent-does-here-section').applies(project({ ...specs, 'src/views/tools.ts': tool('customer', '/customers/[id]') }), '0.35.0')).toBeNull();
    expect(byId('agent-does-here-section').applies(project(specs), '0.35.0')).toBeNull();
    // A tool kept in a module of its own, which the registry imports, is read as the gate reads it since 0.17.0 (#43).
    const split = project({ ...specs, 'src/views/tools.ts': "export { requestsTool } from './requests-tool';\n", 'src/views/requests-tool.ts': tool('requests', '/requests') });
    expect(byId('agent-does-here-section').applies(split, '0.35.0')).toEqual(['app/(dashboard)/requests/README.md']);
  });

  it("finds the sample's pages and views under their 0.15.0 names, and the files and tests that still read them", () => {
    const old = project({
      [`app/(dashboard)/(${O})/page.tsx`]: `import { OverviewView } from '@/views/${O}';\n`,
      [`app/(dashboard)/(${O})/loading.tsx`]: 'export default function Loading() { return null; }\n',
      [`app/(dashboard)/${A}/page.tsx`]: `import { gate } from '@/data/access';\nawait gate('${A}');\nimport { AnalyticsView } from '@/views/${A}';\n`,
      [`src/views/${O}-context.ts`]: 'export function context() {}\n',
      [`src/views/${A}.tsx`]: `import { analyticsFigures } from '@/data/${A}';\n`,
      [`src/data/${A}.ts`]: 'export function analyticsFigures() {}\n',
      'src/views/tools.ts': `import { ${O}Context } from './${O}-context';\nexport const t = { name: '${O}', needs: FEATURES.${O}.needs };\n`,
      'src/app.config.ts': `export const nav = [\n  { href: '/', label: 'Overview', needs: FEATURES.${O}.needs },\n];\n`,
      'tests/verify-sample-surfaces.test.ts': "import { sampleSurfaces } from '../scripts/lib/sample.ts';\nexpect(sampleSurfaces(root, 'app')).toEqual({ overview: true, members: true, keys: true, settings: true });\n",
      [`tests/workspace-${O}.test.tsx`]: `import { OverviewBody } from '@/views/${O}';\n`,
      'tests/fake.test.ts': `expect(names).toContain('view_${H}');\n`,
      'scripts/verify.config.ts': `const config = { navigationChecks: [\n    { path: '/${H}', title: 'Operations', readySelector: 'main' },\n  ] };\n`,
      // A product's own page at the same address is not the sample's, and neither is a test of the walk-through's new shape.
      [`app/(dashboard)/${H}/page.tsx`]: "import { StatusView } from '@/views/status';\n",
      'tests/members.test.ts': "import { sampleSurfaces } from '../scripts/lib/sample.ts';\nexpect(sampleSurfaces(root, 'app').members).toBe(true);\n",
    });
    expect(byId('sample-pages-renamed').applies(old, '0.35.0')).toEqual([
      `app/(dashboard)/(${O})/loading.tsx`, `app/(dashboard)/(${O})/page.tsx`, `app/(dashboard)/${A}/page.tsx`,
      'src/app.config.ts', `src/data/${A}.ts`, `src/views/${A}.tsx`, `src/views/${O}-context.ts`, 'src/views/tools.ts',
      'tests/fake.test.ts', 'tests/verify-sample-surfaces.test.ts', `tests/workspace-${O}.test.tsx`,
      'scripts/verify.config.ts',
    ]);
    const current = project({
      'app/(dashboard)/(home)/page.tsx': "import { HomeView } from '@/views/home';\n",
      'src/views/home-context.ts': 'export function homeContext() {}\n',
      'src/app.config.ts': "export const nav = [\n  { href: '/', label: 'Home', needs: FEATURES.home.needs },\n];\n",
      'tests/verify-sample-surfaces.test.ts': "expect(sampleSurfaces(root, 'app')).toEqual({ home: true, now: true, members: true, keys: true, settings: true });\n",
      'scripts/verify.config.ts': "const config = { navigationChecks: [{ path: '/services', title: 'Services' }] };\n",
    });
    expect(byId('sample-pages-renamed').applies(current, '0.35.0')).toBeNull();
    // The verify config alone names an address the product may own: without the sample's pages it is not this migration's.
    expect(byId('sample-pages-renamed').applies(project({ 'scripts/verify.config.ts': `const config = { navigationChecks: [{ path: '/${H}', title: 'Operations' }] };\n` }), '0.35.0')).toBeNull();
    expect(byId('sample-pages-renamed').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
  });
});

describe('the 0.16.2 migration', () => {
  // The template's test of the rail as the releases before 0.16.2 wrote it: a fake observer pushing its callback and
  // answering `observe` with nothing, which held while the rail also read its own offsets.
  const railTest = (observe: string) => project({
    'tests/rail-marker.test.tsx': `import { Rail } from '@/components/patterns/rail';\nglobalThis.ResizeObserver = class { constructor(cb) { observers.push(cb); } ${observe} unobserve() {} disconnect() {} };\n`,
  });

  it('finds a test of the rail whose fake observer answers `observe` with nothing, and leaves one that answers it', () => {
    expect(byId('marker-measured-on-observe').since).toBe('0.16.2');
    expect(byId('marker-measured-on-observe').applies(railTest('observe() {}'), '0.35.0')).toEqual(['tests/rail-marker.test.tsx']);
    // The release's own copy, and a `observe` that answers over more than one line, are what the migration leaves alone.
    expect(byId('marker-measured-on-observe').applies(railTest('observe() { for (const cb of observers) queueMicrotask(cb); }'), '0.35.0')).toBeNull();
    expect(byId('marker-measured-on-observe').applies(railTest('observe() {\n      for (const cb of observers) queueMicrotask(cb);\n    }'), '0.35.0')).toBeNull();
    // A test that mounts something else, and a project with no test of the rail, have nothing to bring over.
    expect(byId('marker-measured-on-observe').applies(project({ 'tests/shell.test.tsx': "import { Shell } from '@/components/base/shell';\nobserve() {}\n" }), '0.35.0')).toBeNull();
    expect(byId('marker-measured-on-observe').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
  });
});

describe('the 0.16.3 migrations', () => {
  // The assistant route as the releases before 0.16.3 wrote it: its own `onPage`, which matched a catch-all as one segment.
  const old = "function onPage(route: string, path: string): boolean {\n  const want = route.split('/'), got = path.split('/');\n  return want.length === got.length;\n}\n";

  it('finds a route that matches the page with its own `onPage`, and leaves one that asks `viewAt`', () => {
    expect(byId('view-page-matched-as-next').since).toBe('0.16.3');
    expect(byId('view-page-matched-as-next').applies(project({ 'app/api/assistant/route.ts': old }), '0.35.0')).toEqual(['app/api/assistant/route.ts']);
    expect(byId('view-page-matched-as-next').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
    expect(byId('view-page-matched-as-next').applies(project({ 'package.json': '{}' }), '0.35.0')).toBeNull();
  });

  it('finds a test that imports the journey from `scripts/navigate.ts`, and leaves one that imports it from its module', () => {
    expect(byId('journey-moved').since).toBe('0.16.3');
    expect(byId('journey-moved').applies(project({ 'tests/navigate-start.test.ts': "import { startFor } from '../scripts/navigate.ts';\n" }), '0.35.0')).toEqual(['tests/navigate-start.test.ts']);
    expect(byId('journey-moved').applies(project({ 'tests/navigate-start.test.ts': "import { startFor } from '../scripts/lib/journey.ts';\n" }), '0.35.0')).toBeNull();
    // `workspaceHomes` stayed with the command until 0.36.0, which `workspace-homes-moved` reports.
    expect(byId('journey-moved').applies(project({ 'tests/homes.test.ts': "import { workspaceHomes } from '../scripts/navigate.ts';\n" }), '0.35.0')).toBeNull();
    expect(byId('journey-moved').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });

  it("finds a route or a read that cuts today at the UTC date, and leaves one that asks `dayOf`", () => {
    expect(byId('today-in-timezone').since).toBe('0.16.3');
    expect(byId('today-in-timezone').applies(project({
      'app/api/assistant/route.ts': "const io = { aggregate, read, today: clock().toISOString().slice(0, 10) };\n",
      'src/data/metrics.ts': "export async function readDays() {\n  const today = clock().toISOString().slice(0, 10);\n}\n",
    }), '0.35.0')).toEqual(['app/api/assistant/route.ts', 'src/data/metrics.ts']);
    expect(byId('today-in-timezone').applies(project({ 'app/api/assistant/route.ts': 'const io = { aggregate, read, today: dayOf(clock()) };\n' }), '0.35.0')).toBeNull();
    // A date stamped on a record elsewhere is not this migration's.
    expect(byId('today-in-timezone').applies(project({ 'app/keys/actions.ts': "const today = clock().toISOString().slice(0, 10);\n" }), '0.35.0')).toBeNull();
    expect(byId('today-in-timezone').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe('the 0.19.0 migration', () => {
  it('finds a test that expects a period with no data to draw a track, and leaves the release\'s own', () => {
    const imp = "import { ColumnChart } from '@/components/charts/column-chart';\n";
    expect(byId('no-data-mark').since).toBe('0.19.0');
    expect(byId('no-data-mark').applies(project({ 'tests/column-chart-no-data.test.tsx': `${imp}expect(none.querySelector('.bg-fill-track')).not.toBeNull();\n` }), '0.35.0')).toEqual(['tests/column-chart-no-data.test.tsx']);
    expect(byId('no-data-mark').applies(project({ 'tests/column-chart-no-data.test.tsx': `${imp}expect(none.querySelector('.bg-fill-track')).toBeNull();\n` }), '0.35.0')).toBeNull();
    // A test of another card that draws a track is not this migration's.
    expect(byId('no-data-mark').applies(project({ 'tests/heatmap.test.tsx': "import { Heatmap } from '@/components/charts/heatmap';\nexpect(cell.querySelector('.bg-fill-track')).not.toBeNull();\n" }), '0.35.0')).toBeNull();
    expect(byId('no-data-mark').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe('the 0.26.0 migration', () => {
  it('finds a test that expects the 256px floor and a cell that spans columns, and leaves the release\'s own', () => {
    const imp = "import { Table, TableCell } from '@/components/ui/table';\n";
    expect(byId('table-grid').since).toBe('0.26.0');
    expect(byId('table-grid').applies(project({ 'tests/table-cut-cell.test.tsx': `${imp}expect(classes(heads[0])).toEqual(expect.arrayContaining(['min-w-40', '@min-[672px]:min-w-64']));\n` }), '0.35.0')).toEqual(['tests/table-cut-cell.test.tsx']);
    expect(byId('table-grid').applies(project({ 'src/views/runs.tsx': `${imp}export const Empty = () => <TableCell colSpan={4}>No runs</TableCell>;\n` }), '0.35.0')).toEqual(['src/views/runs.tsx']);
    // An adopted project imports Meridian's files through @meridian/*, which is read as the same module.
    expect(byId('table-grid').applies(project({ 'app/runs.tsx': `${imp.replace("'@/components/", "'@meridian/components/")}export const Empty = () => <TableCell colSpan={4}>No runs</TableCell>;\n` }), '0.35.0')).toEqual(['app/runs.tsx']);
    expect(byId('table-grid').applies(project({ 'tests/table-cut-cell.test.tsx': `${imp}expect(classes(heads[0])).toEqual(expect.arrayContaining(['min-w-40']));\n` }), '0.35.0')).toBeNull();
    // A span in a file that does not draw Meridian's table is not this migration's.
    expect(byId('table-grid').applies(project({ 'src/views/plain.tsx': 'export const Row = () => <td colSpan={2}>x</td>;\n' }), '0.35.0')).toBeNull();
    expect(byId('table-grid').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe('the 0.28.0 migration', () => {
  it('finds a team file that names a moved module, or a symbol that left a shipped card', () => {
    const moved = byId('four-layers');
    expect(moved.since).toBe('0.28.0');
    // A module that left `src/views/` is reported from the path it left, under either alias or a relative specifier.
    expect(moved.applies(project({ 'src/views/own.tsx': "import { homeTool } from '@/views/tools';\nexport default homeTool;\n" }), '0.35.0')).toEqual(['src/views/own.tsx']);
    expect(moved.applies(project({ 'src/views/own.tsx': "import { homeTool } from './tools';\nexport default homeTool;\n" }), '0.35.0')).toEqual(['src/views/own.tsx']);
    // Two symbols left a shipped card for the logic layer. The card is Meridian's, so the update replaces it and a team
    // file that imported the symbol from it stops compiling: the migration has to name that as well as the paths.
    expect(moved.applies(project({ 'app/reports/page.tsx': "import { afterStart } from '@/components/patterns/incident-card';\nexport default afterStart;\n" }), '0.35.0')).toEqual(['app/reports/page.tsx']);
    expect(moved.applies(project({ 'app/reports/page.tsx': "import { summarise } from '@/components/patterns/status-list';\nexport default summarise;\n" }), '0.35.0')).toEqual(['app/reports/page.tsx']);
    // The card itself, and its type, are the card's own business: neither is a break.
    expect(moved.applies(project({ 'app/reports/page.tsx': "import { IncidentCard, type Incident } from '@/components/patterns/incident-card';\nexport default IncidentCard;\n" }), '0.35.0')).toBeNull();
    expect(moved.applies(project({ 'app/reports/page.tsx': "import type { Service } from '@/components/patterns/status-list';\nexport default null;\n" }), '0.35.0')).toBeNull();
    // A symbol is named through a namespace, or handed on by a re-export, as often as it is imported by name — and both
    // stop compiling once the card is replaced, so both are this migration's.
    expect(moved.applies(project({ 'app/reports/page.tsx': "import * as card from '@/components/patterns/incident-card';\nexport const at = card.afterStart('2026-01-01', '2026-01-02');\n" }), '0.35.0')).toEqual(['app/reports/page.tsx']);
    expect(moved.applies(project({ 'src/views/own.tsx': "export { summarise } from '@/components/patterns/status-list';\n" }), '0.35.0')).toEqual(['src/views/own.tsx']);
    expect(moved.applies(project({ 'src/views/own.tsx': "export * from '@/components/patterns/status-list';\n" }), '0.35.0')).toEqual(['src/views/own.tsx']);
    // A namespace that names something the card still exports is not this migration's.
    expect(moved.applies(project({ 'app/reports/page.tsx': "import * as card from '@/components/patterns/incident-card';\nexport default card.IncidentCard;\n" }), '0.35.0')).toBeNull();
    expect(moved.applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe("the consumer smoke's record of the release migrations", () => {
  // `resolveAll` resolves only the ids `RELEASE_IDS` lists, with the edit `bringReleaseOver` makes for each: a release
  // migration missing from it is resolved as not applicable, and the origin it applies to fails at finalize.
  it('names every migration since 0.5.0', () => {
    const smoke = fs.readFileSync(path.resolve(import.meta.dirname, '../cli/scripts/smoke.ts'), 'utf8');
    const listed = /^const RELEASE_IDS = \[([^\]]*)\];$/m.exec(smoke)?.[1] ?? '';
    const ids = new Set([...listed.matchAll(/'([^']+)'/g)].map((m) => m[1]));
    expect(RELEASE_MIGRATIONS.filter((m) => !ids.has(m.id)).map((m) => m.id)).toEqual([]);
  });
});

describe('the 0.30.0 migration', () => {
  it('finds a team file that reads a collection directly without stating why, and leaves the release’s own', () => {
    const call = "await members.query({ where: [{ field: 'id', op: 'eq', value: id }] });";
    expect(byId('direct-query-escape').since).toBe('0.30.0');
    expect(byId('direct-query-escape').applies(project({ 'app/(dashboard)/members/actions.ts': `'use server';\nconst m = ${call}\n` }), '0.35.0')).toEqual(['app/(dashboard)/members/actions.ts']);
    // The escape the check prints, on the call's own line, is what the rule asks for — and the 0.30.0 release's own
    // five files carry it, so the repository is not this migration's.
    expect(byId('direct-query-escape').applies(project({ 'app/(dashboard)/members/actions.ts': `'use server';\nconst m = ${call} // allow-no-direct-query: read() cannot serve this — a server action reads the record it changes\n` }), '0.35.0')).toBeNull();
    // A comment that quotes the call is not a call: the check blanks comments before it looks, and so does this.
    expect(byId('direct-query-escape').applies(project({ 'app/(dashboard)/members/page.tsx': `// the old page did ${call}\nexport default function P() { return null; }\n` }), '0.35.0')).toBeNull();
    // The rule governs four folders, and a direct read outside them is not this migration's.
    expect(byId('direct-query-escape').applies(project({ 'src/data/collections.ts': `${call}\n` }), '0.35.0')).toBeNull();
    expect(byId('direct-query-escape').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });

  it.each(['app', 'src/app'])('requires a direct-query migration under %s, but not authorized reads or stated escapes', (app) => {
    const file = `${app}/orders/page.tsx`;
    const migration = byId('direct-query-escape');
    expect(migration.applies(project({ [file]: 'export default async function Page() { return orders.query({}); }\n' }), '0.29.0')).toEqual([file]);
    expect(migration.applies(project({ [file]: "import { read } from '@/data/read';\nexport default async function Page() { return read('orders', {}); }\n" }), '0.29.0')).toBeNull();
    expect(migration.applies(project({ [file]: '// orders.query({}) was replaced by an authorized read.\nexport default function Page() { return null; }\n' }), '0.29.0')).toBeNull();
    expect(migration.applies(project({ [file]: 'export const rows = orders.query({}); // allow-no-direct-query: the export streams uncached batches\n' }), '0.29.0')).toBeNull();
    expect(migration.applies(project({ 'src/application/orders.ts': 'export const rows = orders.query({});\n' }), '0.29.0')).toBeNull();
  });

  it('finds a configuration whose app object has no description, and leaves one that has', () => {
    const config = (body: string) => project({ 'src/app.config.ts': body });
    const app = (keys: string) => `import type { Need } from './lib/collection.ts';\n\nexport const app = {\n${keys}} as const;\n\nexport const nav: readonly NavItem[] = [];\n`;
    expect(byId('app-description').since).toBe('0.30.0');
    expect(byId('app-description').applies(config(app("  name: 'Smoke Ops',\n  workspace: 'Production',\n")), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(byId('app-description').applies(config(app("  name: 'Smoke Ops',\n  description: 'Traffic and health for every endpoint.',\n")), '0.35.0')).toBeNull();
    // A config without an `app` object at all is something else's problem, and not a file to edit.
    expect(byId('app-description').applies(config("export const other = 1;\n"), '0.35.0')).toBeNull();
    // A description outside the app object — a nav item's, a page's — does not stand in for the key.
    expect(byId('app-description').applies(config(app("  name: 'Smoke Ops',\n") + "\nconst item = { description: 'a rail entry' };\n"), '0.35.0')).toEqual(['src/app.config.ts']);
    // A project with no configuration is not this migration's, and the release's own has the key.
    expect(byId('app-description').applies(project({}), '0.35.0')).toBeNull();
    expect(byId('app-description').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe('the 0.31.1 migration', () => {
  it('finds a live stream starter that keeps its streams on a stop signal, and leaves the release\'s', () => {
    const starter = (body: string) => project({ 'src/data/live-stream.ts': body });
    expect(byId('live-stream-shutdown').since).toBe('0.31.1');
    expect(byId('live-stream-shutdown').applies(starter('export function liveStream(o) {\n  return new Response(null);\n}\n'), '0.35.0')).toEqual(['src/data/live-stream.ts']);
    expect(byId('live-stream-shutdown').applies(starter('process.once(sig, function endLiveStreamsOnSignal() {});\nexport function liveStream(o) {}\n'), '0.35.0')).toBeNull();
    // A project without the starter has no stream to end: the live reference adds it, and this has nothing to say.
    expect(byId('live-stream-shutdown').applies(project({}), '0.35.0')).toBeNull();
    expect(byId('live-stream-shutdown').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe('the 0.32.0 migration', () => {
  it('finds a verify configuration with detail routes and no missing ones, and leaves the release\'s and an empty one', () => {
    const config = (body: string) => project({ 'scripts/verify.config.ts': body });
    expect(byId('missing-routes').since).toBe('0.32.0');
    expect(byId('missing-routes').applies(config("export default {\n  detailRoutes: [\n    '/requests/req_missing',\n  ],\n};\n"), '0.35.0')).toEqual(['scripts/verify.config.ts']);
    expect(byId('missing-routes').applies(config("export default {\n  detailRoutes: ['/a'],\n  missingRoutes: ['/b'],\n};\n"), '0.35.0')).toBeNull();
    // An adopted project lists none yet: nothing it lists can be a missing record.
    expect(byId('missing-routes').applies(config('export default {\n  detailRoutes: [],\n};\n'), '0.35.0')).toBeNull();
    expect(byId('missing-routes').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe('the 0.34.0 migration', () => {
  it("finds a layout that hands Meridian's faces over from Google Fonts, and leaves a project's own fonts and the release's", () => {
    const layout = (body: string) => project({ 'app/layout.tsx': body });
    const google = "import { Geist, Geist_Mono } from 'next/font/google';\nconst sans = Geist({ subsets: ['latin'], variable: '--font-face-sans', display: 'swap' });\nconst mono = Geist_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-face-mono', display: 'swap' });\n";
    expect(byId('self-hosted-fonts').since).toBe('0.34.0');
    expect(byId('self-hosted-fonts').applies(layout(google), '0.35.0')).toEqual(['app/layout.tsx']);
    // A create-next-app layout loads Geist for its own variables, which Meridian's tokens never read: the team's choice.
    expect(byId('self-hosted-fonts').applies(layout("import { Geist } from \"next/font/google\";\nconst geistSans = Geist({ variable: \"--font-geist-sans\", subsets: [\"latin\"] });\n"), '0.35.0')).toBeNull();
    expect(byId('self-hosted-fonts').applies(layout("import localFont from 'next/font/local';\nconst sans = localFont({ src: '../src/styles/fonts/Geist-Variable.woff2', variable: '--font-face-sans' });\n"), '0.35.0')).toBeNull();
    expect(byId('self-hosted-fonts').applies(project({}), '0.35.0')).toBeNull();
    expect(byId('self-hosted-fonts').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
});

describe('the 0.36.0 navigation migration', () => {
  it("finds a NavItem type without the rail's under and prefetch fields, and leaves one that has both", () => {
    const m = byId('nav-item-fields');
    expect(m.since).toBe('0.36.0');
    const config = (fields: string) => project({ 'src/app.config.ts': `export type NavItem = { href: string; label: string; icon: LucideIcon; needs: Need${fields} };\nexport type NavGroup = { label?: string; items: NavItem[] };\n` });
    expect(m.applies(config(''), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(config('; prefetch?: true'), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(config('; under?: string'), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(config('; prefetch?: true; under?: string'), '0.35.0')).toBeNull();
    // A field of the same name elsewhere in the file does not stand in for the type's.
    expect(m.applies(project({ 'src/app.config.ts': 'export type NavItem = { href: string };\nconst item = { under: \'/\', prefetch: true };\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    // The type read to its end: past a nested object's own `};` line, as an intersection, and as an interface.
    const nested = 'export type NavItem = {\n  href: string;\n  badge?: {\n    text: string;\n  };\n  needs: Need;\n  prefetch?: true;\n  under?: string;\n};\n';
    expect(m.applies(project({ 'src/app.config.ts': nested }), '0.35.0')).toBeNull();
    expect(byId('nav-needs').applies(project({ 'src/app.config.ts': `${nested}export const nav: NavGroup[] = [{ items: [{ href: '/', needs: 'public' }] }];\n` }), '0.35.0')).toBeNull();
    expect(m.applies(project({ 'src/app.config.ts': 'export type NavItem = Base & { href: string; needs: Need };\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(project({ 'src/app.config.ts': 'export type NavItem = Base &\n  { href: string; prefetch?: true; under?: string };\n' }), '0.35.0')).toBeNull();
    expect(m.applies(project({ 'src/app.config.ts': 'export interface NavItem {\n  href: string;\n  needs: Need;\n}\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(project({ 'src/app.config.ts': 'export interface NavItem extends Base { href: string; prefetch?: true; under?: string }\n' }), '0.35.0')).toBeNull();
    // The type ends at the next line that starts at its margin with anything but a continuation, so a type spread over
    // lines is read whole; a commented-out field is not a field.
    const F = '{ href: string; needs: Need; prefetch?: true; under?: string }';
    for (const shape of [`export type NavItem = Readonly<\n  ${F}\n>;\n`, `export type NavItem = Base extends X\n  ? ${F}\n  : ${F};\n`, `export type NavItem = // the rail's item\n  ${F};\n`, `export interface NavItem extends Base<{ a: string }> ${F}\n`, `export type NavItem = ${F}\nexport type NavGroup = { items: NavItem[] }\n`]) {
      expect(m.applies(project({ 'src/app.config.ts': shape }), '0.35.0'), shape).toBeNull();
    }
    expect(m.applies(project({ 'src/app.config.ts': 'export type NavItem = {\n  href: string;\n  // prefetch?: true;\n  // under?: string;\n};\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(project({ 'src/app.config.ts': 'export type NavItem = { href: string } // under?: prefetch?:\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    // What follows the type is not read as its fields, exported or not.
    const needsAfter = (next: string) => byId('nav-needs').applies(project({ 'src/app.config.ts': `export type NavItem = { href: string; label: string };\n${next}\nexport const nav: NavGroup[] = [\n  { items: [{ href: '/', needs: 'public' }] },\n];\n` }), '0.35.0');
    expect(needsAfter("async function extra() { return [{ href: '/x', needs: 'public' }] }")).toEqual(['src/app.config.ts']);
    expect(needsAfter("if (dev) {\n  register({ needs: 'public' });\n}")).toEqual(['src/app.config.ts']);
    expect(byId('nav-needs').applies(project({ 'src/app.config.ts': "export type NavItem = { href: string; label: string };\n/** The rail. */ export const nav: NavGroup[] = [\n  { items: [{ href: '/', needs: 'public' }] },\n];\n" }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(project({ 'src/app.config.ts': 'export interface NavItem {\n  href: string;\n}\nfunction draw(it: { prefetch?: true; under?: string }) {}\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    // A type finished on its own line ends there, and a copy kept in a comment does not stand in for it.
    expect(m.applies(project({ 'src/app.config.ts': 'export type NavItem = { href: string };\n  const drawn = { prefetch?: true, under?: string };\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(project({ 'src/app.config.ts': '/*\nexport type NavItem = { href: string; prefetch?: true; under?: string };\n*/\nexport type NavItem = { href: string };\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    // A regular expression the comment blanking takes for a comment's start does not hide the type.
    expect(m.applies(project({ 'src/app.config.ts': "const strip = (s: string) => s.replace(/^\\/*/, '');\nexport type NavItem = { href: string };\n" }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(byId('nav-needs').applies(project({ 'src/app.config.ts': "export type NavItem = { href: string }\nconst home = { href: '/', needs: 'public' };\nexport const nav: NavGroup[] = [\n  { items: [{ href: '/', needs: 'public' }] },\n];\n" }), '0.35.0')).toEqual(['src/app.config.ts']);
    // A configuration with no NavItem type is not this migration's, and the release's own has both.
    expect(m.applies(project({ 'src/app.config.ts': 'export const app = {} as const;\n' }), '0.35.0')).toBeNull();
    expect(m.applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
  it('reads a NavItem type the module keeps to itself, as the exported NavGroup still types its items with it (#103)', () => {
    const m = byId('nav-item-fields');
    const local = (fields: string) => project({ 'src/app.config.ts': `type NavItem = { href: string; label: string; icon: LucideIcon; feature: FeatureId; needs: Need${fields} };\nexport type NavGroup = { label?: string; items: NavItem[] };\n` });
    expect(m.applies(local(''), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(m.applies(local('; prefetch?: true; under?: string'), '0.35.0')).toBeNull();
    expect(m.applies(project({ 'src/app.config.ts': 'interface NavItem {\n  href: string;\n  needs: Need;\n}\n' }), '0.35.0')).toEqual(['src/app.config.ts']);
    expect(releaseMigrations(local(''), '0.28.0', '0.36.0').map((x) => x.id)).toContain('nav-item-fields');
    // nav-needs reads the same type, so a local one without `needs` is reported there too.
    expect(byId('nav-needs').applies(project({ 'src/app.config.ts': "type NavItem = { href: string };\nexport const nav: NavGroup[] = [\n  { items: [{ href: '/', needs: 'public' }] },\n];\n" }), '0.35.0')).toEqual(['src/app.config.ts']);
  });
});

describe('the verify-modes migration', () => {
  it('is declared for 0.5.0', () => expect(byId('verify-modes').since).toBe('0.5.0'));
  it('names each team file that still runs verify, with a removed flag or none', () => {
    const root = project({
      'package.json': JSON.stringify({ scripts: { ci: 'pnpm verify -- --quick', verify: 'node scripts/verify.ts' } }),
      '.github/workflows/ci.yml': 'jobs:\n  check:\n    steps:\n      - run: pnpm verify --no-vitals\n',
      'bin/release.sh': '#!/bin/sh\nnode scripts/verify.ts --extra /reports\n',
      'docs/notes.md': 'We used to run pnpm verify --quick.\n',
    });
    expect(byId('verify-modes').applies(root, '0.35.0')?.sort()).toEqual(['.github/workflows/ci.yml', 'bin/release.sh', 'docs/notes.md', 'package.json']);
  });
  it("reads a team's own script under scripts/, and none the manifest records as Meridian's", () => {
    // scripts/ is Meridian's folder, and the usual place a team keeps its CI script: the manifest says which are whose.
    const root = project({
      'package.json': JSON.stringify({ scripts: { verify: 'node scripts/verify.ts' } }),
      'scripts/ci.sh': '#!/bin/sh\npnpm verify --quick\n',
      'scripts/meridian.sh': '#!/bin/sh\npnpm verify --quick\n',
      '.meridian/manifest.json': JSON.stringify({ version: '0.4.0', route: 'create', brand: {}, files: { 'scripts/meridian.sh': 'sha256-x' } }),
    });
    expect(byId('verify-modes').applies(root, '0.35.0')).toEqual(['package.json', 'scripts/ci.sh']);
  });
  it("reads the team's verify config and app config even when an older manifest recorded them", () => {
    // Adopt before 0.5.0 recorded scripts/verify.config.ts and src/app.config.ts in the manifest as Meridian's, though
    // update has never managed either: an adopted 0.3.0 project kept the 0.3.0 comments naming `pnpm verify`.
    const root = project({
      '.meridian/manifest.json': JSON.stringify({
        version: '0.3.0', route: 'adopt', brand: {},
        files: { 'scripts/verify.config.ts': 'sha256-x', 'src/app.config.ts': 'sha256-y', 'scripts/meridian.ts': 'sha256-z' },
      }),
      'scripts/verify.config.ts': '/**\n * What `pnpm verify` needs to know about this project.\n */\nexport default {};\n',
      'src/app.config.ts': '// Run `pnpm gate` before you push.\nexport default {};\n',
      'scripts/meridian.ts': '// the release script: pnpm verify\nexport const x = 1;\n',
    });
    expect(byId('verify-modes').applies(root, '0.35.0')).toEqual(['scripts/verify.config.ts', 'src/app.config.ts']);
  });
  it('applies to a plain verify call too, since the command itself is gone', () => {
    const root = project({
      'package.json': JSON.stringify({ scripts: { ci: 'pnpm verify --full', verify: 'node scripts/verify.ts' } }),
      '.github/workflows/ci.yml': 'jobs:\n  check:\n    steps:\n      - run: pnpm verify --full --perf\n',
    });
    expect(byId('verify-modes').applies(root, '0.35.0')).toEqual(['.github/workflows/ci.yml', 'package.json']);
  });
  it('leaves the package managers\' own commands and the helpers that still ship alone', () => {
    // pnpm/npm/yarn audit is the dependency audit, not Meridian's removed script; bun test is bun's runner; npm test is
    // usually the team's own; scripts/audit.ts and its siblings still ship in 0.39.0.
    const root = project({
      'package.json': JSON.stringify({ scripts: { sec: 'pnpm audit --prod && npm audit fix', ci: 'bun test && npm test', audit: 'node scripts/audit.ts', interactions: 'node scripts/interactions.ts' } }),
      'README.md': 'Run `npm test` in api/ after a change.\n',
      'src/views/team.ts': '// the helper lives in scripts/audit.ts\nexport const y = 2;\n',
    });
    expect(byId('verify-modes').applies(root, '0.35.0')).toBeNull();
    // `pnpm run audit` reaches the removed script, which a bare `pnpm audit` never did.
    expect(byId('verify-modes').applies(project({ 'package.json': JSON.stringify({ scripts: { ci: 'pnpm run audit' } }) }), '0.35.0')).toEqual(['package.json']);
  });
  it('reads a document only while the update crosses 0.39.0, so a changelog line is not named forever', () => {
    const root = project({
      'CHANGELOG.md': '## 0.2.0\n\n`pnpm verify` now runs the gate.\n',
      '.github/workflows/ci.yml': 'jobs:\n  check:\n    steps:\n      - run: pnpm gate\n',
    });
    expect(byId('verify-modes').applies(root, '0.38.0')).toEqual(['.github/workflows/ci.yml', 'CHANGELOG.md']);
    expect(byId('verify-modes').applies(root, '0.39.0')).toEqual(['.github/workflows/ci.yml']);
    expect(releaseMigrations(root, '0.39.0', '0.39.1').find((m) => m.id === 'verify-modes')?.paths).toEqual(['.github/workflows/ci.yml']);
  });
});

describe('the workspace-homes-moved migration', () => {
  // A team's own file: under scripts/, the folder rule counts a file without a manifest as Meridian's.
  const homes = { 'tests/homes.test.ts': "import { workspaceHomes } from '../scripts/navigate.ts';\nworkspaceHomes();\n" };
  it('lists a file that imports workspaceHomes from the command, and none that takes it from the journey', () => {
    expect(byId('workspace-homes-moved').since).toBe('0.36.0');
    expect(byId('workspace-homes-moved').applies(project(homes), '0.35.0')).toEqual(['tests/homes.test.ts']);
    expect(byId('workspace-homes-moved').applies(project({ 'tests/homes.test.ts': "import { workspaceHomes } from '../scripts/lib/journey.ts';\n" }), '0.35.0')).toBeNull();
    expect(byId('workspace-homes-moved').applies(project({ 'tests/start.test.ts': "import { startFor } from '../scripts/navigate.ts';\n" }), '0.35.0')).toBeNull();
    expect(byId('workspace-homes-moved').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
  });
  it('is reported to a project on any release before 0.36.0, and journey-moved only to one before 0.16.3', () => {
    const root = project(homes);
    const ids = (from: string) => releaseMigrations(root, from, '0.36.0').map((m) => m.id);
    expect(ids('0.35.0')).toContain('workspace-homes-moved');
    expect(ids('0.17.0')).toContain('workspace-homes-moved');
    expect(ids('0.36.0')).not.toContain('workspace-homes-moved');
    expect(ids('0.17.0')).not.toContain('journey-moved');
    // Before 0.16.3 a file taking both from the command is told of both moves.
    const both = releaseMigrations(project({ 'tests/start.test.ts': "import { startFor, workspaceHomes } from '../scripts/navigate.ts';\n" }), '0.16.2', '0.36.0').map((m) => m.id);
    expect(both).toEqual(expect.arrayContaining(['journey-moved', 'workspace-homes-moved']));
  });
});

describe('the use-size-callback-ref migration', () => {
  const tip = (spec: string, body: string) => ({ 'app/(dash)/tip.tsx': `import { useSize } from '${spec}';\nexport function Tip() {\n${body}\n}\n` });
  const reads = "  const [box, { width }] = useSize<HTMLDivElement>();\n  const left = box.current?.getBoundingClientRect().left;\n  return <div ref={box}>{width}{left}</div>;";
  it('lists a team file that reads .current off the ref useSize returns, through either alias', () => {
    expect(byId('use-size-callback-ref').since).toBe('0.33.0');
    // An adopted project reaches Meridian's files as @meridian/*, a created one as @/*.
    expect(byId('use-size-callback-ref').applies(project(tip('@meridian/components/charts/use-size', reads)), '0.35.0')).toEqual(['app/(dash)/tip.tsx']);
    expect(byId('use-size-callback-ref').applies(project(tip('@/components/charts/use-size', reads)), '0.35.0')).toEqual(['app/(dash)/tip.tsx']);
    expect(byId('use-size-callback-ref').applies(project(tip('@/components/charts/use-size', '  return <div ref={useSize<HTMLDivElement>()[0].current ? null : null} />;')), '0.35.0')).toEqual(['app/(dash)/tip.tsx']);
  });
  it('lists none that only hands the ref to a ref prop, and is reported from before 0.33.0', () => {
    const passes = tip('@meridian/components/charts/use-size', '  const [box, { width }] = useSize<HTMLDivElement>();\n  return <div ref={box}>{width}</div>;');
    expect(byId('use-size-callback-ref').applies(project(passes), '0.35.0')).toBeNull();
    expect(byId('use-size-callback-ref').applies(path.resolve(import.meta.dirname, '..'), '0.35.0')).toBeNull();
    const ids = (from: string) => releaseMigrations(project(tip('@meridian/components/charts/use-size', reads)), from, '0.36.0').map((m) => m.id);
    expect(ids('0.32.0')).toContain('use-size-callback-ref');
    expect(ids('0.33.0')).not.toContain('use-size-callback-ref');
  });
});

describe('what the migrations read of a team file', () => {
  const use = "import { useSize } from '@meridian/components/charts/use-size';\n";
  it('finds the ref useSize returns past an earlier array, under another name, and kept whole', () => {
    const effectFirst = `${use}export function Tip({ a }) {\n  useEffect(() => {}, [a]);\n  const [box, { width }] = useSize<HTMLDivElement>();\n  return <div ref={box}>{box.current?.offsetLeft}{width}</div>;\n}\n`;
    expect(byId('use-size-callback-ref').applies(project({ 'app/tip.tsx': effectFirst }), '0.35.0')).toEqual(['app/tip.tsx']);
    const renamed = "import { useSize as useBox } from '@meridian/components/charts/use-size';\nexport function Tip() {\n  const [box] = useBox<HTMLDivElement>();\n  return <div ref={box}>{box.current?.offsetLeft}</div>;\n}\n";
    expect(byId('use-size-callback-ref').applies(project({ 'app/tip.tsx': renamed }), '0.35.0')).toEqual(['app/tip.tsx']);
    const kept = `${use}export function Tip() {\n  const sized = useSize<HTMLDivElement>();\n  return <div ref={sized[0]}>{sized[0].current?.offsetLeft}</div>;\n}\n`;
    expect(byId('use-size-callback-ref').applies(project({ 'app/tip.tsx': kept }), '0.35.0')).toEqual(['app/tip.tsx']);
    // A default in the destructuring, a type on it, and an optional read.
    const shaped = `${use}export function Tip() {\n  const [box, { width = 0 }]: readonly [unknown, { width: number }] = useSize<HTMLDivElement>();\n  return <div>{box?.current?.offsetLeft}{width}</div>;\n}\n`;
    expect(byId('use-size-callback-ref').applies(project({ 'app/tip.tsx': shaped }), '0.35.0')).toEqual(['app/tip.tsx']);
    // A type literal whose fields end in semicolons, and a file written without semicolons whose useState comes first.
    const typed = `${use}export function Tip() {\n  const [box]: [unknown, { width: number; height: number }] = useSize<HTMLDivElement>();\n  return <div>{box.current?.offsetLeft}</div>;\n}\n`;
    expect(byId('use-size-callback-ref').applies(project({ 'app/tip.tsx': typed }), '0.35.0')).toEqual(['app/tip.tsx']);
    const bare = `${use}export function Tip() {\n  const [open, setOpen] = useState(false)\n  const [box] = useSize<HTMLDivElement>()\n  return <div onClick={() => setOpen(!open)}>{box.current?.offsetLeft}</div>\n}\n`;
    expect(byId('use-size-callback-ref').applies(project({ 'app/tip.tsx': bare }), '0.35.0')).toEqual(['app/tip.tsx']);
    const quoted = `${use}export function Tip() {\n  const [box]: ['a=b;' | Element] = useSize<HTMLDivElement>();\n  const [el]: 'a=b' | Element = useSize<HTMLDivElement>();\n  return <div>{el.current?.offsetLeft}</div>;\n}\n`;
    expect(byId('use-size-callback-ref').applies(project({ 'app/tip.tsx': quoted }), '0.35.0')).toEqual(['app/tip.tsx']);
  });
  it('reads a team file under a managed folder the manifest does not record, and none it records', () => {
    const reads = `${use}export function Tip() {\n  const [box] = useSize<HTMLDivElement>();\n  return <div ref={box}>{box.current?.offsetLeft}</div>;\n}\n`;
    const manifest = JSON.stringify({ version: '0.32.0', route: 'adopt', brand: {}, files: { 'src/components/charts/bar-list/index.tsx': 'sha256-x' } });
    expect(byId('use-size-callback-ref').applies(project({ '.meridian/manifest.json': manifest, 'src/components/charts/our-chart/index.tsx': reads, 'src/components/charts/bar-list/index.tsx': reads }), '0.35.0')).toEqual(['src/components/charts/our-chart/index.tsx']);
  });
  it("resolves @/ as the project's tsconfig maps it: an adopted project's own @/components are not Meridian's", () => {
    const imp = "import { Table, TableCell } from '@/components/ui/table';\nexport const Empty = () => <TableCell colSpan={4}>No runs</TableCell>;\n";
    const rootAlias = JSON.stringify({ compilerOptions: { paths: { '@/*': ['./*'], '@meridian/*': ['./src/*'] } } });
    expect(byId('table-grid').applies(project({ 'tsconfig.json': rootAlias, 'app/runs.tsx': imp }), '0.35.0')).toBeNull();
    expect(byId('table-grid').applies(project({ 'tsconfig.json': rootAlias, 'app/runs.tsx': imp.replace("'@/components/", "'@meridian/components/") }), '0.35.0')).toEqual(['app/runs.tsx']);
  });
});


describe('the env, series-slot and proposal migrations', () => {
  it('finds a test that sets the environment in beforeAll, and leaves one that sets it in beforeEach (#106)', () => {
    const m = byId('env-reset-before-each');
    const inAll = "beforeAll(async () => {\n  const started = await startFakeBackend();\n  process.env.API_URL = started.base;\n});\n";
    expect(m.applies(project({ 'tests/orders.test.ts': inAll }), '0.28.0')).toEqual(['tests/orders.test.ts']);
    expect(m.applies(project({ 'tests/orders.test.ts': "beforeAll(() => { vi.stubEnv('API_URL', 'x'); });\n" }), '0.28.0')).toEqual(['tests/orders.test.ts']);
    expect(m.applies(project({ 'tests/orders.test.ts': "beforeAll(async () => { started = await start(); });\nbeforeEach(() => { process.env.API_URL = started.base; });\n" }), '0.28.0')).toBeNull();
    expect(m.applies(project({ 'tests/orders.test.ts': "beforeAll(() => { expect(process.env.API_URL === 'x').toBe(true); });\n" }), '0.28.0')).toBeNull();
  });

  it('finds a computed chart colour, and leaves a literal slot (#104)', () => {
    const m = byId('computed-series-slot');
    const page = (body: string) => project({ 'app/(dash)/mix/page.tsx': `import type { ColumnPart } from '@/components/charts/column-chart';\n${body}\n` });
    expect(m.applies(page("const parts: ColumnPart[] = labels.map((l, i) => ({ key: l, label: l, color: i + 1 }));"), '0.31.0')).toEqual(['app/(dash)/mix/page.tsx']);
    expect(m.applies(page("const parts: ColumnPart[] = [{ key: 'a', label: 'A', color: 2 }, { key: 'b', label: 'B' }];"), '0.31.0')).toBeNull();
    expect(m.applies(project({ 'app/(dash)/mix/page.tsx': 'const parts = labels.map((l, i) => ({ color: i + 1 }));\n' }), '0.31.0')).toBeNull();
    expect(m.applies(page("const parts = sold.map((s, i) => ({ color: i < 5 ? ((i + 1) as SeriesSlot) : 'neutral' }));"), '0.31.0')).toBeNull();
    expect(releaseMigrations(page('const p = { color: (i % 6) + 1 };'), '0.28.0', '0.36.0').map((x) => x.id)).toContain('computed-series-slot');
  });

  it('finds openCommand or usePaletteKey imported from the palette, and leaves the open module (0.37.0)', () => {
    const m = byId('open-command-moved');
    const file = (from: string) => project({ 'src/views/missing.tsx': `import { openCommand } from '${from}';\nexport const S = () => <button onClick={openCommand}>Search</button>;\n` });
    expect(m.applies(file('@/components/patterns/command-palette'), '0.36.0')).toEqual(['src/views/missing.tsx']);
    expect(m.applies(file('@/components/patterns/command-palette/open'), '0.36.0')).toBeNull();
    expect(m.applies(project({ 'src/views/chrome.tsx': `import { CommandPalette } from '@/components/patterns/command-palette';\n` }), '0.36.0')).toBeNull();
  });

  it('finds an uncontrolled Proposal without onApprove, and leaves controlled and wired ones (0.37.0)', () => {
    const m = byId('proposal-approve-required');
    const view = (tag: string) => project({ 'src/views/change.tsx': `import { Proposal } from '@/components/patterns/proposal';\nexport const V = () => ${tag};\n` });
    expect(m.applies(view('<Proposal title="Rename" changes={changes} />'), '0.36.0')).toEqual(['src/views/change.tsx']);
    expect(m.applies(view('<Proposal title="Rename" changes={changes} onApprove={() => run()} />'), '0.36.0')).toBeNull();
    expect(m.applies(view('<Proposal title="Rename" changes={changes} state="applied" />'), '0.36.0')).toBeNull();
    expect(m.applies(view('<Proposal {...card} />'), '0.36.0')).toBeNull();
  });
});

// 0.39.2's `src/lib/collection.ts` began importing `dayOfValue` from `src/lib/format-date.ts`. A file the team kept
// stays as the team wrote it, so the import fails the project's type check and nothing in MERGE.md named it.
describe('a managed file importing a name a kept file lacks', () => {
  const HASH = `sha256-${'a'.repeat(64)}`;
  const manifest = (paths: string[]) => JSON.stringify({ version: '0.39.2', route: 'adopt', brand: {}, files: Object.fromEntries(paths.map((p) => [p, HASH])) });
  const withKept = (formatDate: string, keep = [{ path: 'src/lib/format-date.ts', reason: 'our own date helpers' }]) => project({
    '.meridian/manifest.json': manifest(['src/lib/collection.ts', 'src/lib/format-date.ts']),
    '.meridian/keep.json': JSON.stringify(keep),
    'src/lib/collection.ts': "import { dayOfValue } from './format-date.ts';\nexport const x = dayOfValue;\n",
    'src/lib/format-date.ts': formatDate,
  });
  const pathsOnKept = (root: string) => releaseMigrations(root, '0.39.2', '0.39.3').find((m) => m.id === 'kept-file-lacks-export')?.paths ?? null;

  it('is reported, naming the kept file, the name and the managed file that imports it', () => {
    expect(pathsOnKept(withKept("export const shiftDay = (d: string) => d;\n")))
      .toEqual(['src/lib/format-date.ts: kept, and it exports no `dayOfValue`, which `src/lib/collection.ts` imports']);
  });

  it('is silent once the kept file exports the name', () => {
    expect(pathsOnKept(withKept("export function dayOfValue(v: unknown): string | null { return v === null ? null : String(v); }\n"))).toBeNull();
  });

  it('is silent for a project that kept nothing, since an update writes the release’s own copy', () => {
    expect(pathsOnKept(withKept("export const shiftDay = (d: string) => d;\n", []))).toBeNull();
  });
});

// 0.39.2 required a `type` on every prepared query filter. A project's type check then failed with TS2741 in each file
// that declares a source, and MERGE.md carried no item for it.
describe('a prepared query filter with no type', () => {
  const withSource = (filters: string) => project({ 'src/logic/orders-explore.ts': `export const source = {\n  collection: 'orders',\n  filters: ${filters},\n  facets: [],\n  measures: {},\n  cannot: '',\n};\n` });
  const pathsOnFilter = (root: string) => releaseMigrations(root, '0.39.0', '0.39.3').find((m) => m.id === 'explore-filter-type')?.paths ?? null;

  it('is reported with the file and the filters that declare none', () => {
    expect(pathsOnFilter(withSource("{ model: { ops: ['eq', 'ne'] }, total: { ops: ['gt'], type: 'number' } }")))
      .toEqual(['src/logic/orders-explore.ts: model declares no `type`']);
  });

  it('is silent once every filter declares one', () => {
    expect(pathsOnFilter(withSource("{ model: { ops: ['eq'], type: 'text' } }"))).toBeNull();
  });

  it('says nothing about a file that declares no source', () => {
    expect(pathsOnFilter(project({ 'src/logic/orders.ts': 'export const x = 1;\n' }))).toBeNull();
  });
});

// 0.39.5's workflow migration read the team's CI files. `teamSources` walks app, pages, src and tests and SOURCE reads
// only script extensions, so the entry tested a `.github/workflows/` path that could never be in that list: an update
// reported nothing, while the changelog promised it would name the affected workflows. 0.41.0 removed the other, which
// asked for a `stage perf` step the release no longer has.
// 0.41.0: `test:t2` measures Tier 2 only and never fails, and the 20-sample protocol is removed. Both migrations list
// every workflow line that needs an edit by file and line, so a team knows exactly which steps to move and delete.
describe('the 0.41.0 migrations about a workflow\'s test commands', () => {
  const CI = '.github/workflows/ci.yml';
  const workflow = (steps: string) => project({ [CI]: `name: CI\non: push\njobs:\n  gate:\n    runs-on: ubuntu-latest\n    steps:\n${steps}` });

  it('names every line of a workflow that gates on test:t2 or calls stage perf, by file and line', () => {
    const root = workflow(
      '      - run: pnpm test:t2\n' +
      '      - run: node scripts/test-run.ts stage perf\n',
    );
    const reported = releaseMigrations(root, '0.40.0', '0.41.0');
    expect(reported.find((m) => m.id === 'test-t2-gate')?.paths).toEqual([`${CI}:7`]);
    expect(reported.find((m) => m.id === 'stage-perf-removed')?.paths).toEqual([`${CI}:8`]);
  });

  it('lists each offending line in every workflow that holds one, and leaves fixed workflows alone', () => {
    const root = project({
      [CI]: 'on: push\njobs:\n  a:\n    steps:\n      - run: pnpm test:t2\n      - run: pnpm test:t2\n',
      '.github/workflows/deploy.yaml': 'on: push\njobs:\n  a:\n    steps:\n      - run: node scripts/test-run.ts stage perf\n',
      '.github/workflows/clean.yml': 'on: push\njobs:\n  a:\n    steps:\n      - run: pnpm test:release\n',
    });
    expect(byId('test-t2-gate').since).toBe('0.41.0');
    expect(byId('test-t2-gate').applies(root, '0.40.0')).toEqual([`${CI}:5`, `${CI}:6`]);
    expect(byId('stage-perf-removed').applies(root, '0.40.0')).toEqual(['.github/workflows/deploy.yaml:5']);
    expect(byId('test-t2-gate').applies(project({ '.github/workflows/clean.yml': 'on: push\njobs:\n  a:\n    steps:\n      - run: pnpm test:release\n' }), '0.40.0')).toBeNull();
    expect(byId('stage-perf-removed').applies(project({ '.github/workflows/clean.yml': 'on: push\njobs:\n  a:\n    steps:\n      - run: pnpm test:release\n' }), '0.40.0')).toBeNull();
  });

  it('does not list a comment that only mentions the commands', () => {
    const root = workflow('      # pnpm test:t2 and stage perf used to be here\n      - run: pnpm test:t1\n');
    expect(byId('test-t2-gate').applies(root, '0.40.0')).toBeNull();
    expect(byId('stage-perf-removed').applies(root, '0.40.0')).toBeNull();
  });

  it('never asks for a stage perf step, with no migration still naming the removed protocol stage', () => {
    expect(RELEASE_MIGRATIONS.map((m) => m.id)).not.toContain('perf-outside-the-gate');
    for (const m of RELEASE_MIGRATIONS.filter((m) => m.id !== 'stage-perf-removed')) expect(m.instructions, m.id).not.toContain('stage perf');
  });
});

describe('the 0.39.5 migrations about a CI workflow', () => {
  const CI = '.github/workflows/ci.yml';
  const workflow = (steps: string) => project({ [CI]: `name: CI\non: push\njobs:\n  gate:\n    runs-on: ubuntu-latest\n    steps:\n${steps}` });

  it('are reported for a workflow that runs the test commands and holds nothing itself', () => {
    const root = workflow('      - run: pnpm test:release\n');
    expect(releaseMigrations(root, '0.39.4', '0.40.0').map((m) => [m.id, m.paths])).toEqual(expect.arrayContaining([
      ['reported-not-blocking', [CI]],
    ]));
  });

  it('leave a workflow alone once it holds lint and types itself', () => {
    const root = workflow('      - run: pnpm exec eslint .\n      - run: pnpm exec tsc --noEmit\n      - run: pnpm test:t1\n');
    const ids = releaseMigrations(root, '0.39.4', '0.40.0').map((m) => m.id);
    expect(ids).not.toContain('reported-not-blocking');
  });

  it('say nothing about a project with no workflows', () => {
    const root = project({ 'src/views/home.tsx': 'export const x = 1;\n' });
    const ids = releaseMigrations(root, '0.39.4', '0.40.0').map((m) => m.id);
    expect(ids).not.toContain('reported-not-blocking');
  });
});

// 0.42.0: offline reading and install. One migration lists the app files an existing project adds, the two Next
// switches, the phone bar in the layout, the auth proxy exceptions, and the shell changes (`AppShell bar`,
// `PageFrame primary`, `NavTrigger` and the phone drawer removed).
describe('the 0.42.0 offline and install migration', () => {
  const id = 'offline-install';
  const APP_FILES = ['manifest.ts', 'icons/[icon]/route.tsx', 'offline/page.tsx', 'offline/kept-list.tsx', 'offline/try-again.tsx'];
  const oldFiles = (app: string) => ({
    [`${app}/(dashboard)/layout.tsx`]: "import { AppShell } from '@/components/base/shell';\nexport default function L({ children }) { return <AppShell rail={<Rail />} assistant={a}>{children}</AppShell>; }\n",
    [`${app}/(dashboard)/keys/page.tsx`]: "import { PageFrame } from '@/components/base/shell';\n<PageFrame title=\"Keys\" actions={can ? <Button variant=\"primary\">Create key</Button> : undefined}><Body /></PageFrame>\n",
    'src/views/tickets.tsx': "import { PageFrame } from '@/components/base/shell';\n<PageFrame title=\"Tickets\" actions={<NewTicket />}><Body /></PageFrame>\n",
    'tests/shell.test.tsx': "import { AppShell, NavTrigger } from '@/components/base/shell';\n<NavTrigger />\n",
    'src/views/help.tsx': "import { useNavDrawer } from '@/components/base/use-nav-drawer';\n",
    'next.config.ts': "export default { cacheComponents: true, partialPrefetching: true, experimental: { turbopackChunking: {} } };\n",
    'proxy.ts': "import { NextResponse } from 'next/server';\nexport function proxy(req) { if (!req.cookies.get('session')) return NextResponse.redirect(new URL('/sign-in', req.url)); return NextResponse.next(); }\n",
  });
  const newFiles = (app: string) => ({
    [`${app}/(dashboard)/layout.tsx`]: "import { AppShell } from '@/components/base/shell';\nexport default function L({ children }) { return <AppShell rail={<Rail />} bar={<WorkspaceBar />} assistant={a}>{children}</AppShell>; }\n",
    [`${app}/(dashboard)/keys/page.tsx`]: "import { PageFrame } from '@/components/base/shell';\n<PageFrame title=\"Keys\" primary={can ? <Button variant=\"primary\">Create key</Button> : undefined}><Body /></PageFrame>\n",
    'src/views/tickets.tsx': "import { PageFrame } from '@/components/base/shell';\n<PageFrame title=\"Tickets\" actions={<Filters />} primary={<NewTicket />}><Body /></PageFrame>\n",
    'src/views/help.tsx': "export const help = 'No drawer here.';\n",
    'tests/shell.test.tsx': "import { AppShell } from '@/components/base/shell';\nexport const ok = true;\n",
    'next.config.ts': "export default { cacheComponents: true, partialPrefetching: true, experimental: { useOffline: true, staleTimes: { dynamic: 300, static: 300 } } };\n",
    'proxy.ts': "import { NextResponse } from 'next/server';\nconst PUBLIC = ['/manifest.webmanifest', '/icons', '/sw.js', '/offline'];\nexport function proxy(req) { if (!PUBLIC.some((p) => req.nextUrl.pathname.startsWith(p)) && !req.cookies.get('session')) return NextResponse.redirect(new URL('/sign-in', req.url)); return NextResponse.next(); }\n",
    [`${app}/manifest.ts`]: 'export default function manifest() { return {}; }\n',
    [`${app}/icons/[icon]/route.tsx`]: 'export function GET() { return new Response(); }\n',
    [`${app}/offline/page.tsx`]: 'export default function Offline() { return null; }\n',
    [`${app}/offline/kept-list.tsx`]: 'export function KeptList() { return null; }\n',
    [`${app}/offline/try-again.tsx`]: 'export function TryAgain() { return null; }\n',
  });

  it('is declared for 0.42.0 and keeps reporting while a project still lacks the release\'s files or shapes', () => {
    expect(byId(id).since).toBe('0.42.0');
    expect(releaseMigrations(project({ 'next.config.ts': 'export default {};\n', 'app/offline/page.tsx': 'x', 'app/offline/kept-list.tsx': 'x', 'app/offline/try-again.tsx': 'x', 'app/manifest.ts': 'x', 'app/icons/[icon]/route.tsx': 'x' }), '0.41.0', '0.42.0').map((m) => m.id)).toContain(id);
    const root = project({ 'next.config.ts': 'export default {};\n' });
    expect(releaseMigrations(root, '0.42.0', '0.42.1').map((m) => m.id)).toContain(id);
  });

  it.each(['app', 'src/app'])('names the files to add and the old shapes under %s, and clears them once migrated', (app) => {
    const old = byId(id).applies(project(oldFiles(app)), '0.41.0');
    expect(old).toEqual([
      `${app}/(dashboard)/keys/page.tsx`,
      `${app}/(dashboard)/layout.tsx`,
      ...APP_FILES.map((f) => `${app}/${f}`).sort(),
      'next.config.ts',
      'proxy.ts',
      'src/views/help.tsx',
      'tests/shell.test.tsx',
    ].sort());
    expect(byId(id).applies(project(newFiles(app)), '0.41.0')).toBeNull();
  });

  it('reads nested JSX in AppShell props and does not mistake a value naming "bar" for the prop', () => {
    const layout = (props: string) => project({ 'app/(dashboard)/layout.tsx': `export default () => <AppShell ${props} />;\n` });
    expect(byId(id).applies(layout('rail={<Rail title="bar" />} assistant={a}'), '0.41.0')).toEqual(['app/(dashboard)/layout.tsx', 'app/icons/[icon]/route.tsx', 'app/manifest.ts', 'app/offline/kept-list.tsx', 'app/offline/page.tsx', 'app/offline/try-again.tsx'].sort());
  });

  it('finds a PageFrame main button still in actions and the removed NavTrigger or drawer import in any team file', () => {
    const old = project({
      'src/views/keys.tsx': "export const v = <PageFrame actions={<Suspense><Button variant='primary'>Create</Button></Suspense>} />;\n",
      'src/views/tickets.tsx': 'export const v = <PageFrame actions={<Button variant={"primary"}>New</Button>} />;\n',
      'src/views/members.tsx': 'export const v = <PageFrame actions={<Button>Cancel</Button>} primary={<Button variant="primary">Invite</Button>} />;\n',
      'src/views/help.tsx': 'export const v = <AppShell rail={null} />;\n',
      'tests/drawer.test.tsx': "import { useNavDrawer } from '@/components/base/use-nav-drawer';\n",
    });
    expect(byId(id).applies(old, '0.41.0')).toEqual(['src/views/keys.tsx', 'src/views/tickets.tsx', 'tests/drawer.test.tsx']);
  });

  it('finds a Next config missing either offline switch, and an auth proxy that does not let the install files through', () => {
    const flags = (src: string) => byId(id).applies(project({ 'next.config.ts': src }), '0.41.0');
    for (const src of [
      'export default {};\n',
      'export default { experimental: { useOffline: true } };\n',
      'export default { experimental: { staleTimes: { dynamic: 300, static: 300 } } };\n',
      'export default { experimental: { useOffline: true, staleTimes: { dynamic: 0, static: 300 } } };\n',
    ]) expect(flags(src)).toEqual(['next.config.ts']);
    expect(flags('export default { experimental: { staleTimes: { static: 300, dynamic: 300 }, useOffline: true } };\n')).toBeNull();
    const proxy = (src: string) => byId(id).applies(project({ 'proxy.ts': src }), '0.41.0');
    expect(proxy("if (!ok) return NextResponse.redirect('/sign-in');\n")).toEqual(['proxy.ts']);
    expect(proxy("const open = ['/manifest.webmanifest', '/icons', '/sw.js'];\nif (!ok) return NextResponse.redirect('/sign-in');\n")).toEqual(['proxy.ts']);
    expect(proxy("import { openPath } from '@/lib/demo-gate';\nif (!openPath(p) && !ok) return NextResponse.redirect('/sign-in');\n")).toBeNull();
    expect(proxy("if (!ok) return NextResponse.redirect('/login');\n// /manifest.webmanifest /icons /sw.js /offline\n")).toBeNull();
  });
});

// 0.43.0: the launch picture. An existing project adds the launch route and, where its root layout is its own, the
// `startupImage` line in `metadata.appleWebApp` and the Apple-named web app capable meta tag.
describe('the 0.43.0 launch picture migration', () => {
  const id = 'launch-picture';
  const route = (app: string) => `${app}/launch/[image]/route.tsx`;
  const layout = (body: string) => `import type { Metadata } from 'next';\nexport const metadata: Metadata = { ${body} };\nexport default function L() { return null; }\n`;
  const capable = "other: { 'apple-mobile-web-app-capable': 'yes' }";

  it('is declared for 0.43.0 and keeps reporting while the launch route, startupImage or the Apple meta tag is missing', () => {
    expect(byId(id).since).toBe('0.43.0');
    const old = project({ 'app/layout.tsx': layout("appleWebApp: { capable: true, statusBarStyle: 'default' }") });
    expect(releaseMigrations(old, '0.42.0', '0.43.0').map((m) => m.id)).toContain(id);
    expect(releaseMigrations(old, '0.43.0', '0.43.1').map((m) => m.id)).toContain(id);
    const imagesOnly = project({
      'app/layout.tsx': layout("appleWebApp: { capable: true, statusBarStyle: 'default', startupImage: startupImages() }"),
      [route('app')]: 'export function GET() { return new Response(); }\n',
    });
    expect(releaseMigrations(imagesOnly, '0.43.0', '0.43.1').map((m) => m.id)).toContain(id);
  });

  it.each(['app', 'src/app'])('names the missing launch route and layout lines under %s and clears once all are there', (app) => {
    const old = project({
      [`${app}/layout.tsx`]: layout("appleWebApp: { capable: true, statusBarStyle: 'default' }"),
    });
    expect(byId(id).applies(old, '0.42.0')).toEqual([`${app}/layout.tsx`, route(app)].sort());
    const withRoute = project({
      [`${app}/layout.tsx`]: layout("appleWebApp: { capable: true, statusBarStyle: 'default' }"),
      [route(app)]: 'export function GET() { return new Response(); }\n',
    });
    expect(byId(id).applies(withRoute, '0.42.0')).toEqual([`${app}/layout.tsx`]);
    const imagesOnly = project({
      [`${app}/layout.tsx`]: layout("appleWebApp: { capable: true, statusBarStyle: 'default', startupImage: startupImages() }"),
      [route(app)]: 'export function GET() { return new Response(); }\n',
    });
    expect(byId(id).applies(imagesOnly, '0.42.0')).toEqual([`${app}/layout.tsx`]);
    const fixed = project({
      [`${app}/layout.tsx`]: layout(`appleWebApp: { capable: true, statusBarStyle: 'default', startupImage: startupImages() }, ${capable}`),
      [route(app)]: 'export function GET() { return new Response(); }\n',
    });
    expect(byId(id).applies(fixed, '0.42.0')).toBeNull();
  });

  it('reports only the route when the layout already sets both layout lines, treats a commented tag as missing, and leaves a project with no app folder alone', () => {
    const routeOnly = project({
      'src/app/layout.tsx': layout(`appleWebApp: { startupImage: startupImages() }, ${capable}`),
    });
    expect(byId(id).applies(routeOnly, '0.42.0')).toEqual([route('src/app')]);
    const commented = project({
      'src/app/layout.tsx': layout("appleWebApp: { startupImage: startupImages() } // other: { 'apple-mobile-web-app-capable': 'yes' }"),
    });
    expect(byId(id).applies(commented, '0.42.0')).toEqual([route('src/app'), 'src/app/layout.tsx'].sort());
    expect(byId(id).applies(project({ 'package.json': '{}' }), '0.42.0')).toBeNull();
    expect(byId(id).applies(path.resolve(import.meta.dirname, '..'), '0.42.0')).toBeNull();
  });

  it('tells the team to add the route, the startup images and the Apple meta tag to its own layout, with the adopted alias and the new icon module', () => {
    const text = byId(id).instructions;
    expect(text).toContain('launch/[image]/route.tsx');
    expect(text).toContain('startupImage: startupImages()');
    expect(text).toContain("other: { 'apple-mobile-web-app-capable': 'yes' }");
    expect(text).toContain('@meridian/lib/launch');
    expect(text).toContain('src/app.config.ts');
    expect(text).toContain("take the release's `app/manifest.ts` icons and `app/icons/[icon]/route.tsx`, so an installed app can get a new icon");
    expect(text).toContain('`@/lib/install-icon` to `@/lib/app-icon`');
  });
});

// 0.43.0: a kept 0.42.x `app/icon.ts` draws the accent mark and ignores `app.logo`. `app/` belongs to the project, so
// the update cannot replace it; the migration tells what to copy, optionally.
describe('the 0.43.0 tab icon migration', () => {
  const id = 'tab-icon-logo';
  const old = "import { accentColours } from '@/lib/app-icon';\nexport default function Icon() { return accentColours(); }\n";
  const fixed = "import { accentColours, projectLogo } from '@/lib/app-icon';\nexport default function Icon() { return projectLogo() ?? accentColours(); }\n";

  it('is declared for 0.43.0 and reports only when crossing into it', () => {
    expect(byId(id).since).toBe('0.43.0');
    const root = project({ 'app/icon.ts': old });
    expect(releaseMigrations(root, '0.42.0', '0.43.0').map((m) => m.id)).toContain(id);
    expect(releaseMigrations(root, '0.43.0', '0.43.1').map((m) => m.id)).not.toContain(id);
  });

  it.each(['app', 'src/app'])('names a kept 0.42.x icon under %s and leaves a file that already reads projectLogo or draws its own picture alone', (app) => {
    expect(byId(id).applies(project({ [`${app}/icon.ts`]: old }), '0.42.0')).toEqual([`${app}/icon.ts`]);
    expect(byId(id).applies(project({ [`${app}/icon.ts`]: fixed }), '0.42.0')).toBeNull();
    expect(byId(id).applies(project({ [`${app}/icon.ts`]: 'export default function Icon() { return new Response(ourLogo()); }\n' }), '0.42.0')).toBeNull();
    expect(byId(id).applies(project({ [`${app}/icon.ts`]: `${old}// projectLogo() is added later\n` }), '0.42.0')).toEqual([`${app}/icon.ts`]);
    expect(byId(id).applies(project({ 'package.json': '{}' }), '0.42.0')).toBeNull();
    expect(byId(id).applies(path.resolve(import.meta.dirname, '..'), '0.42.0')).toBeNull();
  });

  it('tells the team to copy the release icon or add projectLogo, names the adopted alias and says the step is optional', () => {
    const text = byId(id).instructions;
    expect(text).toContain("Copy the release's `app/icon.ts`");
    expect(text).toContain('projectLogo');
    expect(text).toContain('@meridian/lib/app-icon');
    expect(text).toContain('optional');
    expect(text).toContain('not-applicable');
  });
});

describe('the 1.0.0 migrations', () => {
  it("reads an adopted project's aliased import, and a spread inside a prop does not excuse the shell", () => {
    const root = project({
      'src/views/a.tsx': "import { Button as Act } from '@meridian/components/ui/button';\nexport const A = () => <Act icon={<i />} variant={hot ? 'danger' : 'ghost'}>Go</Act>;\n",
      'app/layout.tsx': "import { AppShell } from '@meridian/components/base/shell';\nexport default () => <AppShell rail={<R {...p} />} tools={<T />}>x</AppShell>;\n",
    });
    expect(byId('button-danger-removed').applies(root, '0.44.1')).toEqual(['src/views/a.tsx']);
    expect(byId('shell-alerts-in-rail').applies(root, '0.44.1')).toEqual(['app/layout.tsx']);
  });

  // The names are put together from their halves: this file is one of the release's own tree, which reads neither.
  const FILL = ['critical', 'fill'].join('-');
  const LABEL = ['on', 'critical'].join('-');

  it("names a stylesheet of the team's own that reads the destructive button's fill or label, and never a managed one", () => {
    const manifest = JSON.stringify({ version: '0.44.1', route: 'create', brand: {}, files: { 'src/styles/base.css': 'sha256-x' } });
    const root = project({
      '.meridian/manifest.json': manifest,
      'src/styles/base.css': `.btn { @apply bg-${FILL} text-${LABEL}; }\n`,
      'src/styles/team.css': `.stop { background: var(--${FILL}); }\n`,
      'app/orders/orders.module.css': `.stop { @apply hover:text-${LABEL}; }\n`,
      'app/status.css': '.late { color: var(--critical); background: var(--critical-tint); }\n.late b { @apply text-critical-ink; }\n',
      'app/own.css': `/* var(--${FILL}) went with the button */\n:root { --${FILL}: red; }\n.${LABEL}-call { color: var(--${LABEL}-call); }\n`,
    });
    expect(byId('button-danger-removed').applies(root, '0.44.1')).toEqual(['app/orders/orders.module.css', 'src/styles/team.css']);
    // With no manifest the folder rule holds: everything under `src/styles/` is Meridian's.
    fs.rmSync(path.join(root, '.meridian/manifest.json'));
    expect(byId('button-danger-removed').applies(root, '0.44.1')).toEqual(['app/orders/orders.module.css']);
  });

  it("reads the fill's name in a script as a colour, not as the end of a name of the team's own or in a comment", () => {
    const root = project({
      'src/views/edge.tsx': `export const edge = 'hover:border-t-${FILL}/50';\n`,
      'src/views/rules.ts': `// bg-${FILL} is gone\nexport const rule = 'notify-${LABEL}';\nexport const kind = '${LABEL}';\n`,
    });
    expect(byId('button-danger-removed').applies(root, '0.44.1')).toEqual(['src/views/edge.tsx']);
  });
});

describe('what the first review of 1.0.0 found an update did not say', () => {
  const ROOT = path.resolve(import.meta.dirname, '..');
  // The two class names are put together from their halves: this file is one of the release's own tree, which writes neither.
  const DANGER = ['btn', 'danger'].join('-');
  const STILL = ['shim', 'mer'].join('');
  const SHELL = "import { AppShell } from '@/components/base/shell';\n";
  const BAND = "import { Row } from '@/components/base/shell';\nimport { MetricTile } from '@/components/patterns/metric-tile';\n";
  const TILES = 'tiles-band-draws-no-finding';
  const FINDING = "finding={{ text: 'a run failed', tone: 'warning' }}";
  const named = (id: string, files: Record<string, string>) => byId(id).applies(project(files), '0.44.1');

  it('holds for none of the release\'s own files', () => {
    for (const id of ['button-danger-removed', 'layout-face-and-ground', 'shell-alerts-in-rail', TILES, STILL + '-class-removed']) expect(byId(id).applies(ROOT, '0.44.1'), id).toBeNull();
  });

  it('a project on 1.0.0 is told of the two of 1.0.1, and one that stops at 1.0.0 is not', () => {
    const root = project({ 'src/views/a.tsx': `${BAND}export const A = () => <Row split="tiles"><MetricTile label="Runs" value={1} ${FINDING} /><i className="${STILL}" /></Row>;\n` });
    const ids = (from: string, to: string) => releaseMigrations(root, from, to).map((m) => m.id).filter((id) => byId(id).since === '1.0.1').sort();
    expect(ids('1.0.0', '1.0.1')).toEqual([STILL + '-class-removed', TILES]);
    expect(ids('0.44.1', '1.0.1')).toEqual([STILL + '-class-removed', TILES]);
    expect(ids('0.44.1', '1.0.0')).toEqual([]);
  });

  it('names a file whose band of tiles is given a finding or a shape, whatever it calls the parts', () => {
    const page = (row: string, tile: string) => ({ 'src/views/now.tsx': `${BAND}export const Now = () => <Row ${row}><MetricTile label="Runs" value={1} ${tile} /></Row>;\n` });
    expect(named(TILES, page('split="tiles"', FINDING))).toEqual(['src/views/now.tsx']);
    expect(named(TILES, page('className="x" split={wide ? \'tiles\' : \'thirds\'}', 'points={days}'))).toEqual(['src/views/now.tsx']);
    expect(named(TILES, { 'app/page.tsx': "import { PageFrame, Row as Band } from '@meridian/components/base/shell';\nimport { MetricTile as Tile } from '@meridian/components/patterns/metric-tile';\nconst one = <Tile label=\"Runs\" value={1} points={[1, 2]} />;\nexport default () => <Band split=\"tiles\">{one}</Band>;\n" })).toEqual(['app/page.tsx']);
    // The sample's own page of 0.44.1, whose tiles are made by a function of the same file.
    expect(named(TILES, { 'src/views/customer.tsx': fs.readFileSync(path.join(ROOT, 'cli/test/fixture-0.44.1/src/views/customer.tsx.txt'), 'utf8') })).toEqual(['src/views/customer.tsx']);
  });

  it('does not name a band of plain tiles, a finding with no band, a compact tile, or the words in a comment', () => {
    const file = (body: string) => named(TILES, { 'src/views/now.tsx': `${BAND}${body}\n` });
    expect(file('export const Now = () => <Row split="tiles"><MetricTile label="Runs" value={1} delta={0.1} note="finding" /></Row>;')).toBeNull();
    expect(file(`export const Now = () => <Row split="thirds"><MetricTile label="Runs" value={1} points={days} ${FINDING} /></Row>;`)).toBeNull();
    expect(file('export const Now = () => <Row split="tiles"><MetricTile size="compact" label="Runs" value={1} points={days} /></Row>;')).toBeNull();
    expect(file(`// <MetricTile ${FINDING} />\nexport const Now = () => <Row split="tiles">{/* points={days} */}<MetricTile label="Runs" value={1} /* ${FINDING} */ /></Row>;`)).toBeNull();
    expect(file(`/* <Row split="tiles"> */\nexport const Now = () => <Row><MetricTile label="Runs" value={1} ${FINDING} /></Row>;`)).toBeNull();
    // A part of the team's own under the same name is not the release's.
    expect(named(TILES, { 'src/views/now.tsx': `import { Row } from './row';\nimport { MetricTile } from '@/components/patterns/metric-tile';\nexport const Now = () => <Row split="tiles"><MetricTile label="Runs" value={1} ${FINDING} /></Row>;\n` })).toBeNull();
  });

  it('says what a tile\'s line is and which splits draw a tile whole, as the shell has them', () => {
    const shell = fs.readFileSync(path.join(ROOT, 'src/components/base/shell/index.tsx'), 'utf8');
    const splits = [.../^const SPLIT = \{\n([\s\S]*?)^\} as const;$/m.exec(shell)![1]!.matchAll(/^ {2}'?([\w/]+)'?:/gm)].map((m) => m[1]!);
    expect(splits).toHaveLength(5);
    for (const split of splits) expect(byId(TILES).instructions).toContain(`\`${split}\``);
    expect(byId(TILES).instructions).toContain('`note`');
  });

  it('names a shell without alerts in any file of the team\'s, and not a test, a comment or a shell that has them', () => {
    const frame = 'export const Frame = ({ children }) => <AppShell rail={<R />} bar={<B />} tools={<T />}>{children}</AppShell>;\n';
    const id = 'shell-alerts-in-rail';
    expect(named(id, { 'src/views/console-frame.tsx': SHELL + frame })).toEqual(['src/views/console-frame.tsx']);
    expect(named(id, { 'src/shell/frame.tsx': `import { AppShell as Shell } from '../components/base/shell';\n${frame.replaceAll('AppShell', 'Shell')}` })).toEqual(['src/shell/frame.tsx']);
    expect(named(id, { 'src/views/console-frame.tsx': SHELL + frame.replace('tools=', 'alerts={<A />} tools=') })).toBeNull();
    expect(named(id, { 'src/views/console-frame.tsx': `${SHELL}// <AppShell tools={<T />}> was here\nexport const Frame = () => <AppShell rail={<R />} />;\n` })).toBeNull();
    expect(named(id, { 'tests/frame.test.tsx': SHELL + frame, 'src/views/frame.test.tsx': SHELL + frame })).toBeNull();
  });

  it('names whatever loads a removed face, and not a comment or a copy of the team\'s own', () => {
    const id = 'layout-face-and-ground';
    const fonts = (src: string, more: Record<string, string> = {}) => named(id, { 'app/layout.tsx': "import { sans } from './fonts';\n", 'app/fonts.ts': `import localFont from 'next/font/local';\nexport const sans = localFont({ src: ${src}, variable: '--font-face-sans' });\n`, ...more });
    expect(fonts("'../src/styles/fonts/Geist-Variable.woff2'")).toEqual(['app/fonts.ts']);
    expect(fonts("[{ path: '../src/styles/fonts/GeistMono-Variable.woff2' }]")).toEqual(['app/fonts.ts']);
    expect(fonts("'../src/styles/fonts/Sora-Variable.woff2' /* was ../src/styles/fonts/Geist-Variable.woff2 */")).toBeNull();
    expect(fonts("'./brand/Geist-Variable.woff2'", { 'app/brand/Geist-Variable.woff2': 'x' })).toBeNull();
    // A picture drawn on the server reads the file by its path from the project's root; a stylesheet by its own.
    expect(named(id, { 'src/lib-own/card.ts': "export const face = readFile('src/styles/fonts/Geist-Variable.woff2');\n" })).toEqual(['src/lib-own/card.ts']);
    expect(named(id, { 'app/globals.css': "@font-face { font-family: G; src: url('../src/styles/fonts/Geist-Variable.woff2') format('woff2'); }\n" })).toEqual(['app/globals.css']);
    expect(named(id, { 'app/globals.css': "/* url('../src/styles/fonts/Geist-Variable.woff2') */\n@font-face { src: url(/fonts/Geist-Variable.woff2); }\n" })).toBeNull();
  });

  it('names a band the records template draws, and a tile given its finding by a spread', () => {
    const id = 'tiles-band-draws-no-finding';
    const tile = "import { MetricTile } from '@/components/patterns/metric-tile';\n";
    const file = (src: string) => named(id, { 'src/views/a.tsx': tile + src });
    const records = "import { Records } from '@/components/templates/records';\n";
    const row = "import { Row } from '@/components/base/shell';\n";
    expect(file(`${records}export const A = () => <Records summary={<><MetricTile label="R" value={1} points={p} /></>}>x</Records>;\n`)).toEqual(['src/views/a.tsx']);
    expect(file(`${records}export const A = () => <Records summary={<MetricTile label="R" value={1} />}>x</Records>;\n`)).toBeNull();
    expect(file(`${row}const ts = [{ label: 'R', value: 1, finding: { text: 'x' } }];\nexport const A = () => <Row split="tiles">{ts.map((t) => <MetricTile key={t.label} {...t} />)}</Row>;\n`)).toEqual(['src/views/a.tsx']);
    expect(file(`${row}export const A = ({ finding }) => { const t = { label: 'R', value: 1, finding }; return <Row split="tiles"><MetricTile format={(n) => String(n)} {...t} /></Row>; };\n`)).toEqual(['src/views/a.tsx']);
    expect(file(`${row}const ts = [{ label: 'R', value: 1 }];\nexport const A = () => <Row split="tiles">{ts.map((t) => <MetricTile key={t.label} {...t} />)}</Row>;\n`)).toBeNull();
  });

  it('reads a class written as an unquoted key of a class list', () => {
    const file = (src: string) => named(`${STILL}-class-removed`, { 'src/views/a.tsx': src });
    expect(file(`export const A = () => <i className={cn({ ${STILL}: loading })} />;\n`)).toEqual(['src/views/a.tsx']);
    expect(file(`const o = { ${STILL}: 1 };\n`)).toBeNull();
  });

  it.each([['button-danger-removed', DANGER], [STILL + '-class-removed', STILL]])('%s names a file that writes the class as a whole word', (id, cls) => {
    const file = (body: string) => named(id, { 'src/views/a.tsx': `${body}\n` });
    for (const body of [
      `export const A = () => <a className="btn ${cls} btn-md" href="/x">Go</a>;`,
      `export const A = () => <a className={cn('btn', hot && '${cls}')}>Go</a>;`,
      `export const A = () => <a className={\`btn \${hot ? '${cls}' : ''}\`}>Go</a>;`,
      `export const A = () => <a className="\n  btn\n  ${cls}\n">Go</a>;`,
      `const base = 'btn ${cls}';`,
    ]) expect(file(body), body).toEqual(['src/views/a.tsx']);
    for (const body of [
      `export const A = () => <a className="btn ${cls}-soft my-${cls}">Go</a>;`,
      `// className="${cls}"\nexport const A = () => <a className="btn" /* ${cls} */>Go</a>;`,
      `import x from '${cls}';\nexport const A = () => <a id="${cls}">Go</a>;`,
    ]) expect(file(body), body).toBeNull();
  });
});

describe('the migrations of 1.10.0', () => {
  const ROOT = path.resolve(import.meta.dirname, '..');
  const named = (id: string, files: Record<string, string>) => byId(id).applies(project(files), '1.0.1');
  const IDS = ['corners-computed', 'layout-face-module', 'main-button-from-pigment'];

  it('are three, asked once of a project that crosses 1.10.0, and hold for none of the release’s own files', () => {
    expect(RELEASE_MIGRATIONS.filter((m) => m.since === '1.10.0').map((m) => m.id).sort()).toEqual(IDS);
    for (const id of IDS) expect(byId(id).applies(ROOT, '1.0.1'), id).toBeNull();
    const root = project({ 'src/own.css': ':root { --radius-lg: 4px; --accent-fill: #123456; }\n', 'app/layout.tsx': "import localFont from 'next/font/local';\nconst sans = localFont({ src: './a.woff2', variable: '--font-face-sans' });\n" });
    const ids = (from: string, to: string) => releaseMigrations(root, from, to).map((m) => m.id).filter((id) => IDS.includes(id)).sort();
    expect(ids('1.0.1', '1.10.0')).toEqual(IDS);
    expect(ids('1.10.0', '1.10.1')).toEqual([]);
    expect(ids('1.0.0', '1.0.1')).toEqual([]);
  });

  it('names the layout of 1.0.1, a module that makes the call for it, and whatever loads the release’s own file', () => {
    const id = 'layout-face-module', call = "const sans = localFont({ src: '../src/styles/fonts/Sora-Variable.woff2', weight: '100 800', variable: '--font-face-sans', display: 'swap' });\n", local = "import localFont from 'next/font/local';\n";
    expect(named(id, { 'app/layout.tsx': local + call })).toEqual(['app/layout.tsx']);
    expect(named(id, { 'src/app/layout.tsx': "import { sans } from '../fonts';\n", 'src/fonts.ts': `${local}export ${call.replace('../src', '.')}` })).toEqual(['src/fonts.ts']);
    expect(named(id, { 'app/layout.tsx': "import { Inter as Body } from 'next/font/google';\nconst b = Body({ variable: '--font-face-sans' });\n" })).toEqual(['app/layout.tsx']);
    expect(named(id, { 'src/own/card.ts': "export const face = readFile('src/styles/fonts/Sora-Variable.woff2');\n" })).toEqual(['src/own/card.ts']);
    expect(named(id, { 'app/own.css': "@font-face { font-family: S; src: url('../src/styles/fonts/Sora-Variable.woff2'); }\n" })).toEqual(['app/own.css']);
    // The module, a face for something else, and a comment.
    expect(named(id, { 'app/layout.tsx': "import { face } from '@/styles/face';\nexport default () => <html className={face.variable} />;\n" })).toBeNull();
    expect(named(id, { 'app/layout.tsx': `${local}const mono = localFont({ src: './mono.woff2', variable: '--font-code' });\n// ${call}` })).toBeNull();
  });

  it('names a stylesheet of the team’s that sets a computed corner, or a button’s fill without its colour', () => {
    const corners = (css: string) => named('corners-computed', { 'src/own.css': css }), fill = (css: string) => named('main-button-from-pigment', { 'src/own.css': css });
    expect(corners(':root { --radius-md: 4px }')).toEqual(['src/own.css']);
    expect(corners(':root { --radius-control: 4px; --radius-full: 0; padding: var(--radius-md) } /* --radius-md: 4px */')).toBeNull();
    expect(named('corners-computed', { 'app/globals.before.css': '@theme { --radius-lg: 4px }' })).toBeNull();
    expect(fill('.a { --accent-fill: #123456 }')).toEqual(['src/own.css']);
    expect(fill('.a { --accent-fill: #123456; --pigment: #123456 } .b { background: var(--accent-fill) }')).toBeNull();
  });

  it('send a layout to the module that exists, and no older migration sends one to the file', () => {
    expect(fs.readFileSync(path.join(ROOT, 'src/styles/face.ts'), 'utf8')).toMatch(/^export const face = /m);
    for (const id of ['self-hosted-fonts', 'layout-face-and-ground', 'layout-face-module']) { expect(byId(id).instructions, id).toContain("import { face } from '@/styles/face';"); expect(byId(id).instructions, id).not.toMatch(/localFont\(\{/); }
  });
});
