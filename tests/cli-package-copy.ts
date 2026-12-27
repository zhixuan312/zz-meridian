// Named cli-* so the payload leaves it out with the tests that use it; not a test, so vitest does not collect it.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PAYLOAD_EXCLUDE } from '../cli/scripts/build-payload.ts';
import { shippedPath } from '../cli/src/files.ts';
import { fill } from '../scripts/learn/rules.ts';
import { solve } from '../scripts/learn/solve.ts';
import { writeSystem, type BrandSystem, type Value, readList } from '../scripts/learn/system.ts';
import { bin } from '../scripts/lib/bin.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * The package as `npx` lays it, made from the working tree: compiled, with its payload, under a `node_modules` folder of
 * `at`, where Node strips no types. It never reads `cli/dist` or `cli/payload`, which are whatever was built last.
 * Returns the package's folder; `<folder>/dist/cli.js` is the command.
 */
export function packageCopy(at: string, version: string): string {
  const pkg = path.join(at, 'node_modules/zz-meridian'), payload = path.join(pkg, 'payload');
  fs.mkdirSync(payload, { recursive: true });
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\0');
  for (const f of new Set(files.filter((x) => x && !PAYLOAD_EXCLUDE.test(x)))) {
    if (!fs.lstatSync(path.join(ROOT, f), { throwIfNoEntry: false })?.isFile()) continue;
    fs.mkdirSync(path.dirname(path.join(payload, shippedPath(f))), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(payload, shippedPath(f)));
  }
  execFileSync(bin('tsc'), ['-p', path.join(ROOT, 'cli/tsconfig.json'), '--outDir', path.join(pkg, 'dist')], { cwd: ROOT, encoding: 'utf8' });
  fs.writeFileSync(path.join(pkg, 'package.json'), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(ROOT, 'cli/package.json'), 'utf8')), version }, null, 2)}\n`);
  return pkg;
}

/** The same package with another version number, for an update from one to the other. */
export function relabelled(pkg: string, at: string, version: string): string {
  const to = path.join(at, 'node_modules/zz-meridian');
  fs.cpSync(pkg, to, { recursive: true });
  fs.writeFileSync(path.join(to, 'package.json'), `${JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8')), version }, null, 2)}\n`);
  return to;
}

export type Said = { code: number; out: string };
/** Runs a program without blocking the test file, so independent runs go side by side. */
export const said = (cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) => new Promise<Said>((done) => {
  execFile(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (e, stdout, stderr) => done({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, out: `${stdout}${stderr}` }));
});

const given = (value: string | number): Value => ({ value, from: 'given' });
const drawing = (fill: string, box = '0 0 24 24') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><path fill="${fill}" d="M0 0h24v24H0z"/></svg>\n`;
/** A finished brand folder with its drawings, a picture of its evidence, and what a computer leaves beside them. */
export function brandFolder(at: string, change: (s: BrandSystem) => void = () => {}): string {
  const { system } = solve(fill({
    version: 1, names: readList().version, brand: 'Gadget', source: [{ kind: 'words', ref: 'a test', read: '2026-12-28' }],
    themes: { default: 'light', shown: ['light'], why: 'worked out from the light one' },
    light: { ground: given('#FBF7EF'), pigment: given('#0B6B4F'), accent: given('#0B6B4F') }, dark: {},
    both: { 'radius-control': given(2), 'radius-card': given(4), 'weight-title': given(700) },
    face: { name: 'Gadget Serif', from: 'given', standIn: 'Source Serif 4' },
    assets: { logo: 'logo.svg', logoDark: 'logo-dark.svg', icon: 'icon.svg', iconGround: '#0B6B4F' },
  }));
  change(system);
  writeSystem(at, system);
  fs.writeFileSync(path.join(at, 'BRAND.md'), '# Gadget\n');
  fs.mkdirSync(path.join(at, 'evidence'));
  fs.writeFileSync(path.join(at, 'evidence/site-1.png'), 'a picture');
  fs.writeFileSync(path.join(at, '.DS_Store'), 'left by the system');
  const { logo, logoDark, icon } = system.assets;
  for (const [name, text] of [[logo, drawing('#0B6B4F', '0 0 120 30')], [logoDark, drawing('#FFFFFF', '0 0 120 30')], [icon, drawing('#0B6B4F')]]) if (name) fs.writeFileSync(path.join(at, name), text!);
  return at;
}
/** Every file under a folder, by its bytes. */
export const bytesIn = (at: string): Record<string, string> => Object.fromEntries(fs.readdirSync(at, { recursive: true, encoding: 'utf8' }).filter((f) => fs.statSync(path.join(at, f)).isFile()).sort().map((f) => [f, fs.readFileSync(path.join(at, f)).toString('base64')]));
