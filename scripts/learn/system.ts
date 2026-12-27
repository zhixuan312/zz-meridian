/**
 * A brand's design system: one folder, `brand.json` with every value and where it came from, `BRAND.md`, and the files
 * the person gave. This file holds its format, reads and writes it, and names every fault in one.
 *
 * What a brand's material says of itself (a name, a reason with a name in it) is data: it is cleaned and cut before it is
 * kept, and it is never part of a path.
 */
import fs from 'node:fs';
import path from 'node:path';
import { STAND_INS, type StandIn } from './faces.ts';
import { parseXml, type XmlNode } from './lib/xml.ts';
import { chartFaults, misses, type Colours } from './solve.ts';

export type From = 'given' | 'read' | 'measured' | 'chosen' | 'derived' | 'ours';
/** `file` is a picture in `evidence/`. */
export type Seen = { file: string; share?: number; on?: string };
/** `value: null` is a name nobody has decided: the check refuses it. */
export type Value = { value: string | number | null; from: From; why?: string; seen?: Seen; stated?: string };
export type BrandSystem = {
  version: 1;
  /** The look's list it was made for: `version` of tokens/look.schema.json. */
  names: number;
  /** The brand, as it writes itself; a product keeps its own name in the project. */
  brand: string;
  source: { kind: 'site' | 'picture' | 'pptx' | 'docx' | 'pdf' | 'words'; ref: string; read: string }[];
  /** A theme that is not in `shown` was made by us as a whole, and `why` says from what. */
  themes: { default: 'light' | 'dark'; shown: ('light' | 'dark')[]; why?: string };
  light: Record<string, Value>;
  dark: Record<string, Value>;
  both: Record<string, Value>;
  /**
   * Exactly one of `standIn` and `files` says what is drawn. `name` is the brand's own typeface. `files` are in `fonts/`:
   * one that holds a range of weights, or one for each weight. `licence` is a file beside them, or a few words.
   */
  face: { name: string; from: From; why?: string; standIn?: StandIn; files?: { file: string; weights: [number, number] }[]; kind?: 'sans' | 'serif'; licence?: string };
  assets: { logo?: string; logoDark?: string; icon?: string; iconGround?: string };
};

// ---- the look's list, read as it stands ---------------------------------------------------------------------------

/** `since` is the version of the list that brought a name; a name without it was there when brands began (2). */
export type Name = { name: string; type: string; by: 'set' | 'computed'; group: string; words?: string[]; since?: number };
export type NameList = { version: number; names: Name[] };
export function readList(): NameList {
  return JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../tokens/look.schema.json'), 'utf8')) as NameList;
}
/** What a brand sets: a colour for each theme, everything else once. */
export const setNames = (list: NameList) => {
  const set = list.names.filter((n) => n.by === 'set');
  return { colours: set.filter((n) => n.type === 'color'), both: set.filter((n) => n.type !== 'color') };
};

// ---- words and names from outside ---------------------------------------------------------------------------------

/** Words as data: one line, no marks that a page or a document would act on, and no longer than `most`. */
export const plain = (raw: string, most = 280): string => raw.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').replace(/[<>`\\{}[\]|]/g, '').replace(/\s+/g, ' ').trim().slice(0, most).trim();
/** For whoever writes one of these words into a page. */
export const escapeHtml = (raw: string): string => raw.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---- reading and writing ------------------------------------------------------------------------------------------

export const FILE = 'brand.json';
/** What the outline of `BRAND.md` leaves for somebody who looks at the brand (`outline.ts`). */
export const TO_WRITE = 'TO WRITE:';
const LARGEST = { json: 1024 * 1024, svg: 512 * 1024, font: 4 * 1024 * 1024 };
export type Fault = { theme: 'light' | 'dark' | 'both' | null; name: string; fault: string };
const line = (f: Fault) => `${f.theme && f.theme !== 'both' ? `${f.theme} ` : ''}${f.name}: ${f.fault}`;
export const faultLines = (faults: Fault[]): string[] => faults.map(line);

/** A regular file of the folder, by a name of its own; null where it is missing, a link, or leads out. */
function fileIn(folder: string, name: string, most: number): Buffer | null {
  if (path.isAbsolute(name) || name.split(/[/\\]/).some((p) => p === '..' || p === '')) return null;
  let at = folder;
  for (const part of name.split('/')) { at = path.join(at, part); if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() !== false) return null; }
  const s = fs.statSync(at);
  return s.isFile() && s.size <= most ? fs.readFileSync(at) : null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** `brand.json` as it stands. What is not a brand system at all is said once; what is wrong inside one is `faultsIn`'s. */
export function readSystem(folder: string): { system: BrandSystem | null; faults: Fault[] } {
  const no = (fault: string) => ({ system: null, faults: [{ theme: null, name: FILE, fault }] });
  const bytes = fs.existsSync(folder) ? fileIn(folder, FILE, LARGEST.json) : null;
  if (!bytes) return no('there is none here, or it is a link or larger than 1 MB');
  let raw: unknown;
  try { raw = JSON.parse(bytes.toString('utf8')); } catch (e) { return no(`it is not JSON: ${plain((e as Error).message, 120)}`); }
  if (!isRecord(raw)) return no('it is not a brand system');
  if (raw.version !== 1) return no(`its version is ${plain(JSON.stringify(raw.version) ?? 'missing', 20)}, and this Meridian reads version 1`);
  const wrong = (['light', 'dark', 'both', 'themes', 'face', 'assets'] as const).filter((k) => !isRecord(raw[k]));
  if (wrong.length) return no(`"${wrong[0]}" is missing or not an object`);
  for (const part of ['light', 'dark', 'both'] as const) for (const [name, v] of Object.entries(raw[part] as object)) if (!isRecord(v)) return no(`"${part}.${plain(name, 40)}" is not a value with a source`);
  return { system: raw as BrandSystem, faults: [] };
}

/** Writes `brand.json` in the list's order, so that two runs over one brand write the same bytes. */
export function writeSystem(folder: string, system: BrandSystem, list = readList()): string {
  const { colours, both } = setNames(list);
  const sorted = (values: Record<string, Value>, names: Name[]) => Object.fromEntries([...names.map((n) => n.name).filter((n) => values[n]), ...Object.keys(values).filter((k) => !names.some((n) => n.name === k)).sort()].map((n) => [n, values[n]!]));
  const { version, names, brand, source, themes, face, assets } = system, file = path.join(folder, FILE);
  fs.mkdirSync(folder, { recursive: true });
  // One value to a line: a person reads this file and corrects it.
  const part = (values: Record<string, Value>, of: Name[]) => `{\n${Object.entries(sorted(values, of)).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }`;
  const rows = Object.entries({ version, names, brand: plain(brand, 80), source, themes }).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const text = `{\n${[...rows, `  "light": ${part(system.light, colours)}`, `  "dark": ${part(system.dark, colours)}`, `  "both": ${part(system.both, both)}`, `  "face": ${JSON.stringify(face)}`, `  "assets": ${JSON.stringify(assets)}`].join(',\n')}\n}\n`;
  fs.writeFileSync(file, text);
  return file;
}

// ---- the check ----------------------------------------------------------------------------------------------------

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const OKLCH = /^oklch\(\s*(0|1|0?\.\d+|1\.0+)\s+(\d*\.?\d+)\s+(\d+\.?\d*|\.\d+)\s*(?:\/\s*(0|1|0?\.\d+)\s*)?\)$/;
export const isColour = (v: unknown): v is string => typeof v === 'string' && (HEX.test(v) || OKLCH.test(v));
const RANGE: Record<string, [number, number, string]> = { fontWeight: [100, 900, 'a weight from 100 to 900'], dimension: [0, 9999, 'a length in px from 0 to 9999'] };
const TRACK: [number, number, string] = [-0.1, 0.1, 'a letter spacing in em from -0.1 to 0.1'];
const FROM: From[] = ['given', 'read', 'measured', 'chosen', 'derived', 'ours'];
const PICTURE = /^(?:evidence\/)?[a-z0-9][a-z0-9-]*\.(?:png|jpg|webp)$/;

/** Why a value is not one for its name, or null. */
export function notOne(n: Name, value: string | number): string | null {
  if (n.type === 'color') {
    if (!isColour(value)) return 'is not a colour: write it as #RRGGBB or oklch(L C H)';
    // The Tile's light is lit channel by channel (`declare` in scripts/tokens.ts).
    return n.name === 'spark' && !/^#[0-9a-f]{6}$/i.test(value) ? 'must be six hex digits, such as #E3B56D' : null;
  }
  if (n.words) return n.words.includes(String(value)) ? null : `is not one of ${n.words.join(', ')}`;
  const [low, high, what] = n.name.startsWith('track-') ? TRACK : RANGE[n.type] ?? [-Infinity, Infinity, 'a number'];
  return typeof value === 'number' && value >= low && value <= high ? null : `is not ${what}`;
}

function sourceFault(v: Value): string | null {
  if (!FROM.includes(v.from)) return `has no source: "from" is one of ${FROM.join(', ')}`;
  const said = typeof v.why === 'string' && v.why.trim().length > 0;
  if ((v.from === 'chosen' || v.from === 'derived') && !said) return `is ${v.from} and gives no reason ("why")`;
  if ((v.from === 'chosen' || v.from === 'measured') && !(isRecord(v.seen) && typeof v.seen.file === 'string')) return `is ${v.from} and names no picture ("seen")`;
  if (v.seen && !PICTURE.test(String(v.seen.file))) return 'names a picture that is not one of the evidence folder';
  return v.stated !== undefined && !isColour(v.stated) ? 'keeps a "stated" value that is not a colour' : null;
}

/** Every fault of the values themselves, and the names an older list did not have. */
export function faultsIn(system: BrandSystem, list = readList()): { faults: Fault[]; filled: string[] } {
  const faults: Fault[] = [], filled = new Set<string>(), { colours, both } = setNames(list);
  const add = (theme: Fault['theme'], name: string, fault: string) => faults.push({ theme, name, fault });
  if (!Number.isInteger(system.names) || system.names < 1) add(null, 'names', 'does not say which list of the look it was made for');
  else if (system.names > list.version) add(null, 'names', `is ${system.names}, a newer list than this Meridian's ${list.version}: update Meridian first`);
  if (typeof system.brand !== 'string' || !plain(system.brand)) add(null, 'brand', 'has no name');
  else if (plain(system.brand, 80) !== system.brand) add(null, 'brand', 'holds marks a name does not, or is longer than 80 letters');
  if (!Array.isArray(system.source) || !system.source.length) add(null, 'source', 'names nothing that was read');
  const { themes, face } = system, shown = Array.isArray(themes.shown) ? themes.shown : [];
  if (themes.default !== 'light' && themes.default !== 'dark') add(null, 'themes', 'has no default, light or dark');
  if (shown.length < 2 && !(typeof themes.why === 'string' && themes.why.trim())) add(null, 'themes', 'has a theme the brand does not show and no reason for how it was made ("why")');

  for (const theme of ['light', 'dark', 'both'] as const) {
    const names = theme === 'both' ? both : colours, values = system[theme], bad = new Set<string>();
    for (const n of names) {
      const v = values[n.name], wrong = (fault: string) => { bad.add(n.name); add(theme, n.name, fault); };
      if (!v) { if (n.since && n.since > system.names) filled.add(n.name); else wrong('is not set'); continue; }
      if (v.value === null || v.value === undefined || v.value === '') { wrong(`is unset${v.why ? `: ${plain(v.why)}` : ''}`); continue; }
      const fault = notOne(n, v.value);
      if (fault) { wrong(fault); continue; }
      const source = sourceFault(v);
      if (source) add(theme, n.name, source);
      if (theme !== 'both' && !shown.includes(theme) && (v.from === 'measured' || v.from === 'read')) add(theme, n.name, `is ${v.from} in a theme that was not shown: it is derived`);
    }
    if (system.names === list.version) for (const name of Object.keys(values)) if (!names.some((n) => n.name === name)) add(theme, plain(name, 40), 'is not a name of the look that a brand sets');
    if (theme === 'both') continue;
    // What is set and is a colour is measured; an undecided or a broken one is a fault already, and its pairs wait.
    const c: Colours = {};
    for (const n of colours) c[n.name] = values[n.name] && !bad.has(n.name) ? String(values[n.name]!.value) : null;
    for (const m of misses(theme, c)) add(theme, m.name, `reads ${m.ratio.toFixed(2)} to 1 on ${m.with} and needs ${m.min}: ${m.what}`);
    for (const f of chartFaults(theme, c)) add(theme, f.name, f.fault);
  }

  const from = !FROM.includes(face.from) ? 'has no source' : (face.from === 'chosen' || face.from === 'derived') && !face.why ? `is ${face.from} and gives no reason ("why")` : null;
  if (typeof face.name !== 'string' || !plain(face.name)) add(null, 'face', 'names no typeface');
  else if (from) add(null, 'face', from);
  if (Boolean(face.standIn) === Boolean(face.files)) add(null, 'face', face.files ? 'has files and a stand-in: one of them is drawn' : 'has no file and no stand-in: nothing would be drawn');
  if (face.kind !== undefined && face.kind !== 'sans' && face.kind !== 'serif') add(null, 'face', 'is of a kind that is not sans or serif');
  if (face.standIn && !Object.hasOwn(STAND_INS, face.standIn)) add(null, 'face', `stands in with a face that is not one of ${Object.keys(STAND_INS).join(', ')}`);
  const holds: unknown[] = face.files ? (Array.isArray(face.files) ? face.files.map((f) => (isRecord(f) ? f.weights : null)) : []) : face.standIn && Object.hasOwn(STAND_INS, face.standIn) ? [STAND_INS[face.standIn].weights] : [];
  const ranges = holds.filter((w): w is [number, number] => Array.isArray(w) && w.length === 2 && w[0] >= 1 && w[1] <= 1000 && w[0] <= w[1]).sort((a, b) => a[0] - b[0]), low = ranges[0]?.[0] ?? 0, high = Math.max(...ranges.map((w) => w[1]));
  if (face.files && (!ranges.length || ranges.length < holds.length || ranges.length > 18)) add(null, 'face', 'does not say the weights each of its files holds, such as [{ "file": "fonts/Name.woff2", "weights": [100, 900] }]');
  else if (ranges.some((w, i) => i > 0 && w[0] <= ranges[i - 1]![1])) add(null, 'face', 'has two files for one weight');
  else if (ranges.length) for (const n of both) { const w = system.both[n.name]?.value; if (n.type === 'fontWeight' && typeof w === 'number' && (w < low || w > high)) add('both', n.name, `is ${w}, and the typeface holds ${low} to ${high}`); }
  return { faults, filled: [...filled] };
}

// ---- the files ----------------------------------------------------------------------------------------------------

/** Why an SVG is not a safe drawing, or null. It is read as XML, so what a browser would run cannot hide in a comment. */
export function svgFault(text: string): string | null {
  // Comments and instructions in the order they stand: either may hold the other's signs as words.
  for (const [, instruction] of text.matchAll(/<!--[^]*?-->|<\?([^\s?]+)[^]*?\?>/g)) if (instruction && /^xml-stylesheet$/i.test(instruction)) return 'names a stylesheet beside it';
  let root: XmlNode;
  try { root = parseXml(text.replace(/^\uFEFF/, '').replace(/<!DOCTYPE\s+svg(?:\s+PUBLIC\s+"[^"<>]*"\s+"[^"<>]*")?\s*>/i, ''), 'it'); } catch (e) { return `is not a readable SVG: ${plain((e as Error).message, 120)}`; }
  const local = (s: string) => s.split(':').at(-1)!.toLowerCase();
  if (local(root.tag) !== 'svg') return 'is not an SVG: its first element is not <svg>';
  /** An address a stylesheet may hold with no plain `url(`: in a function that takes one bare, or behind an escape. */
  const hidden = (style: string) => /image-set\(|\bimage\(|\bsrc\(/i.test(style) || style.includes('\\');
  const queue = [root];
  for (let n = queue.pop(); n; n = queue.pop()) {
    const tag = local(n.tag);
    if (/^(script|foreignobject|iframe|object|embed|audio|video|handler|listener)$/.test(tag)) return `holds a <${tag}>, which a drawing does not need`;
    if (/^(set|animate|animatetransform|animatemotion)$/.test(tag) && /href|^on/i.test(n.attrs.attributeName ?? '')) return 'changes an address while it is shown';
    if (/^(set|animate)$/.test(tag) && ['to', 'from', 'by', 'values'].some((k) => hidden(n.attrs[k] ?? ''))) return 'holds a style that loads or runs something';
    const css = tag === 'style' ? [n.text] : [];
    for (const [name, value] of Object.entries(n.attrs)) {
      const at = local(name);
      if (name.startsWith('xmlns') && value.trim() === 'http://www.w3.org/1999/xhtml') return 'holds a part of a web page, which a drawing does not need';
      if (/^on/.test(at)) return `holds a script (${plain(at, 20)})`;
      if ((at === 'href' || at === 'src') && !/^\s*(?:#|data:image\/(?:png|jpeg|webp);base64,)/i.test(value)) return `leads to an address outside itself (${at})`;
      if (!name.startsWith('xmlns')) css.push(value);
      if (/^(?:style|fill|stroke|filter|mask|clip-path|marker(?:-\w+)?|cursor)$/.test(at) && hidden(value)) return 'holds a style that loads or runs something';
    }
    for (const value of css) {
      if (/@import|expression\(|javascript:/i.test(value) || (tag === 'style' && hidden(value))) return 'holds a style that loads or runs something';
      for (const m of value.matchAll(/url\(\s*["']?\s*([^"')]*)/gi)) if (!/^(?:#|data:image\/(?:png|jpeg|webp);base64,)/i.test(m[1]!)) return 'leads to an address outside itself (url)';
    }
    queue.push(...n.children);
  }
  return null;
}
/** A licence that is a file, beside the font it is for. */
export const LICENCE = /^fonts\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const FONT = new Set(['wOF2', 'wOFF', 'OTTO', 'true', '\0\u0001\0\0']);

function fileFaults(folder: string, system: BrandSystem): Fault[] {
  const faults: Fault[] = [], add = (name: string, fault: string) => faults.push({ theme: null, name, fault });
  const { assets, face } = system;
  for (const [key, name] of [['logo', 'logo.svg'], ['logoDark', 'logo-dark.svg'], ['icon', 'icon.svg']] as const) {
    const at = assets[key];
    if (at === undefined) continue;
    if (at !== name) { add(key, `is a file of the folder called ${name}`); continue; }
    const bytes = fileIn(folder, name, LARGEST.svg);
    const fault = bytes ? svgFault(bytes.toString('utf8')) : 'is named, and there is no such file here (or it is a link, or over 512 KB)';
    if (fault) add(name, fault);
  }
  if (assets.logoDark && !assets.logo) add('logoDark', 'is given and the logo for a light ground is not');
  if (assets.icon && !isColour(assets.iconGround)) add('iconGround', 'is not a colour, and an icon stands on one');
  if (Array.isArray(face.files)) {
    for (const f of face.files) {
      const name = String(f?.file), bytes = /^fonts\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:woff2|woff|ttf|otf)$/.test(name) ? fileIn(folder, name, LARGEST.font) : null;
      if (!bytes) add('face', 'names a font file that is not in fonts/ here (or is a link, or over 4 MB)');
      else if (!FONT.has(bytes.toString('latin1', 0, 4))) add('face', `${plain(name, 60)} is not a font`);
    }
    if (face.licence !== undefined && !plain(String(face.licence))) add('face', 'has an empty licence');
    else if (/^fonts\//.test(String(face.licence)) && !(LICENCE.test(String(face.licence)) && fileIn(folder, String(face.licence), LARGEST.svg))) add('face', 'names a licence that is not in fonts/ here');
  }
  if (fs.existsSync(path.join(folder, 'evidence'))) {
    const asked = new Set((['light', 'dark', 'both'] as const).flatMap((t) => Object.values(system[t]).map((v) => v.seen?.file)).filter((f): f is string => typeof f === 'string' && PICTURE.test(f)));
    for (const f of asked) if (!fileIn(folder, f.startsWith('evidence/') ? f : `evidence/${f}`, 64 * 1024 * 1024)) add(f, 'is named as a picture of what was seen, and is not in evidence/');
  }
  const words = fileIn(folder, 'BRAND.md', LARGEST.json), left = words?.toString('utf8').split(TO_WRITE).length ?? 0;
  if (!words) add('BRAND.md', 'is missing: it says how the brand is used');
  else if (left > 1) add('BRAND.md', `has ${left - 1} ${left === 2 ? 'place' : 'places'} still to write, each marked "${TO_WRITE}"`);
  return faults;
}

export type Check = { faults: Fault[]; filled: string[]; system: BrandSystem | null };
/** Every fault in a brand's folder, by name and theme. `filled` are names of a newer list, which wearing it will fill. */
export function checkSystem(folder: string, list = readList()): Check {
  const { system, faults } = readSystem(folder);
  if (!system) return { faults, filled: [], system };
  const values = faultsIn(system, list);
  return { faults: [...values.faults, ...fileFaults(folder, system)], filled: values.filled, system };
}
