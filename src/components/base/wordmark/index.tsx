import { cn } from '@/lib/cn';
import alphabet from './alphabet.json';

type Side = 'full' | 'round' | 'diagonal' | 'open';
type Glyph = { fw: number; unlit: string[]; dot: [number, number] | null; L: Side; R: Side };

const glyphs = alphabet.letters as unknown as Record<string, Glyph>;
const less = alphabet.less as Record<Side, number>;

/**
 * Whether the default brand can draw this name in its own alphabet: one word of at most ten letters, every one of them
 * drawn. A name it cannot draw (two words, a digit, eleven letters) is set in the brand's face instead, whole.
 */
export const drawable = (name: string) => name.length > 0 && name.length <= 10 && [...name.toUpperCase()].every((c) => glyphs[c]);

/**
 * The product's name drawn in the default brand's alphabet: one pen, every letter five strokes tall, the gap between
 * two letters one stroke less what each side's shape allows. Unlit: beside the mark the mark carries the one light.
 * `size` is the letters' height in px. The ink follows `currentColor`; the name is said once, by `label`. The drawing
 * keeps half a stroke of room around the letters; `tight` drops it, so the box is the letters' own and a neighbour can
 * be placed against their edge. A name with a character the alphabet has no glyph for, or an empty one, is not drawn: it is
 * plain text in the brand's face, as the lockup sets a name it cannot draw.
 */
export function Wordmark({ name, size = 16, label, tight, className }: { name: string; size?: number; label?: string; tight?: boolean; className?: string }) {
  const chars = [...name.toUpperCase()];
  if (!chars.length || !chars.every((c) => glyphs[c])) {
    // Said as the drawing is: by its label, which plain text needs only where it is not the name itself, or not at all.
    const said = label === undefined ? { 'aria-hidden': true } : label === name ? {} : { role: 'img', 'aria-label': label };
    return (
      <span title={name} {...said} className={cn('-mb-1 block truncate pb-1 text-md font-title tracking-[calc(-0.015em+var(--track-title))] [text-box:trim-both_cap_alphabetic]', className)}>{name}</span>
    );
  }
  let x = 0;
  const letters = chars.map((char, i) => {
    const glyph = glyphs[char];
    if (i > 0) x += glyphs[chars[i - 1]].fw + 1 - less[glyphs[chars[i - 1]].R] - less[glyph.L];
    return { char, x, glyph };
  });
  const last = letters[letters.length - 1];
  const width = last.x + last.glyph.fw;
  const unit = size / 5;
  return (
    <svg
      viewBox={tight ? `0 0 ${width} 5` : `-0.5 -0.5 ${width + 1} 6`}
      width={((tight ? width : width + 1) * unit).toFixed(2)}
      height={((tight ? 5 : 6) * unit).toFixed(2)}
      data-wordmark
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className={className}
    >
      {letters.map(({ char, x: at, glyph }, i) => (
        <g key={`${char}${i}`} transform={`translate(${at} 0)`}>
          <g fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round">
            {glyph.unlit.map((d) => <path key={d} d={d} />)}
          </g>
          {glyph.dot ? <circle cx={glyph.dot[0]} cy={glyph.dot[1]} r={0.5} fill="currentColor" /> : null}
        </g>
      ))}
    </svg>
  );
}
