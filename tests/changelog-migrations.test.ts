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

/** Every version from 1.0.0 that brought a migration. */
const versions = [...new Set(RELEASE_MIGRATIONS.map((m) => m.since))].filter((v) => Number(v.split('.')[0]) >= 1);

describe('the changelog', () => {
  it('has a section for 1.0.0', () => {
    expect(section('1.0.0')).not.toBe('');
    expect(versions).toContain('1.0.0');
  });

  it.each(versions)('names every migration of %s under Breaking', (version) => {
    const ids = RELEASE_MIGRATIONS.filter((m) => m.since === version).map((m) => m.id);
    const breaking = part(section(version), 'Breaking');
    expect(ids.filter((id) => !breaking.includes(`\`${id}\``))).toEqual([]);
  });
});
