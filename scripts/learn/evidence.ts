/**
 * What a reader found in a brand's own material: what is there, where, how much, with a picture. A reader chooses no
 * value and fills no gap; `rules.ts` maps this to a brand system.
 *
 * A string that came from the material is a colour, a length, a shadow, or a name: a typeface's (`cleanName`, five words
 * at most) or a custom property's. A name is still the page's own choice of words, so it is data to whoever reads this,
 * never an instruction. Nothing a page says in its text is in here.
 */

/** The part of a page a colour, a corner or a face was read on. `null` is a picture: it shows colours, never parts. */
export type Role =
  | 'ground' | 'section' | 'frame' | 'place' | 'card' | 'main-button' | 'second-button' | 'input' | 'tag' | 'table-head'
  | 'link' | 'title' | 'heading' | 'text' | 'small' | 'line' | 'chart' | 'picture' | 'other';
export type Theme = 'light' | 'dark';
export type Box = [x: number, y: number, width: number, height: number];

/** Where it was seen. `file` is a picture in the evidence folder, or null where the material gives no picture. */
export type Seen = { file: string | null; theme: Theme; width?: number; at?: Box; views?: number };

export type Colour = {
  /** Six-digit hex, as painted: a translucent fill is given over what it lies on. */
  value: string;
  /** How it is painted. A gradient's stops are kept apart from fills, so that they never outrank one. */
  paint: 'fill' | 'gradient' | 'line' | 'words' | 'pixels';
  /** Share, 0 to 1, of what was read (a page's first 5000 px, all the slides); null where the file does not say. */
  area: number | null;
  role: Role | null;
  /** The colour it lies on, `picture` for a photograph or a drawing, null where it is not known. */
  on: string | null;
  /** How many boxes, or for words how many letters. */
  count: number;
  state?: 'hover' | 'focus';
  /** For a picture: how much of this colour lies in flat areas (0 is a photograph, 1 is paint). */
  flat?: number;
  seen: Seen;
};

export type Face = {
  /** The first name of the page's own list that is really drawn, or the file's name for it. */
  name: string;
  /** The typeface's own name inside its font file, as Chrome reports it. */
  drawn: string | null;
  /** False when the named face did not arrive, or a file does not carry it: on a site, darkness and width are then the other's; in a file, darkness is left null. */
  loaded: boolean;
  kind: 'sans' | 'serif' | 'mono' | null;
  role: Role;
  /** The weight the material declares. It is not how dark the words look. */
  declared: number | null;
  /** The share of ink in a row of words as wide as they are and one em high, at `size`: see `lib/ink.ts`. */
  darkness: number | null;
  /** The mean advance of a letter, in em, without letter spacing. */
  widthPerEm: number | null;
  /** `sample`: our own sentence drawn in this face, as a stand-in is measured. `page`: the material's own words. */
  measuredOn: 'sample' | 'page' | null;
  size: number;
  /** Letter spacing in em. */
  track: number;
  caps: boolean;
  letters: number;
  seen: Seen;
};

/** `px` is what is drawn: never more than half the height. `round` marks an end that is fully round. */
export type Corner = { role: Role; px: number; round: boolean; count: number; height: number; seen: Seen };
export type Line = { role: Role; value: string; px: number; on: string | null; count: number; seen: Seen };
export type Shadow = { role: Role; value: string; count: number; seen: Seen };
export type Density = { part: 'main-button' | 'second-button' | 'input' | 'row' | 'tag' | 'card-inset' | 'text-line'; px: number; count: number; width: number };
/**
 * How one page at 1440 is put together. `title` and `body` are the sizes of its largest words and of its running text;
 * `tall` is false for a page no
 * higher than a window, as one behind a question is; `fields` are areas of colour larger than a card, `fill` the largest, `boxed` its cards with an edge or a shade, `lines` the hairlines
 * across or down the page, `rows` the lines of a table or a list, `side` a column of places at the left.
 */
export type Arrangement = { title: number; weight: number; body: number; tall: boolean; fields: number; fill: string | null; boxed: number; lines: number; rows: number; side: 'flush' | 'inset' | null; seen: Seen };
export type Declared = { name: string; value: string; painted: boolean };
/** A place in a picture, for the eye. The logo itself is never written: it is taken only when it is given as a file. */
export type Logo = { seen: Seen; kind: 'svg' | 'image' | 'words' };
export type ThemeSeen = { ground: string; answers: Theme[]; picture: string | null };

export type Evidence = {
  source: { kind: 'site' | 'picture' | 'pptx' | 'docx' | 'pdf'; ref: string; read: string };
  pictures: string[];
  /** The themes that were shown, each with what was asked for when it was. A theme that is absent was never shown. */
  themes: { light?: ThemeSeen; dark?: ThemeSeen };
  colours: Colour[];
  faces: Face[];
  corners: Corner[];
  lines: Line[];
  shadows: Shadow[];
  density: Density[];
  arranged: Arrangement[];
  declared: Declared[];
  logos: Logo[];
  notes: string[];
};

/** `out` is the folder pictures are written to and `name` starts their names; both are ours, never the material's. */
/** `limit` is the whole reading's time in ms, where the reader's own does not do. */
export type ReadOptions = { out: string; name?: string; binary?: string; limit?: number };

/** The reader will not go on: a refused address, a browser with no sandbox. Everything less is a note. */
export class ReadStop extends Error {}

/** The day it is where the brand is learned, as a dated record is written. */
export function today(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
export function emptyEvidence(kind: Evidence['source']['kind'], ref: string): Evidence {
  return {
    source: { kind, ref, read: today() },
    pictures: [], themes: {}, colours: [], faces: [], corners: [], lines: [], shadows: [], density: [], arranged: [], declared: [], logos: [], notes: [],
  };
}

/** A name from the material as data: letters, digits and a few marks, five words and 48 characters at most. Empty when nothing is left. */
export const cleanName = (raw: string): string => raw.normalize('NFC').replace(/[^\p{L}\p{N} ._+-]/gu, '').trim().split(/\s+/).slice(0, 5).join(' ').slice(0, 48).trim();
/** The name our files start with. */
export const fileStem = (name: string | undefined, fallback: string): string => (name ?? fallback).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || fallback;

/** The colours of one part, the most painted first. */
export function coloursOf(e: Evidence, role: Role | null, paint?: Colour['paint'], theme?: Theme): Colour[] {
  return e.colours.filter((c) => c.role === role && !c.state && (!paint || c.paint === paint) && (!theme || c.seen.theme === theme));
}
