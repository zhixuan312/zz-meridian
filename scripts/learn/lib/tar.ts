/** A small, bounded tar reader for a published package: the caller names the entries it wants, and no name from the archive becomes a path. */

const BLOCK = 512, MOST_ENTRIES = 5000;

/** The regular files of these names. Anything else in the archive, a link or a folder of a wanted name among them, is passed over. Throws where the archive is broken or says one name twice. */
export function readTar(tar: Buffer, wanted: Set<string>): Map<string, Buffer> {
  const out = new Map<string, Buffer>(), text = (from: number, to: number) => tar.toString('latin1', from, to).split('\0')[0]!;
  for (let at = 0, n = 0; at + BLOCK <= tar.length && tar[at] !== 0; n++) {
    const octal = (from: number, to: number) => { const s = text(at + from, at + to).trim(); return /^[0-7]{1,11}$/.test(s) ? parseInt(s, 8) : NaN; };
    let sum = 0;
    // The sum is taken with its own eight bytes read as spaces.
    for (let i = 0; i < BLOCK; i++) sum += i >= 148 && i < 156 ? 32 : tar[at + i]!;
    const size = octal(124, 136), end = at + BLOCK + size;
    if (n >= MOST_ENTRIES || sum !== octal(148, 156) || !(end <= tar.length)) throw new Error('its archive is broken');
    const prefix = text(at + 345, at + 500), name = `${prefix ? `${prefix}/` : ''}${text(at, at + 100)}`, kind = tar[at + 156]!;
    if (wanted.has(name) && (kind === 0 || kind === 0x30)) {
      if (out.has(name)) throw new Error('its archive holds one file twice');
      out.set(name, tar.subarray(at + BLOCK, end));
    }
    at = at + BLOCK + Math.ceil(size / BLOCK) * BLOCK;
  }
  return out;
}
