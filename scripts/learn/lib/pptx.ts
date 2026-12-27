/**
 * A PowerPoint file as sheets: each slide in the order it is shown, with its master and its layout under it. Measures
 * are px at 96 to an inch, so a corner is the slide's own number.
 */
import type { Evidence, Role } from '../evidence.ts';
import { cornerOf, drawingColour, fillOf, kindFrom, local, Package, pxOf, readTheme, type Theme } from './office.ts';
import { declareTheme, gatherSheets, type Sheet } from './sheets.ts';
import { attr, child, descendant, descendants, kids, nodeText, type XmlNode } from './xml.ts';
import { ZipRefusal } from './zip.ts';

const MAX_SLIDES = 80;
type Place = { theme: Theme; map: Record<string, string>; master: XmlNode; layout: XmlNode | null };
type Style = { hex: string | null; face: string; weight: number; size: number; track: number; caps: boolean };

export function readPptx(e: Evidence, bytes: Buffer): void {
  const pack = new Package(bytes);
  if (!pack.has('ppt/presentation.xml')) throw new ZipRefusal('the file is not a PowerPoint presentation');
  const show = pack.xml('ppt/presentation.xml'), size = descendant(show, 'sldSz');
  const w = pxOf(Number(attr(size, 'cx'))), h = pxOf(Number(attr(size, 'cy')));
  if (!(w > 100 && h > 100 && w < 8000 && h < 8000)) throw new ZipRefusal('the presentation has no usable slide size');
  // The order slides are shown in is the presentation's list, not the numbers in their names.
  const links = pack.links('ppt/presentation.xml');
  const order = descendants(show, 'sldId').map((n) => links[n.attrs['r:id'] ?? '']?.part ?? '').filter((p) => pack.has(p));
  if (!order.length) e.notes.push('The presentation has no slide: only its theme and its layouts were read.');
  if (order.length > MAX_SLIDES) e.notes.push(`Only the first ${MAX_SLIDES} of ${order.length} slides were read.`);
  const sheets: Sheet[] = [], series = new Map<string, number>();
  const parts = order.length ? order.slice(0, MAX_SLIDES) : pack.names.filter((n) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n)).slice(0, 12);
  let theme: Theme | null = null;
  const logos = new Map<string, { n: number; at: number[] }>();
  for (const part of parts) {
    const layoutPart = order.length ? pack.linked(part, 'slideLayout') : undefined;
    const masterPart = pack.linked(layoutPart ?? part, 'slideMaster') ?? pack.names.find((n) => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(n));
    if (!masterPart) throw new ZipRefusal('the presentation has no slide master');
    const master = pack.xml(masterPart), layout = layoutPart ? pack.xml(layoutPart) : null, slide = pack.xml(part);
    const own = readTheme(pack, pack.linked(masterPart, 'theme') ?? pack.names.find((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n)));
    theme ??= own;
    const map = Object.fromEntries(Object.entries(descendant(master, 'clrMap')?.attrs ?? { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }));
    const at: Place = { theme: own, map, master, layout };
    const sheet: Sheet = { w: Math.round(w), h: Math.round(h), paper: own.slots[map.bg1 ?? 'lt1'] ?? '#FFFFFF', boxes: [], words: [], file: null };
    for (const root of [master, ...(layout ? [layout] : []), slide]) {
      const bg = child(child(child(root, 'cSld'), 'bg'), 'bgPr'), ref = child(child(child(root, 'cSld'), 'bg'), 'bgRef');
      const fill = bg ? fillOf(bg, own.slots, map) : null;
      if (fill?.solid) { sheet.paper = fill.solid.hex; sheet.boxes = sheet.boxes.filter((b) => b.role !== 'ground'); }
      else if (fill?.picture || fill?.stops.length) sheet.boxes.push({ v: [0, 0, w, h], fill: null, picture: fill.picture, stops: fill.stops, role: 'ground' });
      else if (ref) sheet.paper = drawingColour(ref.children[0], own.slots, map)?.hex ?? sheet.paper;
    }
    const hidesMaster = [slide, layout].some((r) => r && attr(r, 'showMasterSp') === '0');
    if (!hidesMaster) shapes(pack, masterPart, at, sheet, false, series, logos);
    if (layoutPart) shapes(pack, layoutPart, at, sheet, false, series, logos);
    shapes(pack, part, at, sheet, true, series, logos);
    sheets.push(sheet);
  }
  gatherSheets(e, sheets);
  for (const [hex, count] of series) e.colours.push({ value: hex, paint: 'fill', area: null, role: 'chart', on: null, count, seen: { file: null, theme: 'light' } });
  if (theme) {
    declareTheme(e, theme.slots, theme.custom, [['theme heading face', theme.major], ['theme body face', theme.minor]]);
    for (const f of e.faces) f.kind = theme.kinds.get(f.name) ?? f.kind;
  }
  const mark = [...logos.values()].sort((a, b) => b.n - a.n)[0];
  if (mark) e.logos.push({ kind: 'image', seen: { file: null, theme: 'light', at: mark.at.map(Math.round) as [number, number, number, number] } });
  e.notes.push('Areas come from the boxes of the shapes. A PowerPoint file draws no picture of itself: give its PDF export too, for page pictures and for how dark its words are.');
}

function shapes(pack: Package, part: string, at: Place, sheet: Sheet, slide: boolean, series: Map<string, number>, logos: Map<string, { n: number; at: number[] }>) {
  const { theme, map } = at, links = pack.links(part);
  /** A group moves and scales what is in it. */
  const walk = (node: XmlNode, sx: number, sy: number, dx: number, dy: number) => {
    const boxOf = (holder: XmlNode | undefined): number[] | null => {
      const off = child(holder, 'off'), ext = child(holder, 'ext');
      const n = [attr(off, 'x'), attr(off, 'y'), attr(ext, 'cx'), attr(ext, 'cy')].map((v) => pxOf(Number(v)));
      return n.every(Number.isFinite) ? [n[0]! * sx + dx, n[1]! * sy + dy, n[2]! * sx, n[3]! * sy] : null;
    };
    for (const n of node.children) {
      const kind = local(n);
      if (kind === 'grpSp') {
        const x = child(child(n, 'grpSpPr'), 'xfrm'), box = boxOf(x), ch = child(x, 'chOff'), ce = child(x, 'chExt');
        const cw = pxOf(Number(attr(ce, 'cx'))), chh = pxOf(Number(attr(ce, 'cy')));
        if (box && cw > 0 && chh > 0) { const gx = box[2]! / cw, gy = box[3]! / chh; walk(n, gx, gy, box[0]! - pxOf(Number(attr(ch, 'x'))) * gx, box[1]! - pxOf(Number(attr(ch, 'y'))) * gy); } else walk(n, sx, sy, dx, dy);
        continue;
      }
      if (kind === 'graphicFrame') { frame(n, boxOf(child(n, 'xfrm'))); continue; }
      if (kind === 'pic') {
        const box = boxOf(child(child(n, 'spPr'), 'xfrm')), file = links[descendant(n, 'blip')?.attrs['r:embed'] ?? '']?.part;
        if (!box) continue;
        sheet.boxes.push({ v: box, fill: null, picture: true, role: 'picture' });
        const named = /logo|brand/i.test(`${attr(descendant(n, 'cNvPr'), 'name') ?? ''} ${file ?? ''}`);
        if (file && (named || (!slide && box[3]! <= sheet.h * 0.15 && box[2]! <= sheet.w * 0.35))) { const l = logos.get(file) ?? { n: 0, at: box }; l.n += named ? 2 : 1; logos.set(file, l); }
        continue;
      }
      if (kind !== 'sp' && kind !== 'cxnSp') continue;
      const pr = child(n, 'spPr'), ph = descendant(child(n, 'nvSpPr'), 'ph'), type = ph ? attr(ph, 'type') ?? 'body' : null;
      // A placeholder of the master or the layout is a rule for the slides, not something drawn.
      if (ph && !slide) continue;
      const chain = ph ? inherited(at, ph) : [];
      let box = boxOf(child(pr, 'xfrm'));
      for (const c of chain) box ??= boxOf(child(child(c, 'spPr'), 'xfrm'));
      if (!box) continue;
      const ref = child(n, 'style'), fill = [pr, ...chain.map((c) => child(c, 'spPr'))].map((p) => fillOf(p, theme.slots, map)).find((f) => f.solid || f.stops.length || f.picture || f.none) ?? { solid: null, stops: [], picture: false, none: false };
      const styled = !fill.none && !fill.solid && !fill.stops.length && !fill.picture && Number(attr(child(ref, 'fillRef'), 'idx') ?? 0) > 0 ? drawingColour(child(ref, 'fillRef')?.children[0], theme.slots, map) : null;
      const ln = child(pr, 'ln'), stroke = child(ln, 'noFill') ? null : fillOf(ln, theme.slots, map).solid ?? (ln || Number(attr(child(ref, 'lnRef'), 'idx') ?? 0) > 0 ? drawingColour(child(ref, 'lnRef')?.children[0], theme.slots, map) : null);
      const geometry = child(pr, 'prstGeom');
      if (fill.solid || styled || fill.stops.length || fill.picture || stroke) sheet.boxes.push({
        v: box, fill: fill.solid ?? styled, stops: fill.stops, picture: fill.picture, line: stroke ? { hex: stroke.hex, px: Math.round(Number(attr(ln, 'w') ?? 9525) / 9525 * 10) / 10 } : null,
        corner: cornerOf(geometry, box[2]!, box[3]!),
      });
      const body = child(n, 'txBody');
      if (body) text(body, box, type, chain, ref);
    }
  };
  const style = (run: XmlNode | undefined, over: XmlNode[], type: string | null, ref?: XmlNode): Style => {
    const key = type === 'title' || type === 'ctrTitle' ? 'titleStyle' : type && type !== 'dt' && type !== 'ftr' && type !== 'sldNum' ? 'bodyStyle' : 'otherStyle';
    const props = [run, ...over, child(child(child(descendant(at.master, 'txStyles'), key), 'lvl1pPr'), 'defRPr')].filter((x): x is XmlNode => Boolean(x));
    const first = <T>(read: (p: XmlNode) => T | null | undefined): T | null => { for (const p of props) { const v = read(p); if (v !== null && v !== undefined) return v; } return null; };
    const named = first((p) => attr(child(p, 'latin'), 'typeface')) ?? (key === 'titleStyle' ? '+mj-lt' : '+mn-lt');
    const latin = first((p) => child(p, 'latin')), kind = kindFrom(attr(latin, 'pitchFamily'), attr(latin, 'panose'));
    const face = named === '+mj-lt' ? theme.major : named === '+mn-lt' ? theme.minor : named;
    if (kind && face && !theme.kinds.has(face)) theme.kinds.set(face, kind);
    const sz = Number(first((p) => attr(p, 'sz')) ?? 1800) / 100;
    return {
      hex: first((p) => fillOf(p, theme.slots, map).solid?.hex) ?? drawingColour(child(ref, 'fontRef')?.children[0], theme.slots, map)?.hex ?? theme.slots[map.tx1 ?? 'dk1'] ?? null,
      face, weight: /^(1|true|on)$/.test(first((p) => attr(p, 'b')) ?? '0') ? 700 : 400, size: sz * 96 / 72,
      track: Number(first((p) => attr(p, 'spc')) ?? 0) / 100 / sz, caps: first((p) => attr(p, 'cap')) === 'all',
    };
  };
  const roleFor = (type: string | null, s: Style): Role => type === 'title' || type === 'ctrTitle' ? 'title' : s.size <= 16 ? 'small' : s.size >= 32 && !type ? 'heading' : 'text';
  const text = (body: XmlNode, box: number[], type: string | null, chain: XmlNode[], ref?: XmlNode, forced?: Role, on?: string) => {
    const over = [...chain.map((c) => child(child(child(child(c, 'txBody'), 'lstStyle'), 'lvl1pPr'), 'defRPr'))].filter((x): x is XmlNode => Boolean(x));
    let y = box[1]!;
    for (const p of kids(body, 'p')) for (const r of kids(p, 'r')) {
      const letters = nodeText(child(r, 't') ?? r).replace(/\s/g, '').length;
      if (!letters) continue;
      const s = style(child(r, 'rPr'), over, type, ref), v = [box[0]!, y, box[2]!, Math.min(box[3]!, s.size * 1.2)];
      y = Math.min(box[1]! + box[3]!, y + s.size * 1.2);
      sheet.words.push({ v, letters, hex: s.hex, face: s.face, weight: s.weight, size: s.size, track: s.track, caps: s.caps, role: forced ?? roleFor(type, s), on });
    }
  };
  const frame = (n: XmlNode, box: number[] | null) => {
    if (!box) return;
    const table = descendant(n, 'tbl');
    if (table) {
      const widths = kids(child(table, 'tblGrid'), 'gridCol').map((c) => pxOf(Number(attr(c, 'w'))));
      let y = box[1]!;
      for (const [i, row] of kids(table, 'tr').entries()) {
        const rh = pxOf(Number(attr(row, 'h'))) || 30; let x = box[0]!;
        for (const [j, cell] of kids(row, 'tc').entries()) {
          const v = [x, y, widths[j] ?? 60, rh], pr = child(cell, 'tcPr'), solid = fillOf(pr, theme.slots, map).solid, head = i === 0;
          const under = child(pr, 'lnB'), line = under && !child(under, 'noFill') ? fillOf(under, theme.slots, map).solid : null;
          if (solid) sheet.boxes.push({ v, fill: solid, role: head ? 'table-head' : 'other' });
          if (line) sheet.boxes.push({ v: [x, y + rh - 1, widths[j] ?? 60, 1], fill: null, line: { hex: line.hex, px: Math.round(Number(attr(under, 'w') ?? 12700) / 9525 * 10) / 10 }, role: 'line' });
          const body = child(cell, 'txBody');
          if (body) text(body, v, null, [], undefined, head ? 'table-head' : undefined);
          x += widths[j] ?? 60;
        }
        y += rh;
      }
      return;
    }
    const chart = links[descendant(n, 'chart')?.attrs['r:id'] ?? '']?.part;
    if (chart && pack.has(chart)) for (const s of descendants(pack.xml(chart), 'ser')) { const c = fillOf(child(s, 'spPr'), theme.slots, map).solid ?? fillOf(child(child(s, 'spPr'), 'ln'), theme.slots, map).solid; if (c) series.set(c.hex, (series.get(c.hex) ?? 0) + 1); }
    else if (descendant(n, 'relIds')) sheet.boxes.push({ v: box, fill: null, picture: true, role: 'picture' });
  };
  const tree = child(child(pack.xml(part), 'cSld'), 'spTree');
  if (tree) walk(tree, 1, 1, 0, 0);
}

/** The same placeholder on the layout and on the master, nearest first. */
function inherited(at: Place, ph: XmlNode): XmlNode[] {
  const type = attr(ph, 'type') ?? 'body', idx = attr(ph, 'idx'), out: XmlNode[] = [];
  const alike = (a: string, b: string) => a === b || (/^(ctrT|t)itle$/i.test(a) && /^(ctrT|t)itle$/i.test(b)) || (/^(body|subTitle|obj)$/.test(a) && b === 'body');
  for (const [root, byIndex] of [[at.layout, true], [at.master, false]] as const) {
    if (!root) continue;
    const all = descendants(root, 'sp').map((sp) => ({ sp, p: descendant(child(sp, 'nvSpPr'), 'ph') })).filter((x) => x.p);
    const hit = (byIndex && idx ? all.find((x) => attr(x.p, 'idx') === idx) : undefined) ?? all.find((x) => alike(type, attr(x.p, 'type') ?? 'body'));
    if (hit) out.push(hit.sp);
  }
  return out;
}
