// @vitest-environment node
// Named cli-* so the payload leaves it out: it copies the template's own tracked files and runs scripts/check.ts.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkReported, partition, REPORTED_RULES } from '../scripts/lib/check-findings.ts';
import { summaryLine } from '../scripts/lib/summary.ts';
import { templateCopy } from './cli-template-copy';

const ROOT = path.resolve(import.meta.dirname, '..');
const dir = templateCopy('zz-check-tiers-');
const touched = new Set<string>();
const put = (f: string, text: string) => {
  touched.add(f);
  fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
  fs.writeFileSync(path.join(dir, f), text);
};
const edit = (f: string, change: (text: string) => string) => {
  const before = fs.readFileSync(path.join(dir, f), 'utf8');
  const after = change(before);
  expect(after, `${f}: the edit changed nothing`).not.toBe(before);
  put(f, after);
};
const reset = () => {
  for (const f of touched) {
    const src = path.join(ROOT, f);
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.copyFileSync(src, path.join(dir, f));
    } else fs.rmSync(path.join(dir, f), { force: true });
  }
  touched.clear();
};
afterEach(reset);
const check = () => spawnSync(process.execPath, ['scripts/check.ts'], { cwd: dir, encoding: 'utf8' });

describe('the static gate sorts a finding by its rule', () => {
  it('reports the writing rules and fails everything else, including a rule nobody sorted', () => {
    expect(REPORTED_RULES).toHaveLength(20);
    const reported = partition([
      { rule: 'card README has a status', text: 'reported one' },
      { rule: 'no literal colour', text: 'reported two' },
    ]);
    expect(reported).toEqual({ blocking: [], reported: ['reported one', 'reported two'] });
    const blocking = partition([
      { rule: 'a spec names only tokens that exist', text: 'missing token' },
      { rule: 'app.accent names an accent that can be checked', text: 'missing accent' },
      { rule: 'a nav item needs a shape the rail can read', text: 'wrong nav shape' },
      { rule: 'no Tailwind palette class', text: 'palette class' },
      { rule: 'a new rule nobody sorted', text: 'unknown rule' },
    ]);
    expect(blocking).toEqual({
      blocking: ['missing token', 'missing accent', 'wrong nav shape', 'palette class', 'unknown rule'],
      reported: [],
    });
  });

  it('names the count of reported findings for the run closing line', () => {
    const out = 'check: ok\nreported, not failed:\nreported one\nreported two\n0 problems · 2 reported · 81 cards · 21 page specs · 419 source files\n';
    expect(checkReported(out)).toEqual(['specifications: 2 findings']);
    const last = summaryLine({ command: 'test:t1', failed: [], notRun: [], declared: [], overBudget: [], reported: checkReported(out), covers: 'every Tier 1 check' });
    expect(last.exit).toBe(0);
    expect(last.line).toMatch(/reported, not failed: specifications: 2 findings/);
    expect(checkReported('check: ok\n0 problems · 0 reported · 81 cards')).toEqual([]);
    expect(checkReported('no closing line')).toEqual([]);
  });
});

describe('reported findings print and exit 0; failures print and exit 1', () => {
  it('reports a README without its status and a literal colour, printing both and naming them in the closing line', () => {
    edit('src/components/ui/kbd/README.md', (t) => t.replace(/^Status: .*\n/m, ''));
    put('src/views/planted-colour.tsx', "export function PlantedColour() {\n  return <p style={{ color: '#0a58ca' }}>planted</p>;\n}\n");
    const r = check();
    const out = r.stdout;
    expect(r.status, out).toBe(0);
    expect(out).toContain('src/components/ui/kbd/README.md: no "Status: draft|beta|stable" line');
    expect(out).toContain('src/views/planted-colour.tsx:2: literal colour #0a58ca');
    const lines = out.trimEnd().split('\n');
    const header = lines.indexOf('reported, not failed:');
    expect(header).toBeGreaterThan(-1);
    expect(lines.findIndex((l) => l.includes('kbd/README.md'))).toBeGreaterThan(header);
    expect(lines.findIndex((l) => l.includes('planted-colour.tsx'))).toBeGreaterThan(header);
    expect(lines.at(-1)).toMatch(/^0 problems · 2 reported · /);
    expect(checkReported(out)).toEqual(['specifications: 2 findings']);
  }, 120_000);

  it('still fails a missing token, an accent that does not exist and a wrong nav shape', () => {
    edit('CONTRIBUTING.md', (t) => `${t}\n\nPlanted: \`ground-nope\`.\n`);
    edit('src/app.config.ts', (t) => t.replace("accent: 'meridian' as const,", "accent: 'ghost' as const,"));
    edit('src/app.config.ts', (t) => t.replace("needs: FEATURES.home.needs", "needs: 'keys:manage'"));
    const r = check();
    const out = r.stdout;
    expect(r.status, out).toBe(1);
    expect(out).toContain('CONTRIBUTING.md: names `ground-nope`, which is not a token');
    expect(out).toMatch(/src\/app\.config\.ts: app\.accent "ghost" names no accent of this project/);
    expect(out).toContain("src/app.config.ts: nav item / names \"keys:manage\", which is not a grant");
    expect(out).not.toContain('reported, not failed:');
    expect(out.trimEnd().split('\n').at(-1)).toMatch(/^3 problems · 0 reported · /);
    expect(checkReported(out)).toEqual([]);
  }, 120_000);
});
