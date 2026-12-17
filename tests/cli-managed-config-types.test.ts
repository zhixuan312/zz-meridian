// @vitest-environment node
// Named cli-* so the payload leaves it out: it copies the template's own tracked files.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { templateCopy } from './cli-template-copy';
import { OFFLINE_INSTALL_APP, TEMPLATE_MANAGED, TEMPLATE_TEAM_OWNED } from '../scripts/lib/layer-rules.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
// An adopted project from an earlier release: its own app.config, after the migrations, still types `nav` by its own
// NavItem, which has neither `workspace` nor `bar` and no `workspaces` export. Update keeps the team's file.
const OLD_CONFIG = path.join(ROOT, 'cli/test/app.config.0.3.0-adopted.ts.txt');

describe('managed code compiles against a project configuration from an earlier release', () => {
  it('type checks every managed file with a nav type that lacks workspace and bar', () => {
    const dir = templateCopy('zz-managed-config-types-');
    fs.writeFileSync(path.join(dir, 'src/app.config.ts'), fs.readFileSync(OLD_CONFIG));
    const read = ts.readConfigFile(path.join(dir, 'tsconfig.json'), ts.sys.readFile);
    if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, '\n'));
    const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dir);
    const managed = (rel: string) => (TEMPLATE_MANAGED.test(rel) || OFFLINE_INSTALL_APP.test(rel)) && !TEMPLATE_TEAM_OWNED.test(rel);
    const rel = (f: string) => path.relative(dir, f).split(path.sep).join('/');
    const rootNames = parsed.fileNames.filter((f) => managed(rel(f)));
    const ambient = path.join(dir, 'next-env.d.ts');
    if (fs.existsSync(ambient)) rootNames.push(ambient);
    const program = ts.createProgram({ rootNames, options: { ...parsed.options, incremental: false, noEmit: true } });
    const errors = ts.getPreEmitDiagnostics(program).flatMap((d) => {
      if (!d.file || d.start === undefined) return [];
      const file = rel(d.file.fileName);
      if (!managed(file)) return [];
      const { line } = d.file.getLineAndCharacterOfPosition(d.start);
      return [`${file}:${line + 1} TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`];
    });
    expect(errors.join('\n')).toBe('');
  }, 180_000);
});
