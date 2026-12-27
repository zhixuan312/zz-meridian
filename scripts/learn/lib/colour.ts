/** Colours as the readers join and compare them, on the one copy of the colour maths. */
import { deltaE, hex, oklchOf, over, parse, ratio } from '../../../src/lib/color.ts';
import type { Theme } from '../evidence.ts';
import type { Rgba } from './walk.ts';

/** Two colours nobody can tell apart side by side. */
const SAME = 1.2;
export const unit = (c: number[]): [number, number, number, number] => [c[0]! / 255, c[1]! / 255, c[2]! / 255, c[3] ?? 1];
export const toHex = (c: number[]): string => hex([c[0]! / 255, c[1]! / 255, c[2]! / 255]);
/** A translucent colour as it is painted on a ground. */
export const onto = (c: Rgba | number[], ground: string): string => hex(over(unit(c), parse(ground)));
export const same = (a: string, b: string, limit = SAME): boolean => a === b || deltaE(parse(a), parse(b)) <= limit;
export const apart = (a: string, b: string): number => deltaE(parse(a), parse(b));
export const contrast = (a: string, b: string): number => ratio(parse(a), parse(b));
export const chroma = (value: string): number => oklchOf(parse(value)).C;
export const lightness = (value: string): number => oklchOf(parse(value)).L;
export const themeOf = (ground: string): Theme => (lightness(ground) < 0.5 ? 'dark' : 'light');

/** Joins near colours: the heaviest keeps its value and takes the weight of those next to it. */
export function join<T extends { value: string; weight: number }>(items: T[], limit = SAME): (T & { from: T[] })[] {
  const out: (T & { from: T[] })[] = [];
  for (const item of [...items].sort((a, b) => b.weight - a.weight)) {
    const near = out.find((o) => same(o.value, item.value, limit));
    if (near) { near.weight += item.weight; near.from.push(item); } else out.push({ ...item, from: [item] });
  }
  return out.sort((a, b) => b.weight - a.weight);
}
export const median = (values: number[]): number => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)]! : 0; };
