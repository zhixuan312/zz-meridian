import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const FONTS = path.join(ROOT, 'src/styles/fonts');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

describe('the font folder holds the shipped face and its licence', () => {
  it('the only font file is Sora', () => {
    expect(fs.readdirSync(FONTS).filter((file) => /\.(woff2?|ttf|otf)$/i.test(file))).toEqual(['Sora-Variable.woff2']);
  });

  it('the licence names Sora and the SIL Open Font License, and does not name Geist', () => {
    const licence = read('src/styles/fonts/LICENSE.txt');
    expect(licence).toMatch(/Sora/);
    expect(licence).toMatch(/SIL Open Font License/i);
    expect(licence).not.toMatch(/Geist/i);
  });

  it('the face module loads the face the folder holds, and the layout loads the module', () => {
    expect(read('app/layout.tsx')).toMatch(/import \{ face \} from '@\/styles\/face'/);
    const fonts = [...read('src/styles/face.ts').matchAll(/src: '\.\/fonts\/([\w.-]+\.woff2)'/g)].map((m) => m[1]);
    expect(fonts).toEqual(['Sora-Variable.woff2']);
  });

  it("the look's face names Sora, in the token file and in the generated stylesheet", () => {
    const look = JSON.parse(read('tokens/look.tokens.json')) as { type: Record<string, { $value: string[] }> };
    for (const name of ['font-sans', 'font-mono']) expect(look.type[name]!.$value[0], name).toBe('Sora');
    expect(read('tokens/look.tokens.json')).not.toMatch(/Geist/);
    expect(read('src/styles/tokens.css')).not.toMatch(/Geist/);
  });
});
