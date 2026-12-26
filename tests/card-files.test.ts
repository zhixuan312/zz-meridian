import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const COMPONENTS = path.join(ROOT, 'src/components');

/** Every folder under src/components that holds an index.tsx, at any depth. No folder is exempt. */
function parts(dir: string): string[] {
  const here = fs.existsSync(path.join(dir, 'index.tsx')) ? [dir] : [];
  const below = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => parts(path.join(dir, e.name)));
  return [...here, ...below];
}

describe('every part has its card files', () => {
  const found = parts(COMPONENTS);

  it('walks the component folders itself', () => {
    expect(found.length).toBeGreaterThan(60);
  });

  it('a folder that holds an index.tsx holds a README.md and a preview.tsx', () => {
    const lacking = found.flatMap((dir) => ['README.md', 'preview.tsx'].filter((file) => !fs.existsSync(path.join(dir, file))).map((file) => `${path.relative(ROOT, dir)}/${file}`));
    expect(lacking).toEqual([]);
  });
});
