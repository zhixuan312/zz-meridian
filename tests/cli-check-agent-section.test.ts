// @vitest-environment node
// Named cli-* so the payload leaves it out: it copies the template's own tracked files.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { templateCopy } from './cli-template-copy';

/**
 * The specification of every page with a view tool says what the agent does there (FR-42, AC-14.5): under `## Agents`, a
 * section `### What the agent does here` with a line `Protagonist: <the card's title>.` and at least three items, each a
 * question in quotes, a dash, and what the prepared query is asked. `node scripts/check.ts` reports one without it, or
 * without its form (Tier 3: printed and never failed), and asks nothing of Settings, the Atlas or an embed view, which
 * have no view tool of their own.
 */
const ROOT = path.resolve(import.meta.dirname, '..');
const dir = templateCopy('zz-agent-section-');
const run = () => spawnSync(process.execPath, ['scripts/check.ts'], { cwd: dir, encoding: 'utf8' });
const check = () => run().stdout;
const USAGE = 'app/(dashboard)/usage/README.md';
const original = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
/** Every path a case planted, put back after each case, so one red leaves the next case the template's copy. */
const touched = new Set<string>();
const put = (f: string, text: string) => { touched.add(f); fs.writeFileSync(path.join(dir, f), text); };
afterEach(() => {
  for (const f of touched) fs.writeFileSync(path.join(dir, f), original(f));
  touched.clear();
});
/** Usage's specification with its section's body replaced by `body`, the heading kept. */
const withSection = (body: string) => original(USAGE).replace(/(### What the agent does here\n)[\s\S]*?(?=\n### |\n## |$)/, `$1\n${body}\n`);

describe('a page with a view tool says what the agent does there', () => {
  it('passes the template, where all fourteen do and Settings does not', () => {
    const out = check();
    expect(out).toMatch(/^0 problems/m);
  }, 60_000);

  it('reports a specification without the section, naming it, and exits 0', () => {
    put(USAGE, original(USAGE).replace(/### What the agent does here\n[\s\S]*?(?=\n### |\n## |$)/, ''));
    const r = run();
    expect(r.stdout).toMatch(/app\/\(dashboard\)\/usage\/README\.md: .*What the agent does here/);
    expect(r.stdout).toContain('reported, not failed:');
    expect(r.stdout).toMatch(/^0 problems · 1 reported · /m);
    expect(r.status).toBe(0);
  }, 60_000);

  it('reports a section with no Protagonist line, or fewer than three questions in the form, and exits 0', () => {
    put(USAGE, withSection('- "How many requests came at 22:00 UTC on each weekday?" — the hours by weekday\n- "Which hours are busiest?" — the hours by hour\n- "Which model?" — the usage by model'));
    let r = run();
    expect(r.stdout).toMatch(/app\/\(dashboard\)\/usage\/README\.md: .*Protagonist/);
    expect(r.stdout).toContain('reported, not failed:');
    expect(r.status).toBe(0);
    put(USAGE, withSection('Protagonist: Requests.\n\n- "How many requests came at 22:00 UTC on each weekday?" — the hours by weekday\n- "Which hours are busiest?" — the hours by hour'));
    r = run();
    expect(r.stdout).toMatch(/app\/\(dashboard\)\/usage\/README\.md: .*three/);
    expect(r.status).toBe(0);
    put(USAGE, withSection('Protagonist: Requests.\n\n- How many requests came at 22:00? — the hours\n- Which hours are busiest? — the hours\n- Which model? — the usage'));
    r = run();
    expect(r.stdout).toMatch(/app\/\(dashboard\)\/usage\/README\.md: .*three/);
    expect(r.status).toBe(0);
  }, 60_000);

  it('says it judged nothing when no page is a view tool\'s, rather than passing as if every section were right', () => {
    // The template judges every one, so it names nothing; a registry with no view tool the reader can find judges none
    // (#43, where the tools lived in modules the reader did not follow), and the line says so.
    expect(check()).not.toMatch(/^judged nothing:/m);
    const registry = 'src/logic/tools.ts';
    put(registry, 'export const viewTools = [];\n');
    put(USAGE, original(USAGE).replace(/### What the agent does here\n[\s\S]*?(?=\n### |\n## |$)/, ''));
    const out = check();
    expect(out).toMatch(/^judged nothing: .*what the agent does here/m);
    expect(out).not.toMatch(/usage\/README\.md: .*What the agent does here/);
  }, 60_000);
});
