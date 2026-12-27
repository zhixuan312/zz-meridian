import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RELEASE_MIGRATIONS } from '../cli/src/migrations.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');

/** One release's section of the changelog, from its heading to the next release's. */
function section(version: string): string {
  const start = changelog.indexOf(`## [${version}]`);
  if (start < 0) return '';
  const next = changelog.indexOf('\n## [', start + 1);
  return changelog.slice(start, next < 0 ? undefined : next);
}

/** A section's part under one third-level heading. */
function part(text: string, heading: string): string {
  const start = text.indexOf(`### ${heading}`);
  if (start < 0) return '';
  const next = text.indexOf('\n### ', start + 1);
  return text.slice(start, next < 0 ? undefined : next);
}

describe("the changelog's 1.0.0 section", () => {
  it('exists, and is the newest release', () => {
    expect(section('1.0.0')).not.toBe('');
    expect(/^## \[(\d+\.\d+\.\d+)\]/m.exec(changelog)?.[1]).toBe('1.0.0');
  });

  it('names every migration of the release under Breaking', () => {
    const ids = RELEASE_MIGRATIONS.filter((m) => m.since === '1.0.0').map((m) => m.id);
    expect(ids.length).toBeGreaterThan(0);
    const breaking = part(section('1.0.0'), 'Breaking');
    expect(ids.filter((id) => !breaking.includes(`\`${id}\``))).toEqual([]);
  });
});
