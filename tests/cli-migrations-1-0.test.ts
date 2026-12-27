import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { RELEASE_MIGRATIONS, releaseMigrations } from '../cli/src/migrations.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURE = path.join(ROOT, 'cli/test/fixture-0.44.1');
const IDS = ['button-danger-removed', 'records-skeleton-filters-removed', 'key-value-columns-two-removed', 'layout-face-and-ground', 'shell-alerts-in-rail', 'page-lead-removed', 'record-beside-removed'];
const LEAD = 'page-lead-removed';
const BESIDE = 'record-beside-removed';
const REVENUE_LOGIC = 'src/logic/revenue-context.ts';
const USAGE_LOGIC = 'src/logic/usage-parts.ts';
const HOME_LOADING = 'app/(dashboard)/(home)/loading.tsx';
const USAGE_PAGE = 'app/(dashboard)/usage/page.tsx';
const REQUEST = 'src/views/request.tsx';
// The destructive fill's two names, put together here so that this file, which the release's own tree holds, does not read them.
const FILL = ['critical', 'fill'].join('-');
const LABEL = ['on', 'critical'].join('-');
/** The files of 0.44.1 that kept the line under a title: four pages, which import its room, and their loading states, which pass it. */
const LEAD_FILES = ['(home)', 'business', 'engineering', 'usage'].flatMap((p) => [`app/(dashboard)/${p}/loading.tsx`, `app/(dashboard)/${p}/page.tsx`]).sort();
const LAYOUT = 'app/layout.tsx';
const DASHBOARD = 'app/(dashboard)/layout.tsx';
const tmp: string[] = [];
afterAll(() => { for (const dir of tmp) fs.rmSync(dir, { recursive: true, force: true }); });

type Change = (rel: string, text: string) => string;

/** The files of 0.44.1 as a project: each `<path>.txt` of the fixture written at `<path>`, after `change`. */
function project(change: Change = (_, text) => text): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-mig-1-0-'));
  tmp.push(root);
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(path.join(FIXTURE, dir), { withFileTypes: true })) {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) { walk(rel); continue; }
      const out = rel.replace(/\.txt$/, '');
      fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
      fs.writeFileSync(path.join(root, out), change(out, fs.readFileSync(path.join(FIXTURE, rel), 'utf8')));
    }
  };
  walk('');
  return root;
}

/** The seven migrations a project gets, each with the paths it names, sorted. */
const reported = (root: string, source = '0.44.1', target = '1.0.0') =>
  Object.fromEntries(releaseMigrations(root, source, target).filter((m) => IDS.includes(m.id)).map((m) => [m.id, [...m.paths].sort()]));

/** The edits the seven migrations ask for, made on the files of 0.44.1. */
const edited: Change = (rel, text) => {
  let out = text
    .replace(/variant="danger"/g, 'variant="primary"')
    .replace(/(<RecordsSkeleton\b[^>]*?) filters=\{false\}/g, '$1')
    .replace(/^\s*columns=\{2\}\n/gm, '')
    // The line under a title: the page's `description` and the function that computed it, and the room in the loading
    // state. The workspace's `audience` stays where it is: nothing breaks on it.
    .replace(/\n\s*description=\{\n\s*<Suspense fallback=\{<LeadRoom \/>\}>\n[^\n]*\n\s*<\/Suspense>\n\s*\}/, '')
    .replace(/\nasync function Lead\([\s\S]*?\n\}\n/, '\n')
    .replace('import { Busy, LeadRoom } from', 'import { Busy } from')
    .replace(/^\s*lead\n/m, '')
    .replace(' lead meta=', ' meta=')
    // The option `record` lost: the call keeps everything else it passed.
    .replace(/, beside: true \}/g, ' }');
  if (rel === LAYOUT) {
    out = out
      .replace(/^const sans = .*$/m, "const sans = localFont({ src: '../src/styles/fonts/Sora-Variable.woff2', weight: '100 800', variable: '--font-face-sans', display: 'swap' });")
      .replace(/^const mono = .*\n/m, '')
      .replace(' ${mono.variable}', '')
      .replace(/Geist and Geist Mono from geist@1\.8\.2/, 'Sora')
      .replace(/color: '#EDF0F8' \},.*$/m, "color: groundOf('light') },")
      .replace(/color: '#090A0F' \},.*$/m, "color: groundOf('dark') },");
  }
  if (rel === DASHBOARD) out = out.replace('tools={<ShellAlerts alerts={alerts} />}', 'tools={<ShellAlerts alerts={alerts} />} alerts={<ShellAlerts alerts={alerts} rail />}');
  return out;
};

describe('the migrations of 1.0.0', () => {
  it('are the seven the release names, each since 1.0.0 and reported once', () => {
    for (const id of IDS) {
      const m = RELEASE_MIGRATIONS.find((x) => x.id === id);
      expect(m, id).toBeDefined();
      expect(m!.since, id).toBe('1.0.0');
      expect(m!.recurring ?? false, id).toBe(false);
      expect(m!.summary.length, id).toBeGreaterThan(20);
      expect(m!.instructions.length, id).toBeGreaterThan(80);
    }
    expect(RELEASE_MIGRATIONS.filter((m) => m.since === '1.0.0').map((m) => m.id).sort()).toEqual([...IDS].sort());
  });

  it('each names the files of 0.44.1 it holds for, and no other', () => {
    expect(reported(project())).toEqual({
      'button-danger-removed': ['src/views/keys.tsx'],
      'records-skeleton-filters-removed': ['app/(dashboard)/keys/loading.tsx', 'app/(dashboard)/members/loading.tsx', 'app/(dashboard)/requests/loading.tsx', 'app/(dashboard)/requests/page.tsx'],
      'key-value-columns-two-removed': ['src/views/customer.tsx', 'src/views/request.tsx'],
      'layout-face-and-ground': [LAYOUT],
      'shell-alerts-in-rail': [DASHBOARD],
      [LEAD]: LEAD_FILES,
      [BESIDE]: [REVENUE_LOGIC, USAGE_LOGIC],
    });
  });

  it('none holds once the edits are made', () => {
    expect(reported(project(edited))).toEqual({});
  });

  it('the layout is named for each of its causes alone', () => {
    const onlyGrounds: Change = (rel, text) => (rel === LAYOUT ? edited(rel, text).replace("groundOf('light')", "'#edf0f8'").replace("groundOf('dark')", "'#090A0F'") : edited(rel, text));
    expect(reported(project(onlyGrounds))).toEqual({ 'layout-face-and-ground': [LAYOUT] });
    const onlyFiles: Change = (rel, text) => (rel === LAYOUT ? edited(rel, text).replace('Sora-Variable.woff2', 'Geist-Variable.woff2') : edited(rel, text));
    expect(reported(project(onlyFiles))).toEqual({ 'layout-face-and-ground': [LAYOUT] });
    const hosted = (variable: string): Change => (rel, text) => (rel === LAYOUT
      ? edited(rel, text).replace("import localFont from 'next/font/local';", "import { Inter } from 'next/font/google';").replace(/^const sans = .*$/m, "const sans = Inter({ subsets: ['latin'], variable: '--font-face-sans' });").replace(/--font-face-(?:sans|mono)/g, variable)
      : edited(rel, text));
    expect(reported(project(hosted('--font-face-sans')))).toEqual({ 'layout-face-and-ground': [LAYOUT] });
    expect(reported(project(hosted('--font-brand')))).toEqual({});
    // Sora from the folder as the product's face, and a second face of the team's own from Google: not this migration's.
    const mixed: Change = (rel, text) => (rel === LAYOUT
      ? edited(rel, text).replace("import localFont from 'next/font/local';", "import localFont from 'next/font/local';\nimport { Inter } from 'next/font/google';\nconst brand = Inter({ subsets: ['latin'], variable: '--font-brand' });")
      : edited(rel, text));
    expect(reported(project(mixed))).toEqual({});
  });

  it('a shell handed its props by a spread, or handed no tools, is not named', () => {
    const spread: Change = (rel, text) => (rel === DASHBOARD ? text.replace('<AppShell rail=', '<AppShell {...frame} rail=') : edited(rel, text));
    expect(reported(project(spread))).toEqual({});
    const bare: Change = (rel, text) => (rel === DASHBOARD ? text.replace(' tools={<ShellAlerts alerts={alerts} />}', '') : edited(rel, text));
    expect(reported(project(bare))).toEqual({});
  });

  it('the line under a title is named for each of its causes alone, and for nothing else called the same', () => {
    const only = (kept: string): Change => (rel, text) => (rel === kept ? text : edited(rel, text));
    // A loading state that still keeps the room, and a page that still imports it.
    expect(reported(project(only(HOME_LOADING)))).toEqual({ [LEAD]: [HOME_LOADING] });
    expect(reported(project(only(USAGE_PAGE)))).toEqual({ [LEAD]: [USAGE_PAGE] });
    // A page's own line under its title, with no room of the release's: the page's to keep.
    const ownLine: Change = (rel, text) => (rel === USAGE_PAGE ? edited(rel, text).replace('name="Usage"', 'name="Usage" description="Requests, errors and latency."') : edited(rel, text));
    expect(reported(project(ownLine))).toEqual({});
    // A workspace's audience still read, `lead` on another part, a variable of that name, and the room's name in a
    // comment: none is the room, and none breaks.
    const namesakes: Change = (rel, text) => (rel === USAGE_PAGE
      ? `${edited(rel, text)}\n// LeadRoom is gone.\nexport const who = workspaces.business.audience;\nconst lead = who.length;\nexport function Other() { return <Standalone lead={lead} />; }\n`
      : edited(rel, text));
    expect(reported(project(namesakes))).toEqual({});
  });

  it('the option `record` lost is named where a call still passes it, however the call is written, and nowhere else', () => {
    const only = (kept: string): Change => (rel, text) => (rel === kept ? text : edited(rel, text));
    expect(reported(project(only(REVENUE_LOGIC)))).toEqual({ [BESIDE]: [REVENUE_LOGIC] });
    expect(reported(project(only(USAGE_LOGIC)))).toEqual({ [BESIDE]: [USAGE_LOGIC] });
    // The function under another name, the option in its short form, and the module taken whole.
    const renamed: Change = (rel, text) => (rel === USAGE_LOGIC ? text.replace('periods, record, type Fact', 'periods, record as highest, type Fact').replace(/\brecord\(/g, 'highest(') : edited(rel, text));
    expect(reported(project(renamed))).toEqual({ [BESIDE]: [USAGE_LOGIC] });
    const short: Change = (rel, text) => (rel === USAGE_LOGIC ? `${edited(rel, text)}\nconst beside = true;\nexport const again = record([1, 2], { needs: 1, what: 'day', format: String, beside });\n` : edited(rel, text));
    expect(reported(project(short))).toEqual({ [BESIDE]: [USAGE_LOGIC] });
    const whole: Change = (rel, text) => (rel === REQUEST ? `${edited(rel, text)}\nimport * as facts from '@/lib/facts';\nexport const again = facts.record([1, 2], { needs: 1, what: 'day', format: String, beside: true });\n` : edited(rel, text));
    expect(reported(project(whole))).toEqual({ [BESIDE]: [REQUEST] });
    // The word in a comment, in the text a call passes, as a name of the file's own, and on a `record` of another
    // module: none is the option.
    const namesakes: Change = (rel, text) => {
      if (rel === USAGE_LOGIC) return `${edited(rel, text)}\n// record(values, { beside: true }) is gone.\nconst beside = true;\nexport const other = { beside, line: record([1, 2], { needs: 1, what: 'figure beside: the card', format: String }) };\n`;
      if (rel === REQUEST) return `${edited(rel, text)}\nimport { record } from './records';\nexport const kept = record([1, 2], { beside: true });\n`;
      return edited(rel, text);
    };
    expect(reported(project(namesakes))).toEqual({});
    const m = RELEASE_MIGRATIONS.find((x) => x.id === BESIDE)!;
    expect(`${m.summary} ${m.instructions}`).toContain('`beside`');
    expect(m.instructions).toContain('src/lib/facts.ts');
  });

  it('the destructive button\'s fill, read by a style of the team\'s own, is named with the button', () => {
    const fill: Change = (rel, text) => (rel === REQUEST ? `${edited(rel, text)}\nexport const destroy = 'bg-(--${FILL}) text-(--${LABEL})';\n` : edited(rel, text));
    expect(reported(project(fill))).toEqual({ 'button-danger-removed': [REQUEST] });
    const label: Change = (rel, text) => (rel === REQUEST ? `${edited(rel, text)}\nexport const mark = { color: 'var(--${LABEL})' };\n` : edited(rel, text));
    expect(reported(project(label))).toEqual({ 'button-danger-removed': [REQUEST] });
    // The status colours that stay are not the fill.
    const stays: Change = (rel, text) => (rel === REQUEST ? `${edited(rel, text)}\nexport const mark = 'text-critical bg-critical-tint text-critical-ink';\n` : edited(rel, text));
    expect(reported(project(stays))).toEqual({});
    const m = RELEASE_MIGRATIONS.find((x) => x.id === 'button-danger-removed')!;
    expect(`${m.summary} ${m.instructions}`).toContain(FILL);
    expect(`${m.summary} ${m.instructions}`).toContain(LABEL);
    expect(`${m.summary} ${m.instructions}`).toContain('on-pigment');
  });

  it('none holds for the release\'s own tree, nor for a project already on 1.0.0', () => {
    expect(reported(ROOT)).toEqual({});
    expect(reported(project(), '1.0.0', '1.0.1')).toEqual({});
  });

  it('the faces\' older migration names the one face too', () => {
    const fonts = RELEASE_MIGRATIONS.find((m) => m.id === 'self-hosted-fonts')!;
    const layout = RELEASE_MIGRATIONS.find((m) => m.id === 'layout-face-and-ground')!;
    for (const m of [fonts, layout]) expect(`${m.summary} ${m.instructions}`, m.id).toContain('Sora-Variable.woff2');
    expect(`${fonts.summary} ${fonts.instructions}`).not.toMatch(/Geist/);
    expect(`${fonts.summary} ${fonts.instructions}`).not.toMatch(/--font-face-mono['`"]? (?:its|their) face/);
  });
});
