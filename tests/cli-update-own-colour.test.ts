// @vitest-environment node
// Named cli-* so the payload leaves it out: it tests the package's own update, which no project carries.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sha256 } from '../cli/src/files.ts';
import { start, type Context, type Release } from '../cli/src/session.ts';

const SHIPPED = ['meridian', 'azurite', 'verdigris', 'cobalt-violet', 'ink'];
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
function project(o: { name: string; recorded: Record<string, string>; config: string; tokens?: Record<string, string> }) {
  const root = mk();
  put(root, {
    '.meridian/manifest.json': JSON.stringify({ version: '0.42.1', route: 'create', brand: o.recorded, files: {} }, null, 2) + '\n',
    'src/app.config.ts': `export const app = {\n  name: 'Acme',\n  accent: '${o.config}' as const,\n};\n`,
  });
  if (o.tokens) put(root, o.tokens);
  return root;
}

function run(root: string, o: { mode?: 'dry-run' | 'update'; target?: (brand: Record<string, string>) => Release; shipped?: string[] | undefined } = {}) {
  const lines: string[] = [];
  let asked: Record<string, string> | undefined;
  const base = release('0.42.1');
  const ctx: Context = {
    root,
    version: '0.43.0',
    targetIntegrity: 'sha512-test',
    targetAccents: () => o.shipped ?? SHIPPED,
    source: () => base,
    target: (m) => { asked = m.brand; return o.target ? o.target(m.brand) : release('0.43.0'); },
    run: () => ({ status: 0, output: '' }),
    log: (l) => lines.push(l),
  };
  const code = start(ctx, { dryRun: o.mode !== 'update', allowDirty: true, install: false, verbose: false });
  return { code, lines, asked };
}

describe('an update carries a dropped accent over as the project’s own', () => {
  it('reads hue and chroma from the project’s token file when the manifest recorded the accent', () => {
    const root = project({ name: 'recorded', recorded: { name: 'Acme', accent: 'jade' }, config: 'jade', tokens: { 'tokens/accent.jade.tokens.json': token(162, 0.11) } });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hue: '162', chroma: '0.11', 'accent-name': 'jade' });
  });

  it('does the same when only src/app.config.ts names it', () => {
    const root = project({ name: 'unset', recorded: { name: 'Acme' }, config: 'graphite', tokens: { 'tokens/accent.graphite.tokens.json': token(275, 0) } });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hue: '275', chroma: '0', 'accent-name': 'graphite' });
  });

  it('leaves src/app.config.ts untouched and writes nothing on a refusal when the colour cannot pass', () => {
    const root = project({ name: 'jade', recorded: { name: 'Acme', accent: 'jade' }, config: 'jade', tokens: { 'tokens/accent.jade.tokens.json': token(162, 0.11) } });
    const config = read(root, 'src/app.config.ts');
    const r = run(root, { mode: 'update', target: () => { throw new Error('replayed create exited with 1: the accent still fails contrast:\nFAIL light jade 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label'); } });
    expect(r.code).toBe(1);
    const text = r.lines.join('\n');
    expect(text).toContain('FAIL light jade 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label');
    expect(text).toContain('npx zz-meridian@0.43.0 brand --hue 162 --chroma 0.11 --accent-name jade');
    expect(text).toContain('nothing was written');
    expect(read(root, 'src/app.config.ts')).toBe(config);
    expect(fs.existsSync(path.join(root, '.meridian/update'))).toBe(false);
  });

  it('names the failing pair and one command for a --hex project too', () => {
    const root = project({ name: 'hex', recorded: { name: 'Acme', hex: '#C040C0' }, config: 'brand', tokens: { 'tokens/accent.brand.tokens.json': token(330, 0.2) } });
    const r = run(root, { mode: 'update', target: () => { throw new Error('replayed create exited with 1: the accent still fails contrast:\nFAIL light brand 4.40:1 (needs 4.5)  on-fill on accent-fill at the stop 0: primary button label'); } });
    expect(r.code).toBe(1);
    expect(r.lines.join('\n')).toContain('npx zz-meridian@0.43.0 brand --hue 330 --chroma 0.2');
    expect(fs.existsSync(path.join(root, '.meridian/update'))).toBe(false);
  });

  it('replays a carried accent unchanged on the next update, without reading its token file', () => {
    const root = project({ name: 'next', recorded: { name: 'Acme', hue: '162', chroma: '0.11', 'accent-name': 'jade' }, config: 'jade' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hue: '162', chroma: '0.11', 'accent-name': 'jade' });
  });

  it('leaves a --hex project on its hex colour', () => {
    const root = project({ name: 'hex-keep', recorded: { name: 'Acme', hex: '#E4572E' }, config: 'brand' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', hex: '#E4572E' });
  });

  it('takes a shipped accent named in app.config over a dropped one recorded in the manifest', () => {
    const root = project({ name: 'shipped', recorded: { name: 'Acme', accent: 'jade' }, config: 'azurite' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', accent: 'azurite' });
  });

  it('does not carry an accent the release still ships', () => {
    const root = project({ name: 'still', recorded: { name: 'Acme', accent: 'azurite' }, config: 'azurite' });
    const r = run(root);
    expect(r.code, r.lines.join('\n')).toBe(0);
    expect(r.asked).toEqual({ name: 'Acme', accent: 'azurite' });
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
