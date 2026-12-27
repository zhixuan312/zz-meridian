/**
 * `zz-meridian learn …`: a brand is learned once, from its own material, into a folder every dashboard made after wears.
 * It reads its own flags, since an address and several files are its arguments. Reading, checking and drawing are the
 * scripts of the package's own copy of Meridian (`scripts/learn/`); keeping a brand on this computer is `store.ts`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from './files.js';
import { homeOf, keep, kept, nameFault, setDefault } from './store.js';
import { runTool } from './tool.js';

/** Meridian's own pages, captured, which a brand is shown on. They are the package's and no project's. */
const SPECIMEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'specimen');
const CALL = `npx zz-meridian@${VERSION} learn`;

const HELP = `zz-meridian learn: a brand's look, learned once and worn by every dashboard after

  ${CALL} <address or file>... --out <folder> [--brand <name>] [--product <address or picture>]...
      [--logo <svg> [--logo-dark <svg>]] [--icon <svg> [--icon-ground <colour>]] [--font "<face>=<file>@<weights>"]...
      Read a website, pictures, .pptx, .docx and .pdf files, all at once, into <folder>. --product is the brand's own
      product at work, which counts for more than a campaign's page. Asked again with the same folder, it keeps every
      value that was given or chosen there; with --out alone it works from what the folder already holds.

  ${CALL} check <folder>
      Name everything that is not finished. Exit code 0 only when nothing is.

  ${CALL} show <folder> [--out <file.html>]
      Draw the brand's own pages beside a dashboard in its look, with every value and where it came from: one file, which
      opens with no network.

  ${CALL} use <folder> [--as <name>]
      Check the brand, keep it on this computer, and make it what a new dashboard wears.

  ${CALL} list
      The brands kept on this computer.

An address, a picture and the drawing need Google Chrome (CHROME names another copy); .pptx, .docx and .pdf are read without it.`;

const fail = (why: string): number => { console.error(`zz-meridian learn: ${why}`); return 1; };
const isFolder = (at: string) => fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** A folder given to a command, or the sentence that says what is wrong with what was given. */
function folderOf(command: string, args: string[]): string | { error: string } {
  const [folder, ...rest] = args;
  if (!folder || folder.startsWith('-')) return { error: `${command} needs the folder of a brand: ${CALL} ${command} <folder>` };
  if (rest.length) return { error: `${command}: unexpected argument ${JSON.stringify(rest[0])}` };
  return isFolder(folder) ? folder : { error: `${folder} is not a folder here` };
}

function keepBrand(args: string[]): number {
  const at = args.indexOf('--as'), named = at < 0 ? undefined : args[at + 1];
  if (at >= 0 && (named === undefined || named.startsWith('-'))) return fail('--as needs a name');
  const folder = folderOf('use', at < 0 ? args : args.toSpliced(at, 2));
  if (typeof folder !== 'string') return fail(folder.error);
  // Checked before anything is kept: a brand with a fault would stop every dashboard after it.
  const checked = runTool('scripts/learn/check.ts', [path.resolve(folder)], { quiet: true });
  if (checked.status !== 0) { console.error(checked.stdout.trim() || checked.stderr.trim()); return fail(`${folder} is not finished, and was not kept`); }
  const brand = String((JSON.parse(fs.readFileSync(path.join(folder, 'brand.json'), 'utf8')) as { brand?: unknown }).brand ?? '');
  const name = named ?? (brand.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40).replace(/-+$/, ''));
  if (!name) return fail(`${brand || 'this brand'} has no letter from a to z to be kept under: give it a short name with --as, and nothing was kept until then`);
  const fault = nameFault(name);
  if (fault) return fail(`${fault}${named === undefined ? ', with --as' : ''}`);
  const before = kept().some((k) => k.name === name), place = keep(path.resolve(folder), name);
  setDefault(name);
  console.log(`${brand} is kept as ${name}${before ? ', in place of the one of that name' : ''}, in ${place}.\nEvery dashboard made on this computer now wears it. Another look: create <dir> --look <name|folder|ours>.`);
  return 0;
}

function list(): number {
  const all = kept();
  if (!all.length) { console.log(`No brand is kept on this computer (${homeOf()}). ${CALL} <address or file>... --out <folder> learns one.`); return 0; }
  const wide = Math.max(...all.map((k) => k.name.length));
  for (const k of all) console.log(`${k.name.padEnd(wide)}  ${k.folder}${k.isDefault ? '   a new dashboard wears it' : ''}`);
  if (!all.some((k) => k.isDefault)) console.log(`A new dashboard wears Meridian's own look: ${CALL} use <folder> chooses one of these.`);
  return 0;
}

export function learn(args: string[]): number {
  const [command, ...rest] = args;
  try {
    if (command === undefined || command === '--help' || command === '-h' || command === 'help') { console.log(HELP); return command === undefined ? 1 : 0; }
    if (command === 'list') return rest.length ? fail(`list: unexpected argument ${JSON.stringify(rest[0])}`) : list();
    if (command === 'use') return keepBrand(rest);
    if (command === 'check') {
      const folder = folderOf('check', rest);
      return typeof folder === 'string' ? runTool('scripts/learn/check.ts', [path.resolve(folder)]).status : fail(folder.error);
    }
    if (command === 'show') return runTool('scripts/learn/show.ts', [...rest, '--specimen', SPECIMEN]).status;
    return runTool('scripts/learn/index.ts', [...args, '--specimen', SPECIMEN, '--command', CALL]).status;
  } catch (e) { return fail((e as Error).message); }
}
