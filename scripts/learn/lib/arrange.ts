/**
 * How a page is put together, counted over its boxes: what its colours and corners do not say. Two brands of one blue are
 * still told apart by this, so it is read like everything else, as numbers; `values.ts` weighs them into words.
 */
import type { Arrangement } from '../evidence.ts';
import { chroma, toHex } from './colour.ts';
import type { View } from './roles.ts';
import type { RawBox } from './walk.ts';

const lies = (a: RawBox, b: RawBox) => Math.abs(a.r[0] - b.r[0]) < 3 && Math.abs(a.r[1] - b.r[1]) < 3 && Math.abs(a.r[2] - b.r[2]) < 6;

/** One view 1440 wide, or null where nothing is written on it. */
export function arrangementOf(view: View): Arrangement | null {
  const { page, boxes } = view, all = boxes.filter((b) => !b.aside && b.v[2] * b.v[3] > 0), said = all.filter((b) => b.words && b.words.n > 1 && page.faces[b.words.face]);
  if (!said.length) return null;
  const letters = new Map<number, number>();
  // The largest words are the title, wherever they stand; a sign of one or two letters is none.
  let title = { px: 0, weight: 400, at: said[0]! };
  for (const b of said) {
    const f = page.faces[b.words!.face]!, px = Math.round(f.size);
    letters.set(px, (letters.get(px) ?? 0) + b.words!.n);
    if (b.words!.n > 2 && px > title.px) title = { px, weight: Math.round(f.axis || f.weight), at: b };
  }
  // Running text is what most letters are set in, among the sizes text is read at.
  const body = [...letters].filter(([px]) => px >= 11 && px <= 22).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 16;
  const once = (list: RawBox[]) => list.filter((b, i) => !list.slice(0, i).some((x) => lies(x, b)));
  // A field of colour, larger than a card: round at its corners, or from edge to edge and less than the whole page.
  const fields = once(all.filter((b) => b.r[3] >= 200 && b.r[3] < page.height * 0.6 && (b.corner >= 16 ? b.r[2] >= 420 : b.r[2] >= page.width * 0.98) && b.fill && b.fill[3] > 0.9 && chroma(toHex(b.fill)) > 0.02));
  // The largest that is a colour to the eye: a pale wash is a paper, a dark one is a colour whatever its hue.
  const fill = fields.filter((b) => chroma(toHex(b.fill!)) > 0.05 || Math.max(...b.fill!.slice(0, 3)) < 110).sort((a, b) => b.r[2] * b.r[3] - a.r[2] * a.r[3])[0]?.fill;
  const boxed = once(all.filter((b) => b.ctl < 0 && b.r[2] >= 180 && b.r[2] < 900 && b.r[3] >= 90 && b.r[3] < 800 && (b.line?.sides === 4 || (b.shadow && b.fill))));
  // A hairline that parts one thing from another across the page, or down it.
  const drawn = (b: RawBox, w: number, h: number) => (b.line !== null && b.line.sides < 4 && b.line.w <= 2) || (b.fill !== null && (b.r[2] <= 2 || b.r[3] <= 2)) ? b.r[2] >= w || (b.r[3] >= h && b.r[2] < 900) : false;
  const lines = once(all.filter((b) => drawn(b, 600, 200))), rows = all.filter((b) => b.row && !b.head && b.r[2] >= 300 && b.r[3] > 16 && b.r[3] < 72);
  // A column of places at the left, as high as the window: a product at work, never a campaign.
  const column = all.find((b) => b.nav >= 0 && b.r[0] <= 24 && b.r[2] >= 160 && b.r[2] <= 360 && b.r[3] >= 560);
  const sheet = column && all.some((b) => b.r[0] >= column.r[0] + column.r[2] - 4 && b.r[0] < 400 && b.r[1] >= 2 && b.r[1] <= 32 && b.r[2] >= 700 && b.r[3] >= 560 && b.corner >= 6 && (b.fill || b.line));
  return {
    title: title.px, weight: title.weight, body, tall: page.full > 1100, fields: fields.length, fill: fill ? toHex(fill) : null, boxed: boxed.length, lines: lines.length, rows: rows.length, side: column ? (sheet ? 'inset' : 'flush') : null,
    seen: { file: view.file, theme: view.asked, width: view.width, at: title.at.v.map(Math.round) as [number, number, number, number] },
  };
}
