// @vitest-environment node
// Named cli-* so the payload leaves it out: it copies the template's own tracked files.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { templateCopy } from './cli-template-copy';

const FILE = 'app/offline/kept-list.tsx';
const NAMESPACE = "import * as appConfig from '@/app.config';";
const NAMED = "import { app, nav, workspaces } from '@/app.config';";

describe('managed code reads an optional app.config export optionally', () => {
  it('fails on a named import of an optional export, names the file and the export, and passes on the namespace read', () => {
    const dir = templateCopy('zz-check-optional-config-');
    const run = () => spawnSync(process.execPath, ['scripts/check.ts'], { cwd: dir, encoding: 'utf8' });
    const fixed = fs.readFileSync(path.join(dir, FILE), 'utf8');
    expect(fixed).toContain(NAMESPACE);

    const clean = run();
    expect(clean.stdout, clean.stdout).toMatch(/^check: ok$/m);
    expect(clean.status).toBe(0);

    fs.writeFileSync(path.join(dir, FILE), fixed.replace(NAMESPACE, NAMED));
    const red = run();
    expect(red.status).toBe(1);
    expect(red.stdout, red.stdout).toContain(`${FILE}:5: imports app.config export workspaces by name`);

    fs.writeFileSync(path.join(dir, FILE), fixed);
    const restored = run();
    expect(restored.status).toBe(0);
    expect(restored.stdout).not.toContain(`${FILE}:5:`);
  }, 120_000);
});
