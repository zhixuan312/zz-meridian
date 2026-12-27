// @vitest-environment node
// Named cli-* so the payload leaves it out: it tests the package's own update, which no project carries.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sha256 } from '../cli/src/files.ts';
import { isNewer } from '../cli/src/update.ts';
import { rebrand } from '../cli/src/rebrand.ts';
import { start, type Context, type Release } from '../cli/src/session.ts';

const SHIPPED = ['meridian', 'azurite', 'verdigris', 'cobalt-violet', 'ink'];
/** The presets the releases before 0.43.0 ship: indigo is their default. */
const OLD_PRESETS = ['indigo', 'cobalt', 'jade', 'graphite'];
const releaseAccents = (version: string) => (isNewer('0.43.0', version) ? OLD_PRESETS : SHIPPED);
const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const mk = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-own-colour-')); tmp.push(d); return d; };
const put = (root: string, files: Record<string, string>) => {
  for (const [p, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), c); }
};
const read = (root: string, p: string) => fs.readFileSync(path.join(root, p), 'utf8');

function release(version: string, files: Record<string, string> = {}): Release {
  const tree = mk();
  put(tree, files);
  return { version, payload: Object.keys(files).sort(), tree, hashes: new Map(Object.entries(files).map(([p, c]) => [p, sha256(c)])), agents: null, changelog: `# Changelog\n\n## [${version}]\n\n- A test release.\n`, pkg: {} };
}

const token = (h: number, c: number) => JSON.stringify({
  accent: { 'accent-h': { $type: 'number', $value: h }, 'accent-c': { $type: 'number', $value: c } },
}, null, 2) + '\n';

/** A project on the recorded version with its own token file for the accent it uses; returns the root and the brand the target replay was asked for. */
function project(o: { name: string; recorded: Record<string, string>; config: string; tokens?: Record<string, string>; version?: string }) {
  const root = mk();
  put(root, {
    '.meridian/manifest.json': JSON.stringify({ version: o.version ?? '0.42.1', route: 'create', brand: o.recorded, files: {} }, null, 2) + '\n',
    'src/app.config.ts': `export const app = {\n  name: 'Acme',\n  accent: '${o.config}' as const,\n};\n`,
  });
  if (o.tokens) put(root, o.tokens);
  return root;
}

function run(root: string, o: { mode?: 'dry-run' | 'update'; target?: (brand: Record<string, string>) => Release; shipped?: string[] | undefined; sourceVersion?: string; version?: string } = {}) {
  const lines: string[] = [];
  let asked: Record<string, string> | undefined;
  const sourceVersion = o.sourceVersion ?? '0.42.1';
  const version = o.version ?? '0.43.0';
  const base = release(sourceVersion);
  const ctx: Context = {
    root,
    version,
    targetIntegrity: 'sha512-test',
    targetAccents: () => o.shipped ?? SHIPPED,
    source: () => base,
    target: (m) => { asked = m.brand; return o.target ? o.target(m.brand) : release(version); },
    run: () => ({ status: 0, output: '' }),
    log: (l) => lines.push(l),
  };
  const code = start(ctx, { dryRun: o.mode !== 'update', allowDirty: true, install: false, verbose: false });
  return { code, lines, asked };
}

const commandOf = (lines: string[]) => {
  const m = /Run `([^`]+)`/.exec(lines.join('\n'));
  if (!m) throw new Error(`no command in:\n${lines.join('\n')}`);
  return m[1]!;
};

/** Runs the named command's version and flags through `brand`'s real version guard; throws only past it. */
function passesVersionGuard(root: string, command: string) {
  const parts = command.split(' ');
  const at = parts.indexOf('brand');
  expect(at).toBeGreaterThan(0);
  const version = parts[1]!.replace(/^zz-meridian@/, '');
  const change: Record<string, string> = {};
  for (let i = at + 1; i < parts.length; i += 2) change[parts[i]!.replace(/^--/, '')] = parts[i + 1]!;
  if (change.accent && !releaseAccents(version).includes(change.accent)) throw new Error(`no accent "${change.accent}"; presets are ${releaseAccents(version).join(', ')}`);
  const lines: string[] = [];
  const ctx = {
    root,
    version,
    log: (l: string) => lines.push(l),
    replay: () => { throw new Error('past the version guard'); },
    brandConfig: (t: string) => t,
    defaults: { logo: null, icon: null },
  };
  try {
    rebrand(ctx, change, { allowDirty: true });
  } catch (e) {
    if ((e as Error).message === 'past the version guard') return { version, change };
    throw e;
  }
  throw new Error(`refused before the guard's replay: ${lines.join('\n')}`);
}

describe('an update carries a dropped accent over as the project’s own', () => {
  it('reads hue and chroma from the project’s token file when the manifest recorded the accent', () => {
    const root = project({ name: 'recorded', recorded: { name: 'Acme', accent: 'jade' }, config: 'jade', tokens: { 'tokens/accent.jade.tokens.json': token(162, 0.11) } });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hue: '162', chroma: '0.11', 'accent-name': 'jade', look: 'ours' });
  });

  it('does the same when only src/app.config.ts names it', () => {
    const root = project({ name: 'unset', recorded: { name: 'Acme' }, config: 'graphite', tokens: { 'tokens/accent.graphite.tokens.json': token(275, 0) } });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hue: '275', chroma: '0', 'accent-name': 'graphite', look: 'ours' });
  });

  it('leaves src/app.config.ts untouched and writes nothing on a refusal when the colour cannot pass', () => {
    const root = project({ name: 'jade', recorded: { name: 'Acme', accent: 'jade' }, config: 'jade', tokens: { 'tokens/accent.jade.tokens.json': token(162, 0.11) } });
    const config = read(root, 'src/app.config.ts');
    const r = run(root, { mode: 'update', target: () => { throw new Error('replayed create exited with 1: the accent still fails contrast:\nFAIL light jade 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label'); } });
    expect(r.code).toBe(1);
    const text = r.lines.join('\n');
    expect(text).toContain('FAIL light jade 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label');
    const command = commandOf(r.lines);
    expect(command).toBe('npx zz-meridian@0.42.1 brand --hue 162 --chroma 0.11');
    expect(text).toContain(`Run \`${command}\``);
    expect(text).toContain('The command renames the accent to `brand`.');
    expect(text).toContain('nothing was written');
    // 0.42.1 brands with hue and chroma; it refuses --accent-name, and brand refuses any version but the manifest's.
    expect(passesVersionGuard(root, command)).toEqual({ version: '0.42.1', change: { hue: '162', chroma: '0.11' } });
    expect(read(root, 'src/app.config.ts')).toBe(config);
    expect(fs.existsSync(path.join(root, '.meridian/update'))).toBe(false);
  });

  it('names the failing pair and one command for a --hex project too', () => {
    const root = project({ name: 'hex', recorded: { name: 'Acme', hex: '#C040C0' }, config: 'brand', tokens: { 'tokens/accent.brand.tokens.json': token(330, 0.2) } });
    const r = run(root, { mode: 'update', target: () => { throw new Error('replayed create exited with 1: the accent still fails contrast:\nFAIL light brand 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label'); } });
    expect(r.code).toBe(1);
    const command = commandOf(r.lines);
    expect(command).toBe('npx zz-meridian@0.42.1 brand --hue 330 --chroma 0.2');
    expect(passesVersionGuard(root, command)).toEqual({ version: '0.42.1', change: { hue: '330', chroma: '0.2' } });
    expect(r.lines.join('\n')).not.toContain('renames the accent');
    expect(fs.existsSync(path.join(root, '.meridian/update'))).toBe(false);
  });

  it('names the fallback preset on the installed CLI when there is no colour to read', () => {
    const root = project({ name: 'fallback', recorded: { name: 'Acme', hex: '#C040C0' }, config: 'brand' });
    const r = run(root, { mode: 'update', target: () => { throw new Error('replayed create exited with 1: the accent still fails contrast:\nFAIL light brand 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label'); } });
    expect(r.code).toBe(1);
    const command = commandOf(r.lines);
    expect(command).toBe('npx zz-meridian@0.42.1 brand --accent indigo');
    expect(passesVersionGuard(root, command)).toEqual({ version: '0.42.1', change: { accent: 'indigo' } });
  });

  it('names meridian as the fallback on a project whose release already ships it', () => {
    const root = project({ name: 'fallback-newer', version: '0.43.0', recorded: { name: 'Acme', hex: '#C040C0' }, config: 'brand' });
    const r = run(root, { mode: 'update', sourceVersion: '0.43.0', version: '0.44.0', target: () => { throw new Error('replayed create exited with 1: the accent still fails contrast:\nFAIL light brand 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label'); } });
    expect(r.code).toBe(1);
    const command = commandOf(r.lines);
    expect(command).toBe('npx zz-meridian@0.43.0 brand --accent meridian');
    expect(passesVersionGuard(root, command)).toEqual({ version: '0.43.0', change: { accent: 'meridian' } });
  });

  it('names --accent-name on a project whose CLI already has it', () => {
    const root = project({ name: 'newer', version: '0.43.0', recorded: { name: 'Acme', accent: 'jade' }, config: 'jade', tokens: { 'tokens/accent.jade.tokens.json': token(162, 0.11) } });
    const r = run(root, { mode: 'update', sourceVersion: '0.43.0', version: '0.44.0', target: () => { throw new Error('replayed create exited with 1: the accent still fails contrast:\nFAIL light jade 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label'); } });
    expect(r.code).toBe(1);
    const command = commandOf(r.lines);
    expect(command).toBe('npx zz-meridian@0.43.0 brand --hue 162 --chroma 0.11 --accent-name jade');
    expect(passesVersionGuard(root, command)).toEqual({ version: '0.43.0', change: { hue: '162', chroma: '0.11', 'accent-name': 'jade' } });
    expect(r.lines.join('\n')).not.toContain('renames the accent');
  });

  it('replays a carried accent unchanged on the next update, without reading its token file', () => {
    const root = project({ name: 'next', recorded: { name: 'Acme', hue: '162', chroma: '0.11', 'accent-name': 'jade' }, config: 'jade' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hue: '162', chroma: '0.11', 'accent-name': 'jade', look: 'ours' });
  });

  it('leaves a --hex project on its hex colour', () => {
    const root = project({ name: 'hex-keep', recorded: { name: 'Acme', hex: '#E4572E' }, config: 'brand' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hex: '#E4572E', look: 'ours' });
  });

  it('takes a shipped accent named in app.config over a dropped one recorded in the manifest', () => {
    const root = project({ name: 'shipped', recorded: { name: 'Acme', accent: 'jade' }, config: 'azurite' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', accent: 'azurite', look: 'ours' });
  });

  it('does not carry an accent the release still ships', () => {
    const root = project({ name: 'still', recorded: { name: 'Acme', accent: 'azurite' }, config: 'azurite' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', accent: 'azurite', look: 'ours' });
  });

  it('refuses, naming the missing token file and writing nothing, when the dropped accent has no colour to carry', () => {
    const root = project({ name: 'missing', recorded: { name: 'Acme', accent: 'jade' }, config: 'jade' });
    const r = run(root, { mode: 'update' });
    expect(r.code).toBe(1);
    expect(r.lines.join('\n')).toContain('tokens/accent.jade.tokens.json is missing');
    expect(r.lines.join('\n')).toContain('nothing was written');
    expect(r.asked).toBeUndefined();
    expect(fs.existsSync(path.join(root, '.meridian/update'))).toBe(false);
  });
});
