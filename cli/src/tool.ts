/**
 * Runs a script of the package's own copy of Meridian, with no project. Node strips no types from a file under
 * `node_modules`, and that is where `npx` keeps this package, so the part of the payload the scripts read is laid into a
 * temporary folder first, and is gone when the run ends, however it ends.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { payloadBytes, payloadFiles, writeIn } from './files.js';

/** What a script under `scripts/` reads: the other scripts, the library they import, the look's lists and the styles. */
export const NEEDED = ['scripts', 'src/lib', 'src/styles', 'tokens'];
const PREFIX = 'zz-meridian-tool-';
/** What a terminal sends to this process and the script together. */
const SIGNALS = ['SIGINT', 'SIGHUP'] as const;

/** Beside the script: where this process was ended alone, by a signal it cannot act on while it waits, the script stops too. */
const WATCH = `import fs from 'node:fs';
const parent = process.ppid;
setInterval(() => { if (process.ppid !== parent) { fs.rmSync(import.meta.dirname, { recursive: true, force: true }); process.exit(1); } }, 250).unref();
`;

/** A run whose two processes were both killed outright left its folder: the next run takes it. The name holds its process. */
function sweep(): void {
  for (const name of fs.readdirSync(os.tmpdir())) {
    const pid = name.startsWith(PREFIX) ? Number(name.slice(PREFIX.length).split('-')[0]) : 0;
    if (!pid || pid === process.pid) continue;
    try { process.kill(pid, 0); } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ESRCH') try { fs.rmSync(path.join(os.tmpdir(), name), { recursive: true, force: true }); } catch { /* another person's folder on a shared computer */ }
    }
  }
}

/**
 * Runs `script` (`scripts/learn/check.ts`) with `args`, in `cwd`, where the paths a person typed are read from. Quiet, it
 * prints nothing and returns what the script printed; otherwise the script prints to the terminal itself and both texts
 * come back empty. An interrupt ends the script, removes the folder, and then ends this process as it would have.
 */
export function runTool(script: string, args: string[], { cwd = process.cwd(), quiet = false }: { cwd?: string; quiet?: boolean } = {}): { status: number; stdout: string; stderr: string } {
  sweep();
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `${PREFIX}${process.pid}-`)));
  // Held while the script runs, so this process outlives it and can clean up.
  const hold = () => {};
  for (const s of SIGNALS) process.on(s, hold);
  let ended: NodeJS.Signals | null = null;
  try {
    for (const dir of NEEDED) for (const rel of payloadFiles(dir)) writeIn(root, rel, payloadBytes(rel));
    writeIn(root, 'package.json', '{ "type": "module" }\n');
    writeIn(root, 'watch.js', WATCH);
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(root, 'watch.js')).href, path.join(root, script), ...args], { cwd, encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit', maxBuffer: 256 * 1024 * 1024 });
    if (r.error) throw new Error(`${script} could not run: ${r.error.message}`);
    ended = r.signal;
    return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    for (const s of SIGNALS) process.removeListener(s, hold);
    if (ended && (SIGNALS as readonly string[]).includes(ended)) process.kill(process.pid, ended);
  }
}
