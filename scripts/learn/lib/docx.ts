/**
 * A Word file as evidence: its theme, its named styles as they are used, its tables and its drawings. Word lays a page
 * out only when it opens it, so an area is given for a drawing alone, whose size the file states.
 */
import { cleanName, type Evidence, type Face, type Role, type Seen } from '../evidence.ts';
import { themeOf } from './colour.ts';
import { kindOf } from './gather.ts';
import { cornerOf, drawingColour, fillOf, Package, pxOf, readTheme, type Theme } from './office.ts';
import { declareTheme } from './sheets.ts';
import { attr, child, descendant, descendants, kids, nodeText, type XmlNode } from './xml.ts';
import { ZipRefusal } from './zip.ts';

const SLOT: Record<string, string> = { text1: 'dk1', dark1: 'dk1', background1: 'lt1', light1: 'lt1', text2: 'dk2', dark2: 'dk2', background2: 'lt2', light2: 'lt2', hyperlink: 'hlink', followedHyperlink: 'folHlink' };
const off = (n: XmlNode | undefined) => /^(0|false|off|none)$/i.test(attr(n, 'val') ?? '1');
type Run = { face: string; size: number; hex: string | null; weight: number; caps: boolean; track: number };

export function readDocx(e: Evidence, bytes: Buffer): void {
  const pack = new Package(bytes), main = 'word/document.xml';
  if (!pack.has(main)) throw new ZipRefusal('the file is not a Word document');
  const doc = pack.xml(main), body = child(doc, 'body');
  const theme = readTheme(pack, pack.linked(main, 'theme') ?? 'word/theme/theme1.xml');
  const sheet = pack.linked(main, 'styles') ?? 'word/styles.xml', styles = new Map<string, XmlNode>(), names = new Map<string, string>();
  const root = pack.has(sheet) ? pack.xml(sheet) : undefined;
  let normal = '';
  for (const s of kids(root, 'style')) { const id = attr(s, 'styleId'); if (!id) continue; styles.set(id, s); names.set(id, (attr(child(s, 'name'), 'val') ?? id).toLowerCase()); if (attr(s, 'type') === 'paragraph' && attr(s, 'default') === '1') normal = id; }
  const table = pack.linked(main, 'fontTable') ?? 'word/fontTable.xml', kinds = new Map<string, Face['kind']>();
  if (pack.has(table)) for (const f of kids(pack.xml(table), 'font')) { const fam = attr(child(f, 'family'), 'val'), name = attr(f, 'name'); if (name) kinds.set(name, attr(child(f, 'pitch'), 'val') === 'fixed' || fam === 'modern' ? 'mono' : fam === 'roman' ? 'serif' : fam === 'swiss' ? 'sans' : kindOf(name)); }

  const colour = (n: XmlNode | undefined, value: string, key: string, change: string): string | null => {
    const named = attr(n, key), slot = named ? theme.slots[SLOT[named] ?? named] : undefined;
    if (slot) {
      // Word writes a lighter or darker theme colour as a share of 255.
      const by = (which: string) => { const v = attr(n, `${change}${which}`); return v ? parseInt(v, 16) / 255 : null; };
      const tint = by('Tint'), shade = by('Shade'), rgb = [1, 3, 5].map((i) => parseInt(slot.slice(i, i + 2), 16));
      return `#${rgb.map((c) => Math.round(tint !== null ? c * tint + 255 * (1 - tint) : shade !== null ? c * shade : c).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    }
    const v = attr(n, value) ?? '';
    return /^[0-9a-f]{6}$/i.test(v) ? `#${v.toUpperCase()}` : null;
  };
  const shade = (n: XmlNode | undefined) => (n ? colour(n, 'fill', 'themeFill', 'themeFill') : null);
  const chain = (id: string | undefined): XmlNode[] => { const out: XmlNode[] = [], seen = new Set<string>(); for (let at = id; at && styles.has(at) && !seen.has(at); at = attr(child(styles.get(at), 'basedOn'), 'val')) { seen.add(at); out.push(styles.get(at)!); } return out; };
  const runOf = (paragraph: string | undefined, own: XmlNode | undefined, over: (XmlNode | undefined)[] = []): Run => {
    const defaults = descendant(child(root, 'docDefaults'), 'rPr');
    const props = [own, ...chain(attr(child(own, 'rStyle'), 'val')).map((s) => child(s, 'rPr')), ...chain(paragraph ?? normal).map((s) => child(s, 'rPr')), ...over, defaults].filter((x): x is XmlNode => Boolean(x));
    const first = (tag: string) => props.map((p) => child(p, tag)).find(Boolean);
    const fonts = props.map((p) => child(p, 'rFonts')).find((f) => f && (attr(f, 'ascii') || attr(f, 'asciiTheme') || attr(f, 'hAnsi') || attr(f, 'hAnsiTheme')));
    const themed = attr(fonts, 'asciiTheme') ?? attr(fonts, 'hAnsiTheme'), size = Number(attr(first('sz'), 'val') ?? 20) / 2;
    return {
      face: themed ? (themed.startsWith('major') ? theme.major : theme.minor) : attr(fonts, 'ascii') ?? attr(fonts, 'hAnsi') ?? '', size: size * 96 / 72,
      hex: colour(first('color'), 'val', 'themeColor', 'theme'), weight: first('b') && !off(first('b')) ? 700 : 400, caps: Boolean(first('caps')) && !off(first('caps')),
      track: Number(attr(first('spacing'), 'val') ?? 0) / 20 / size,
    };
  };

  const paper = colour(child(doc, 'background'), 'color', 'themeColor', 'theme') ?? '#FFFFFF', tone = themeOf(paper), seen: Seen = { file: null, theme: tone };
  e.themes[tone] = { ground: paper, answers: [], picture: null };
  type C = Evidence['colours'][number];
  const colours = new Map<string, C>(), faces = new Map<string, Face>();
  const add = (value: string | null, paint: C['paint'], role: Role, on: string | null, count: number, area: number | null = null) => {
    if (!value) return;
    const key = [value, paint, role, on].join('|'), at = colours.get(key);
    if (at) { at.count += count; if (area !== null) at.area = (at.area ?? 0) + area; } else colours.set(key, { value, paint, role, on, area, count, seen });
  };
  add(paper, 'fill', 'ground', null, 1);
  const roleFor = (id: string | undefined, run: Run): Role => { const n = names.get(id ?? normal) ?? ''; return n === 'title' ? 'title' : /^heading \d/.test(n) || n === 'subtitle' ? 'heading' : run.size <= 12.5 || /^(footer|header|caption|footnote)/.test(n) ? 'small' : 'text'; };
  const words = (p: XmlNode, on: string, forced?: Role, over: (XmlNode | undefined)[] = []) => {
    const pr = child(p, 'pPr'), id = attr(child(pr, 'pStyle'), 'val');
    const ground = shade(child(pr, 'shd')) ?? chain(id ?? normal).map((s) => shade(child(child(s, 'pPr'), 'shd'))).find(Boolean) ?? null;
    if (ground) add(ground, 'fill', 'section', on, 1);
    for (const edge of [child(pr, 'pBdr'), ...chain(id ?? normal).map((s) => child(child(s, 'pPr'), 'pBdr'))].filter(Boolean).slice(0, 1)) for (const side of edge!.children) line(side, 'line', on);
    for (const r of p.children.flatMap((c) => (/:r$/.test(c.tag) ? [{ r: c, link: false }] : /:(hyperlink|ins|smartTag)$/.test(c.tag) ? kids(c, 'r').map((r) => ({ r, link: /hyperlink$/.test(c.tag) })) : []))) {
      const letters = kids(r.r, 't').map(nodeText).join('').replace(/\s/g, '').length;
      if (!letters) continue;
      const run = runOf(id, child(r.r, 'rPr'), over), role: Role = forced ?? (r.link ? 'link' : roleFor(id, run));
      add(run.hex ?? theme.slots.dk1 ?? '#000000', 'words', role, ground ?? on, letters);
      const name = cleanName(run.face), key = `${name}|${role}|${run.weight}|${run.size}`, f = faces.get(key);
      if (f) f.letters += letters;
      else if (name) faces.set(key, { name, drawn: null, loaded: false, kind: kinds.get(run.face) ?? theme.kinds.get(run.face) ?? kindOf(name), role, declared: run.weight, darkness: null, widthPerEm: null, measuredOn: null, size: Math.round(run.size * 10) / 10, track: Math.round(run.track * 1000) / 1000, caps: run.caps, letters, seen });
    }
  };
  const lines = new Map<string, Evidence['lines'][number]>();
  const line = (n: XmlNode, role: Role, on: string) => {
    if (/^(nil|none)$/.test(attr(n, 'val') ?? 'none')) return;
    const value = colour(n, 'color', 'themeColor', 'theme'), px = Math.round(Number(attr(n, 'sz') ?? 4) / 8 * 96 / 72 * 10) / 10;
    if (!value) return;
    const key = `${role}|${value}|${px}`, at = lines.get(key);
    if (at) at.count++; else lines.set(key, { role, value, px, on, count: 1, seen });
    add(value, 'line', role, on, 1);
  };

  for (const p of kids(body, 'p')) words(p, paper);
  for (const t of descendants(body, 'tbl')) {
    const own = chain(attr(child(child(t, 'tblPr'), 'tblStyle'), 'val')), look = child(child(t, 'tblPr'), 'tblLook');
    const firstRow = attr(look, 'firstRow') !== '0' ? own.flatMap((s) => kids(s, 'tblStylePr')).find((x) => attr(x, 'type') === 'firstRow') : undefined;
    for (const edge of [child(child(t, 'tblPr'), 'tblBorders') ?? own.map((s) => child(child(s, 'tblPr'), 'tblBorders')).find(Boolean)]) for (const side of edge?.children ?? []) line(side, 'line', paper);
    for (const [i, row] of kids(t, 'tr').entries()) for (const cell of kids(row, 'tc')) {
      const head = i === 0, fill = shade(child(child(cell, 'tcPr'), 'shd')) ?? (head ? shade(child(child(firstRow, 'tcPr'), 'shd')) : null);
      if (fill) add(fill, 'fill', head ? 'table-head' : 'other', paper, 1);
      for (const p of kids(cell, 'p')) words(p, fill ?? paper, head ? 'table-head' : undefined, head ? [child(firstRow, 'rPr')] : []);
    }
  }
  drawings(e, pack, main, body, theme, paper, seen, add);
  for (const [n, link] of Object.values(pack.links(main)).filter((l) => l.type === 'header' && pack.has(l.part)).entries()) if (n < 6 && descendant(pack.xml(link.part), 'blip') && !e.logos.length) e.logos.push({ kind: 'image', seen });

  e.colours.push(...[...colours.values()].sort((a, b) => (b.area ?? 0) - (a.area ?? 0) || b.count - a.count).slice(0, 80));
  e.faces.push(...[...faces.values()].sort((a, b) => b.letters - a.letters).slice(0, 24));
  e.lines.push(...[...lines.values()].sort((a, b) => b.count - a.count).slice(0, 20));
  declareTheme(e, theme.slots, theme.custom, [['theme heading face', theme.major], ['theme body face', theme.minor]]);
  if (!Object.keys(theme.slots).length) e.notes.push('The document has no theme colours: only what its styles and runs state was read.');
  e.notes.push('Word lays its pages out when it opens them: an area is given for a drawing only. Give the PDF export too, for page pictures and for how dark its words are.');
}

function drawings(e: Evidence, pack: Package, main: string, body: XmlNode | undefined, theme: Theme, paper: string, seen: Seen, add: (value: string | null, paint: 'fill' | 'line' | 'gradient', role: Role, on: string | null, count: number, area?: number | null) => void) {
  const size = descendants(body, 'pgSz').at(-1), page = Number(attr(size, 'w') ?? 12240) / 15 * Number(attr(size, 'h') ?? 15840) / 15;
  const links = pack.links(main);
  for (const d of descendants(body, 'drawing')) {
    const ext = descendant(d, 'extent'), w = pxOf(Number(attr(ext, 'cx'))), h = pxOf(Number(attr(ext, 'cy')));
    for (const shape of descendants(d, 'wsp')) {
      const pr = child(shape, 'spPr'), own = child(child(pr, 'xfrm'), 'ext'), sw = pxOf(Number(attr(own, 'cx'))) || w, sh = pxOf(Number(attr(own, 'cy'))) || h;
      const fill = fillOf(pr, theme.slots, SLOT), role: Role = descendant(shape, 'txbxContent') ? 'card' : 'other', area = Math.round(Math.min(1, sw * sh / page) * 1e6) / 1e6;
      const solid = fill.solid ?? (fill.none ? null : drawingColour(child(child(shape, 'style'), 'fillRef')?.children[0], theme.slots, SLOT));
      if (solid) add(solid.hex, 'fill', role, paper, 1, area);
      for (const s of fill.stops) add(s, 'gradient', role, paper, 1, area / fill.stops.length);
      const corner = cornerOf(child(pr, 'prstGeom'), sw, sh);
      if (corner !== null) { const at = e.corners.find((c) => c.role === role && c.px === corner); if (at) at.count++; else e.corners.push({ role, px: corner, round: corner > 0 && corner >= Math.min(sw, sh) / 2 - 0.6, count: 1, height: Math.round(sh), seen }); }
    }
    const file = links[descendant(d, 'blip')?.attrs['r:embed'] ?? '']?.part;
    if (file && /logo|brand/i.test(`${file} ${attr(descendant(d, 'docPr'), 'name') ?? ''}`) && !e.logos.length) e.logos.push({ kind: 'image', seen });
  }
}
