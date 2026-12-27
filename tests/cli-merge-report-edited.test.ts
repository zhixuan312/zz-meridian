import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = fs.readFileSync(path.resolve(import.meta.dirname, '../cli/src/merge-report.ts'), 'utf8');

describe("the merge report's line for a managed file both sides changed", () => {
  it('says what keeping one\'s own version whole leaves out, and what will say so', () => {
    const edited = source.split('\n').find((line) => /^\s*edited:/.test(line)) ?? '';
    expect(edited).toContain('Combine the two versions.');
    expect(edited).toContain('Keeping yours whole leaves out what the release added to this file');
    expect(edited).toContain('the type check at `--finalize` says so');
  });
});
