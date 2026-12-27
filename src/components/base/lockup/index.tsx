import { app } from '@/app.config';
import { AppMark } from '@/components/base/app-mark';
import { BrandWordmark, Wordmark, branded, drawable } from '@/components/base/wordmark';

/**
 * The product's sign: its mark, then its name drawn in the default brand's alphabet, as the family draws a lockup. The
 * name's frame is 0.6 of the tile and stands 0.3 of the tile after it, so the letters' pen is the tile's pen. Alone,
 * the name is centred on the tile. With a `line` under it (the workspace in view) the two stand inside the tile's
 * height: the letters' top on the tile's top, the line's baseline on the tile's foot. A name the alphabet cannot draw
 * (two words, a digit, eleven letters), and every name in a brand's look, is set in the brand's face in the same place. A
 * product that is the brand itself shows the brand's wordmark in place of both. The name is said once.
 */
export function Lockup({ name = app.name, line, size = 32 }: { name?: string; /** One line under the name, cut to the room there is. */ line?: string; size?: 28 | 32 }) {
  const frame = 0.6 * size;
  /* The space is for a reader of the text: the two are blocks, so nothing is drawn for it. */
  const under = line ? <>{' '}<span title={line} data-lockup-line className="t-eyebrow -mb-1 block truncate pb-1 [text-box:trim-both_cap_alphabetic]">{line}</span></> : null;
  if (branded(name)) {
    return (
      <span data-lockup className="flex min-w-0 items-center">
        {/* The compact rail has room for a square alone, and hides the words. */}
        <span className="hidden compact:block"><AppMark size={size} /></span>
        <span data-lockup-words className="flex min-w-0 flex-1 flex-col justify-between" style={{ height: line ? size : undefined }}>
          <span title={name} className="block"><BrandWordmark height={line ? frame : 0.75 * size} label={name} /></span>
          {under}
        </span>
      </span>
    );
  }
  return (
    <span data-lockup className="flex min-w-0 items-center">
      <AppMark size={size} />
      <span data-lockup-words className="flex min-w-0 flex-1 flex-col justify-between" style={{ marginLeft: 0.3 * size, height: line ? size : undefined }}>
        {drawable(name) ? (
          <span title={name} className="block">
            <Wordmark name={name} size={frame} tight className="block text-ink" />
            <span className="sr-only">{name}</span>
          </span>
        ) : (
          <span title={name} className="-mb-1 block truncate pb-1 text-md font-title tracking-[calc(-0.015em+var(--track-title))] [text-box:trim-both_cap_alphabetic]">{name}</span>
        )}
        {under}
      </span>
    </span>
  );
}
