/**
 * A temporary view of the project as it will be after the update's planned writes and deletions. Release migrations
 * read the project's files, so a started shell file or managed module the update is about to replace must be read as
 * the new release's bytes, not as the ones about to go, and a migration is reported only when something is still left
 * for a person to do.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inside, manifestText } from './files.js';
import type { FileOperation, Manifest } from './update-session.js';

/** Top-level folders no migration reads, and which may be large, a dependency tree or a build output. */
const SKIP = new Set(['.git', 'node_modules', '.next', 'out', 'coverage']);
const SECRET = /(^|\/)\.env(?!\.example$)/;

/** Copies the project into `to`, hard-linking files so the copy is cheap; a write removes the link before replacing it. */
function mirror(root: string, to: string, rel = '') {
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (!rel && SKIP.has(e.name)) continue;
    if (p === '.meridian/update' || p === '.meridian/history' || SECRET.test(p)) continue;
    const src = path.join(root, p);
    const dst = path.join(to, p);
    if (e.isDirectory()) {
      fs.mkdirSync(dst, { recursive: true });
      mirror(root, to, p);
    } else if (e.isSymbolicLink()) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      try { fs.symlinkSync(fs.readlinkSync(src), dst); } catch { /* the view only needs the files a migration reads */ }
    } else if (e.isFile()) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); }
    }
  }
}

/**
 * Runs `fn` over a temporary copy of the project with every planned write and deletion applied and `manifest` in
 * place of the recorded one. Shared-file edits come from `texts`; every other write comes from `targetTree`.
 */
export function plannedView<T>(
  root: string,
  operations: readonly FileOperation[],
  texts: ReadonlyMap<string, string>,
  targetTree: string,
  manifest: Manifest,
  fn: (view: string) => T,
): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-meridian-view-'));
  try {
    mirror(root, dir);
    for (const op of operations) {
      if (op.action !== 'write' && op.action !== 'delete') continue;
      const dst = inside(dir, op.path);
      fs.rmSync(dst, { force: true });
      if (op.action === 'delete') continue;
      const text = texts.get(op.path);
      const bytes = text !== undefined ? Buffer.from(text) : fs.readFileSync(inside(targetTree, op.path));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, bytes);
    }
    const manifestPath = inside(dir, '.meridian/manifest.json');
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    // The file is hard-linked to the project's: remove the link before writing, never write through it.
    fs.rmSync(manifestPath, { force: true });
    fs.writeFileSync(manifestPath, manifestText(manifest));
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
