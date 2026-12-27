/**
 * The brands this computer has learned: `~/.zz-meridian/brands/<name>/`, with the default's name in
 * `~/.zz-meridian/default`. `MERIDIAN_HOME` moves both. A project never reads this folder after it is made: it holds its
 * own copy of the brand it wears (`look.ts`), so it builds and updates on a computer that never learned the brand.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const homeOf = (): string => path.resolve(process.env.MERIDIAN_HOME || path.join(os.homedir(), '.zz-meridian'));
const brandsOf = () => path.join(homeOf(), 'brands');
const defaultFile = () => path.join(homeOf(), 'default');

/** Why a word cannot name a kept brand, or null. The name becomes a folder's name and is typed after `--look`. */
export function nameFault(name: string): string | null {
  if (name === 'ours') return '"ours" is Meridian\'s own look: choose another name';
  if (!/^[a-z0-9-]{1,40}$/.test(name) || !/[a-z0-9]/.test(name) || name.startsWith('-')) return `${JSON.stringify(name)} is not a name: use a to z, 0 to 9 and hyphens, at most 40, and begin with a letter or a digit`;
  return null;
}

export type Kept = { name: string; folder: string; isDefault: boolean };

const isFolder = (at: string) => fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** Every brand kept on this computer, by name. */
export function kept(): Kept[] {
  if (!isFolder(brandsOf())) return [];
  const chosen = defaultName();
  return fs.readdirSync(brandsOf()).filter((name) => nameFault(name) === null && isFolder(path.join(brandsOf(), name))).sort()
    .map((name) => ({ name, folder: path.join(brandsOf(), name), isDefault: name === chosen }));
}

/** Copies the regular files of a folder: a link could lead out of it, and a dot file is a tool's or the system's. */
function copyPlain(from: string, to: string): void {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) copyPlain(path.join(from, e.name), path.join(to, e.name));
    else if (e.isFile()) fs.copyFileSync(path.join(from, e.name), path.join(to, e.name));
  }
}

/**
 * Keeps a brand's folder under a name, replacing the one of that name, and returns where it stands. The copy is made
 * whole beside its place and then takes it by a rename, so a run that stops half way leaves the brand that was there.
 * The folder may be the kept one itself. The caller has checked the brand.
 */
export function keep(folder: string, name: string): string {
  const fault = nameFault(name);
  if (fault) throw new Error(fault);
  if (!isFolder(folder)) throw new Error(`${folder} is not a folder`);
  const place = path.join(brandsOf(), name);
  fs.mkdirSync(brandsOf(), { recursive: true });
  const work = fs.mkdtempSync(path.join(brandsOf(), `.${name}-`));
  try {
    const fresh = path.join(work, 'new'), before = path.join(work, 'old');
    copyPlain(fs.realpathSync(folder), fresh);
    const replaces = fs.existsSync(place);
    if (replaces) fs.renameSync(place, before);
    try { fs.renameSync(fresh, place); } catch (e) { if (replaces) fs.renameSync(before, place); throw e; }
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
  return place;
}

/** The name in the `default` file, as it stands: `lookOf` says when it names nothing. */
export function defaultName(): string | null {
  const file = defaultFile();
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? fs.readFileSync(file, 'utf8').trim() || null : null;
}

/** Makes a kept brand the one `create` wears when nobody says which. */
export function setDefault(name: string): void {
  const fault = nameFault(name);
  if (fault) throw new Error(fault);
  if (!isFolder(path.join(brandsOf(), name))) throw new Error(`no brand called ${name} is kept on this computer${known()}`);
  const fresh = `${defaultFile()}.${process.pid}`;
  try { fs.writeFileSync(fresh, `${name}\n`); fs.renameSync(fresh, defaultFile()); } finally { fs.rmSync(fresh, { force: true }); }
}

const known = () => { const names = kept().map((k) => k.name); return names.length ? ` (kept here: ${names.join(', ')})` : ' (none is kept here)'; };

/** What `--look` names: a kept name, a folder, or `ours`. */
export type Look = { name: string; folder: string; isDefault: boolean } | 'ours' | null;

/** A folder's own name as a brand's: the last part of its path, in the letters a name may hold. */
const nameFrom = (folder: string) => {
  const name = path.basename(folder).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40).replace(/-+$/, '');
  return nameFault(name) ? 'brand' : name;
};

/**
 * Reads `--look`. Left out, it is the default of this computer where `useDefault`, else null: nothing was asked. A bare
 * word is a kept name before it is a folder; a path (`./stripe`) is always a folder. It finds the brand and does not
 * check it. Throws one sentence a person can act on.
 */
export function lookOf(value: string | undefined, { cwd, useDefault }: { cwd: string; useDefault: boolean }): Look {
  if (value === 'ours') return 'ours';
  if (value === undefined) {
    const name = useDefault ? defaultName() : null;
    if (name === null) return null;
    const found = kept().find((k) => k.name === name);
    if (!found) throw new Error(`the default brand of this computer is ${JSON.stringify(name)}, and ${brandsOf()} holds no such brand. Choose one with zz-meridian learn use <folder>, or pass --look ours for Meridian's own look`);
    return { name, folder: found.folder, isDefault: true };
  }
  if (!value.trim()) throw new Error('--look needs the name of a kept brand, a folder, or ours');
  const byName = kept().find((k) => k.name === value);
  if (byName) return { name: byName.name, folder: byName.folder, isDefault: byName.isDefault };
  const folder = path.resolve(cwd, value);
  if (isFolder(folder)) return { name: nameFrom(folder), folder, isDefault: false };
  throw new Error(`--look ${JSON.stringify(value)} is no brand kept on this computer${known()} and no folder in ${cwd}`);
}
