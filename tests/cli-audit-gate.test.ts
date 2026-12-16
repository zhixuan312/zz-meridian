// @vitest-environment node
// The release's audit gate reads pnpm audit --json: a high or critical advisory with a patched version upstream fails
// the release, while one with no patch yet, and every moderate and low advisory, is reported and names itself.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditGate } from '../scripts/lib/audit-gate.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const fixture = (name: string): string => fs.readFileSync(path.join(ROOT, 'tests/fixtures/audit', name), 'utf8');

describe('the dependency audit gate', () => {
  it('fails on a high advisory with a patched version, and reports the moderate and low ones', () => {
    const r = auditGate(fixture('vite-8.3.2.json'));
    expect(r.failed).toHaveLength(1);
    expect(r.failed[0]).toContain('GHSA-587h-7wmj-h5pm');
    expect(r.failed[0]).toContain('vite');
    expect(r.failed[0]).toContain('>=8.3.3');
    expect(r.reported).toHaveLength(5);
    expect(r.reported.some((line) => line.includes('GHSA-9jrq-w75r-8gcw') && line.includes('low'))).toBe(true);
  });

  it('reports a high advisory with no patched version instead of failing, naming it', () => {
    const r = auditGate(fixture('high-unpatched.json'));
    expect(r.failed).toEqual([]);
    expect(r.reported).toHaveLength(1);
    expect(r.reported[0]).toContain('GHSA-0000-0000-0000');
    expect(r.reported[0]).toContain('example-pkg');
    expect(r.reported[0]).toContain('high');
    expect(r.reported[0]).toContain('no patched version');
  });

  it('fails when pnpm audit answered an error instead of a report', () => {
    const r = auditGate('{"error":{"code":"pnpm","message":"fetch failed"}}');
    expect(r.failed).toHaveLength(1);
    expect(r.failed[0]).toContain('audit did not run');
    expect(r.failed[0]).toContain('fetch failed');
    expect(r.reported).toEqual([]);
    expect(r.advisories).toEqual([]);
  });

  it('fails on an empty object, an answer without an advisories object, or no answer at all', () => {
    for (const answer of ['{}', '{"metadata":{}}', '{"advisories":[]}', '[]', 'null', '', 'not json']) {
      const r = auditGate(answer);
      expect(r.failed, answer).toHaveLength(1);
      expect(r.failed[0], answer).toContain('audit did not run');
      expect(r.reported, answer).toEqual([]);
      expect(r.advisories, answer).toEqual([]);
    }
  });

  it('passes a clean report with an empty advisories object', () => {
    const r = auditGate('{"advisories":{},"metadata":{"vulnerabilities":{"high":0}}}');
    expect(r.failed).toEqual([]);
    expect(r.reported).toEqual([]);
    expect(r.advisories).toEqual([]);
  });
});
