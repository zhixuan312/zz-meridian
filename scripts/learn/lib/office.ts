/** What PowerPoint and Word files share: their parts, their links, their theme, and how a colour is written in them. */
import { attr, child, descendant, descendants, kids, parseXml, type XmlNode } from './xml.ts';
import { readZip, ZipRefusal } from './zip.ts';

export const local = (n: XmlNode): string => n.tag.replace(/^.*:/, '');
/** Office measures: 914400 to an inch, and an inch is 96 px. */
export const pxOf = (emu: number): number => emu / 9525;

export type Theme = {
  slots: Record<string, string>; custom: { name: string; hex: string }[];
  major: string; minor: string; kinds: Map<string, 'sans' | 'serif' | 'mono'>;
};

export class Package {
  readonly names: string[];
  private readonly entries: Map<string, Buffer>;
  private readonly read = new Map<string, XmlNode>();
  constructor(bytes: Buffer) {
    const zip = readZip(bytes);
    this.entries = zip.entries; this.names = zip.names;
    if (this.names.some((n) => /(^|\/)vbaProject\.bin$/i.test(n) || /\.(exe|dll|bat|cmd|ps1|sh)$/i.test(n))) throw new ZipRefusal('the file carries a macro or an executable part, which is not read');
  }
  has(part: string): boolean { return this.entries.has(part); }
  xml(part: string): XmlNode {
    const known = this.read.get(part);
    if (known) return known;
    const data = this.entries.get(part);
    if (!data) throw new ZipRefusal('a part the file names is missing');
    const node = parseXml(data.toString('utf8'), 'the file');
    this.read.set(part, node);
    return node;
  }
  /** The parts a part links to. A link outside the file is never followed. */
  links(part: string): Record<string, { part: string; type: string }> {
    const cut = part.lastIndexOf('/'), folder = part.slice(0, Math.max(0, cut)), from = `${folder}/_rels/${part.slice(cut + 1)}.rels`;
    const out: Record<string, { part: string; type: string }> = {};
    if (!this.entries.has(from)) return out;
    for (const rel of this.xml(from).children) {
      const target = attr(rel, 'Target') ?? '', id = attr(rel, 'Id');
      if (!id || attr(rel, 'TargetMode') === 'External') continue;
      const path: string[] = [];
      for (const piece of (target.startsWith('/') ? target.slice(1) : `${folder}/${target}`).split('/')) { if (piece === '..') path.pop(); else if (piece && piece !== '.') path.push(piece); }
      out[id] = { part: path.join('/'), type: (attr(rel, 'Type') ?? '').split('/').pop() ?? '' };
    }
    return out;
  }
  linked(part: string, type: string): string | undefined { return Object.values(this.links(part)).find((l) => l.type === type && this.has(l.part))?.part; }
}

const HEX = /^[0-9a-f]{6}$/i;
export function readTheme(pack: Package, part: string | undefined): Theme {
  const theme: Theme = { slots: {}, custom: [], major: '', minor: '', kinds: new Map() };
  if (!part || !pack.has(part)) return theme;
  const root = pack.xml(part);
  for (const slot of descendant(root, 'clrScheme')?.children ?? []) {
    const v = slot.children[0] ? attr(slot.children[0], 'lastClr') ?? attr(slot.children[0], 'val') ?? '' : '';
    if (HEX.test(v)) theme.slots[local(slot)] = `#${v.toUpperCase()}`;
  }
  for (const c of descendants(root, 'custClr')) {
    const v = c.children[0] ? attr(c.children[0], 'val') ?? '' : '';
    if (HEX.test(v)) theme.custom.push({ name: attr(c, 'name') ?? '', hex: `#${v.toUpperCase()}` });
  }
  const fonts = descendant(root, 'fontScheme');
  const face = (which: string) => {
    const latin = child(child(fonts, which), 'latin'), name = attr(latin, 'typeface') ?? '';
    const kind = kindFrom(attr(latin, 'pitchFamily'), attr(latin, 'panose'));
    if (name && kind) theme.kinds.set(name, kind);
    return name;
  };
  theme.major = face('majorFont'); theme.minor = face('minorFont');
  return theme;
}

/** pitchFamily: the low four bits are the pitch (1 fixed), the high ones the family (1 roman, 2 swiss). PANOSE: 2 to 10 is a serif. */
export function kindFrom(pitch?: string, panose?: string): 'sans' | 'serif' | 'mono' | null {
  const n = Number(pitch);
  if (pitch && Number.isFinite(n) && n > 0) { if ((n & 15) === 1) return 'mono'; if (n >> 4 === 1) return 'serif'; if (n >> 4 === 2) return 'sans'; }
  if (panose && /^02[0-9a-f]{8,}$/i.test(panose)) { const s = parseInt(panose.slice(2, 4), 16); if (s >= 2 && s <= 10) return 'serif'; if (s >= 11 && s <= 15) return 'sans'; }
  return null;
}

/** A colour of the drawing language with its changes (a darker accent, a lighter one), and its clearness from 0 to 1. */
export function drawingColour(node: XmlNode | undefined, slots: Record<string, string>, map: Record<string, string> = {}): { hex: string; alpha: number } | null {
  if (!node) return null;
  const kind = local(node), v = attr(node, 'val') ?? '';
  const raw = kind === 'srgbClr' ? v : kind === 'sysClr' ? attr(node, 'lastClr') ?? '000000' : kind === 'schemeClr' ? (slots[map[v] ?? v] ?? '').slice(1) : '';
  if (!HEX.test(raw)) return null;
  let rgb = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16) / 255), alpha = 1;
  for (const change of node.children) {
    const by = Number(attr(change, 'val') ?? '100000') / 100000;
    if (!Number.isFinite(by)) continue;
    const what = local(change);
    if (what === 'alpha') alpha = by;
    else if (what === 'shade') rgb = rgb.map((c) => c * by);
    else if (what === 'tint') rgb = rgb.map((c) => c * by + 1 - by);
    else if (what === 'lumMod' || what === 'lumOff' || what === 'satMod') { const [h, s, l] = toHsl(rgb); rgb = fromHsl(h, Math.min(1, what === 'satMod' ? s * by : s), Math.min(1, Math.max(0, what === 'lumMod' ? l * by : what === 'lumOff' ? l + by : l))); }
  }
  return { hex: `#${rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`, alpha };
}
function toHsl([r, g, b]: number[]): [number, number, number] {
  const max = Math.max(r!, g!, b!), min = Math.min(r!, g!, b!), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g! - b!) / d + 6) % 6 : max === g ? (b! - r!) / d + 2 : (r! - g!) / d + 4;
  return [h / 6, d / (1 - Math.abs(2 * l - 1)), l];
}
function fromHsl(h: number, s: number, l: number): number[] {
  const f = (n: number) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}
/** A shape's own fill: a colour, a gradient's stops, a picture, or nothing. */
export function fillOf(holder: XmlNode | undefined, slots: Record<string, string>, map: Record<string, string>): { solid: { hex: string; alpha: number } | null; stops: string[]; picture: boolean; none: boolean } {
  const solid = child(holder, 'solidFill'), stops = child(holder, 'gradFill');
  return {
    solid: drawingColour(solid?.children[0], slots, map),
    stops: kids(child(stops, 'gsLst'), 'gs').map((g) => drawingColour(g.children[0], slots, map)?.hex ?? '').filter(Boolean),
    picture: Boolean(child(holder, 'blipFill')), none: Boolean(child(holder, 'noFill')),
  };
}
/** The corner of a rounded box: its own number, or the sixth of the short side the format draws without one. */
export function cornerOf(geometry: XmlNode | undefined, w: number, h: number): number | null {
  const kind = attr(geometry, 'prst') ?? '';
  if (kind === 'rect') return 0;
  if (!/^round/.test(kind)) return null;
  const share = Number(/val\s+(\d+)/.exec(attr(descendant(geometry, 'gd'), 'fmla') ?? '')?.[1] ?? 16667) / 100000;
  return Math.round(Math.min(w, h) * Math.min(share, 0.5) * 10) / 10;
}
