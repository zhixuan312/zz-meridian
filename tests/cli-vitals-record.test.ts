// @vitest-environment node
// The Tier 2 table reads out/tier2/vitals.json; recording inside the route loop kept only the last route measured.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  page: {
    status: () => 200,
    send: async () => undefined,
    open: async () => {},
    close: () => {},
    eval: async (expression: string) => {
      if (expression.includes('deepQuery')) return null;
      if (expression.includes('data-missing-page')) return false;
      if (expression === 'window.__v') return { lcp: 1200, cls: 0.01, moved: {} };
      return 0;
    },
  },
}));

vi.mock('../scripts/lib/chrome.ts', () => ({ launch: async () => fake.page }));
vi.mock('../scripts/lib/phone.ts', () => ({ measurePhone: async () => ({ index: 800, rate: 1 }) }));

const ROOT = path.resolve(import.meta.dirname, '..');
const PART = path.join(ROOT, 'out', 'tier2', 'vitals.json');

describe('the vitals part a run records', () => {
  it('holds every measured route, not only the last one', async () => {
    const before = fs.existsSync(PART) ? fs.readFileSync(PART) : null;
    const argv = process.argv;
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    try {
      fs.rmSync(PART, { force: true });
      process.argv = [process.argv[0]!, 'scripts/vitals.ts', '--routes', '/a,/b'];
      await import('../scripts/vitals.ts');
      const part = JSON.parse(fs.readFileSync(PART, 'utf8')) as { suite: string; values: { check: string; page: string }[] };
      expect(part.suite).toBe('vitals');
      expect([...new Set(part.values.map((v) => v.page))]).toEqual(['/a', '/b']);
      for (const route of ['/a', '/b']) {
        expect(part.values.filter((v) => v.page === route).map((v) => v.check)).toEqual(['vitals.lcp', 'vitals.inp', 'vitals.cls', 'vitals.frames']);
      }
    } finally {
      process.argv = argv;
      log.mockRestore();
      exit.mockRestore();
      if (before === null) fs.rmSync(PART, { force: true });
      else fs.writeFileSync(PART, before);
    }
  });
});
