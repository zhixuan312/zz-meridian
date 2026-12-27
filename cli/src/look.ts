/**
 * The brand a project wears. The project holds its own copy, `.meridian/brand/<name>-<digest>/`, committed with it, and
 * the manifest names that folder as `brand.look` (`ours` for Meridian's own look), so it builds and updates on a computer
 * that never learned the brand. The digest is of the copy's names and bytes: a copy is never rewritten, and an edited one
 * no longer answers to its name.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { inside, run, writeIn } from './files.js';
import { lookOf, nameFault, type Look } from './store.js';
import { runTool } from './tool.js';

const FOLDER = '.meridian/brand';
const COPY = /^\.meridian\/brand\/([a-z0-9][a-z0-9-]{0,39})-([0-9a-f]{12})$/;

/** Whether a manifest's `look` is a brand's folder, and not Meridian's own look or a manifest from before looks. */
export const wearsBrand = (look: string | undefined): look is string => look !== undefined && look !== 'ours';

/** The parts of a brand system a project keeps: its pictures of what was read stay with the person who learned it. */
const PART = /^(?:brand\.json|BRAND\.md|logo\.svg|logo-dark\.svg|icon\.svg|fonts\/[A-Za-z0-9][A-Za-z0-9._-]*)$/;
export type Files = Map<string, Buffer>;
export function filesOf(folder: string): Files {
  const out: Files = new Map();
  for (const dir of ['', 'fonts']) {
    const at = path.join(folder, dir);
    if (!fs.lstatSync(at, { throwIfNoEntry: false })?.isDirectory()) continue;
    for (const e of fs.readdirSync(at, { withFileTypes: true })) {
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isFile() && PART.test(rel)) out.set(rel, fs.readFileSync(path.join(at, e.name)));
    }
  }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** A text with its lines ended as this package writes them, and any other file as it is: a font holds a zero byte, and a text none. */
const evenLines = (bytes: Buffer): Buffer => (bytes.includes(0) ? bytes : Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1'));
const digestOf = (files: Files): string => {
  const h = createHash('sha256');
  for (const [rel, bytes] of files) h.update(`${rel}\0${createHash('sha256').update(bytes).digest('hex')}\n`);
  return h.digest('hex').slice(0, 12);
};

/** A brand ready to be put into a project: where its copy goes, and the bytes. */
export type Copy = { look: string; name: string; files: Files };
function copyOf(name: string, folder: string): Copy {
  const files: Files = new Map([...filesOf(fs.realpathSync(folder))].map(([rel, bytes]) => [rel, evenLines(bytes)])), digest = digestOf(files);
  // A project's own copy, given as a folder, already carries its digest in its name.
  const plain = name.endsWith(`-${digest}`) ? name.slice(0, -digest.length - 1) : name;
  return { look: `${FOLDER}/${plain}-${digest}`, name: plain, files };
}

/** Checks a folder as `learn check` does: an error that holds every fault, or what this release fills in it, as lines; none when nothing. */
export function filledIn(folder: string): string[] {
  const r = runTool('scripts/learn/check.ts', [folder], { quiet: true });
  const lines = `${r.stdout}${r.stderr}`.trim().split('\n').filter(Boolean);
  if (r.status !== 0) throw new Error(`${folder} is not a finished brand system:\n${lines.map((l) => `  ${l}`).join('\n')}`);
  return lines.slice(1);
}

/**
 * What was asked for: a brand, checked and ready to copy, Meridian's own look, or nothing. It writes nothing. `filled` is
 * what the release fills in a brand made for an older list of names, as lines to print.
 */
export type Asked = { copy: Copy; folder: string; isDefault: boolean; filled: string[] } | 'ours' | null;
export function askedLook(value: string | undefined, options: { cwd: string; useDefault: boolean }): Asked {
  const look: Look = lookOf(value, options);
  if (look === null || look === 'ours') return look;
  let filled: string[];
  try { filled = filledIn(look.folder); } catch (e) {
    throw new Error(look.isDefault && value === undefined
      ? `the default brand of this computer, ${look.name}, cannot be worn, and nothing was written: ${(e as Error).message}\nCorrect it, choose another with --look <name or folder>, or pass --look ours for Meridian's own look`
      : `--look: ${(e as Error).message}\nNothing was written.`);
  }
  return { copy: copyOf(look.name, look.folder), folder: look.folder, isDefault: look.isDefault, filled };
}

/** The project's own files the brand's typeface would write over. */
export function fontsInTheWay(folder: string, root: string): string[] {
  const r = runTool('scripts/learn/wear.ts', [folder, root], { quiet: true });
  if (r.status !== 0) throw new Error(r.stderr.trim() || 'the typeface of the brand could not be read');
  return r.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
}

/** The copy to lay, where a brand was asked for. */
export const copyIn = (asked: Asked): Copy | null => (asked && asked !== 'ours' ? asked.copy : null);

/** What the manifest records: the project's copy, or `ours`. */
export const recordedLook = (asked: Asked): string => copyIn(asked)?.look ?? 'ours';

/** The flags with the colour an icon stands on taken from the brand, where an icon is given beside it and its ground is not. */
export function withIconGround(brand: Record<string, string>, copy: Copy | null): Record<string, string> {
  const ground: unknown = copy && brand.icon && !brand['icon-ground'] ? JSON.parse(copy.files.get('brand.json')!.toString('utf8')).assets?.iconGround : null;
  return typeof ground === 'string' ? { ...brand, 'icon-ground': ground } : brand;
}

/** Lays a brand's files into a folder: a project, or the scratch folder of a replay. */
export function layCopy(root: string, { look, files }: Copy): void {
  for (const [rel, bytes] of files) writeIn(root, `${look}/${rel}`, bytes);
}

/**
 * The absolute folder of the copy a manifest names, once it is proven to be what was worn. A missing or an edited copy is
 * named and never worn: what a project looks like must follow from what it records.
 */
export function wornFolder(root: string, look: string): string {
  const m = COPY.exec(look);
  if (!m || nameFault(m[1]!)) throw new Error(`.meridian/manifest.json names ${JSON.stringify(look)} as the look, which is not a folder of ${FOLDER}/`);
  const folder = inside(root, look), files = filesOf(folder);
  const back = `Put it back from git (git checkout -- ${look}). To change the brand, change the folder it was learned into and run zz-meridian brand --look <folder>. Nothing was changed`;
  if (!files.size) throw new Error(`${look}, the brand this project wears, is missing. ${back}`);
  // A clone on Windows may end each line of a text with CRLF: the same words, so the same brand.
  if (digestOf(files) !== m[2] && digestOf(new Map([...files].map(([rel, bytes]) => [rel, evenLines(bytes)]))) !== m[2]) throw new Error(`${look}, the brand this project wears, was edited: its files are no longer the ones that were worn. ${back}`);
  return folder;
}

/** Whether a folder of the project is the copy its name says, whole. */
export function isIntact(root: string, look: string): boolean {
  try { wornFolder(root, look); return true; } catch { return false; }
}

/** The brand's name in a recorded look, for a sentence. */
export const lookName = (look: string): string => COPY.exec(look)?.[1] ?? look;

/** A note where the project's git ignores the copy: a computer that clones the project would lack the brand. */
export function ignoredNote(root: string, look: string): string | null {
  const r = run('git', ['check-ignore', '-q', `${look}/brand.json`], root, true);
  return r.status === 0 ? `git ignores ${look}: commit it with the project (git add -f ${look}), since every update reads it` : null;
}
