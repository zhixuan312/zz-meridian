/**
 * What is really seen of each painted box: boxes are laid on a grid in the order they paint, so a colour's area is what
 * is left of it when everything above it is drawn. Pages, slides and PDF pages are all weighed by this one grid.
 */
import { apart, onto, toHex } from './colour.ts';
import type { Pixels } from './png.ts';
import type { Rgba } from './walk.ts';

const CELL = 4;
const number = (value: string) => parseInt(value.slice(1, 7), 16);
const near = (a: number, b: number, by = 3) => Math.abs((a >> 16) - (b >> 16)) <= by && Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) <= by && Math.abs((a & 255) - (b & 255)) <= by;
export const PICTURE = 'picture';
export type Painted = {
  /** x, y, width, height of what is not cut off. */
  v: number[];
  fill: Rgba | null;
  picture: boolean;
  /** Set by `lay`: the opaque colour it makes, what it lies on, and the share of the sheet that is seen of it. */
  value?: string | null; on?: string; area?: number; rgb?: number;
};

export class Surface {
  readonly width: number;
  readonly height: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: Int32Array;
  private readonly boxes: Painted[] = [];
  private readonly paper: string;
  private readonly pixels: Pixels | null;
  /** The picture's colour in each cell, as one number. */
  private readonly shown: Int32Array | null;

  constructor(width: number, height: number, paper: string, pixels: Pixels | null = null) {
    this.width = width; this.height = height; this.paper = paper; this.pixels = pixels;
    this.cols = Math.max(1, Math.ceil(width / CELL)); this.rows = Math.max(1, Math.ceil(height / CELL));
    this.cells = new Int32Array(this.cols * this.rows).fill(-1);
    this.shown = pixels ? new Int32Array(this.cols * this.rows) : null;
    if (pixels) for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) { const [r, g, b] = pixels.at(x * CELL + 1, y * CELL + 1); this.shown![y * this.cols + x] = (r << 16) | (g << 8) | b; }
  }
  private span([x, y, w, h]: number[]): [number, number, number, number] {
    const x0 = Math.max(0, Math.min(this.cols - 1, Math.floor(x! / CELL + 0.5))), y0 = Math.max(0, Math.min(this.rows - 1, Math.floor(y! / CELL + 0.5)));
    return [x0, y0, Math.min(this.cols, Math.max(x0 + 1, Math.round((x! + w!) / CELL))), Math.min(this.rows, Math.max(y0 + 1, Math.round((y! + h!) / CELL)))];
  }
  private valueOf(cell: number): string { return cell < 0 ? this.paper : this.boxes[cell]!.picture ? PICTURE : this.boxes[cell]!.value ?? PICTURE; }

  /** The colour most of a rectangle shows now. */
  under(v: number[]): string {
    const [x0, y0, x1, y1] = this.span(v), seen = new Map<number, number>();
    const sx = Math.max(1, Math.floor((x1 - x0) / 60)), sy = Math.max(1, Math.floor((y1 - y0) / 60));
    for (let y = y0; y < y1; y += sy) for (let x = x0; x < x1; x += sx) { const c = this.cells[y * this.cols + x]!; seen.set(c, (seen.get(c) ?? 0) + 1); }
    let best = -1, most = 0;
    for (const [c, n] of seen) if (n > most) { most = n; best = c; }
    return this.valueOf(best);
  }

  /** The colour most of a box's edge touches: what the box lies on, whatever is drawn inside it. */
  private around(v: number[]): string {
    const [x0, y0, x1, y1] = this.span(v), seen = new Map<string, number>();
    const look = (x: number, y: number) => { if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return; const c = this.valueOf(this.cells[y * this.cols + x]!); seen.set(c, (seen.get(c) ?? 0) + 1); };
    for (let x = x0; x < x1; x++) { look(x, y0 - 2); look(x, y1 + 1); }
    for (let y = y0; y < y1; y++) { look(x0 - 2, y); look(x1 + 1, y); }
    return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? this.under(v);
  }

  /**
   * The colour words of a good size are really seen in, when it is not the one the page states: a blend with what lies
   * behind changes it. The stated colour stands where it is seen at all.
   */
  wordsSeen([x, y, w, h]: number[], stated: string, on: string): string {
    if (!this.pixels) return stated;
    const seen = new Map<string, number>();
    let looked = 0;
    for (let py = Math.round(y!); py < y! + h!; py += 2) for (let px = Math.round(x!); px < x! + w!; px += 2) {
      const p = toHex(this.pixels.at(px, py));
      if (apart(p, on) < 12) continue;
      if (apart(p, stated) < 3) return stated;
      looked++; seen.set(p, (seen.get(p) ?? 0) + 1);
    }
    const [most] = [...seen].sort((a, b) => b[1] - a[1]);
    return most && looked > 40 && most[1] / looked > 0.05 ? most[0] : stated;
  }

  lay(box: Painted): void {
    const on = box.v[2]! < this.width * 0.86 ? this.around(box.v) : this.under(box.v);
    box.on = on;
    if (box.picture) box.value = null;
    else if (box.fill) box.value = on === PICTURE ? (box.fill[3] > 0.85 ? toHex(box.fill) : null) : onto(box.fill, on);
    if (!box.picture && !box.value) return;
    const mine = box.value ? number(box.value) : -1, paper = number(this.paper);
    box.rgb = mine;
    const [x0, y0, x1, y1] = this.span(box.v);
    const covered = (at: number) => { const was = this.cells[at]!, p = this.shown![at]!; return (was < 0 || !this.boxes[was]!.picture) && near(was < 0 ? paper : this.boxes[was]!.rgb!, p) && !(mine >= 0 && near(mine, p)); };
    // A box is behind what the page names before it only where the picture shows almost none of its own colour. One that
    // is seen at all is laid whole: a card on it may well have the colour of the paper under it.
    if (this.shown && !box.picture) {
      const all = (x1 - x0) * (y1 - y0);
      let behind = 0, own = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const at = y * this.cols + x; if (near(mine, this.shown[at]!)) own++; else if (covered(at)) behind++; }
      if (behind > all * 0.5 && own < all * 0.05) { box.area = 0; return; }
    }
    const n = this.boxes.push(box) - 1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const at = y * this.cols + x;
      // Where the page's picture still shows what was there, a drawing is clear in that place.
      if (this.shown && box.picture && covered(at)) continue;
      this.cells[at] = n;
    }
  }

  /**
   * Gives every box its seen area, and returns what the paper and the pictures keep. Where there is a picture of the
   * page, a box of which almost nothing shows its own colour lies under something the page does not own up to: it counts
   * for nothing. `busy` says which heights hold anything: a long empty stretch (a scene that plays while a page is
   * scrolled) is not more of a brand's ground than a short one, and is not weighed.
   */
  settle(busy: (y: number) => boolean = () => true): { paper: number; pictures: number } {
    const count = new Float64Array(this.boxes.length), right = new Float64Array(this.boxes.length), looked = new Float64Array(this.boxes.length);
    let paper = 0, pictures = 0, all = 0;
    for (let y = 0; y < this.rows; y++) if (busy(y * CELL)) for (let x = 0; x < this.cols; x++) {
      all++;
      const c = this.cells[y * this.cols + x]!;
      if (c < 0) { paper++; continue; }
      count[c]!++;
      const box = this.boxes[c]!;
      if (box.picture) pictures++;
      else if (this.shown && (x + y) % 3 === 0) { looked[c]!++; if (near(box.rgb!, this.shown[y * this.cols + x]!, 6)) right[c]!++; }
    }
    all = Math.max(1, all);
    for (const [i, box] of this.boxes.entries()) box.area = looked[i]! > 8 && right[i]! / looked[i]! < 0.08 ? 0 : count[i]! / all;
    return { paper: paper / all, pictures: pictures / all };
  }
}
