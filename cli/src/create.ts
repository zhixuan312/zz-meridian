/**
 * `zz-meridian create <dir>`: a new dashboard from the template, branded as the person's product (scripts/brand.ts
 * --product removes the Design Atlas, the card previews, the page specifications and the design system's own docs; each card's README stays, managed), with the agent skill in
 * the project and every file recorded in the manifest.
 *
 * It wears the brand `--look` names, or the default of this computer when nothing is said, and says which.
 */
import fs from 'node:fs';
import path from 'node:path';
import { managedPaths } from './ownership.js';
import { BRIEF_TEMPLATE, command, managedBlock, upsertManagedBlock } from './context.js';
import { askedLook, copyIn, layCopy, recordedLook, wearsBrand, withIconGround, type Asked } from './look.js';
import { VERSION, brandArgs, brandDefaults, checkIconGround, effectiveBrand, hasCommand, hasConfigIconGround, hasDefaultBrandAsset, inside, installSkill, manifestBrand, payloadBytes, payloadFiles, resolveBrandAssets, run, sha256, writeIn, writeManifest } from './files.js';

export type CreateOptions = { dir: string; brand: Record<string, string>; install: boolean };

export function create(o: CreateOptions): number {
  const root = path.resolve(o.dir);
  if (fs.existsSync(root) && !fs.statSync(root).isDirectory()) return fail(`${root} is a file: name a new folder`);
  if (fs.existsSync(root) && fs.readdirSync(root).length) return fail(`${root} exists and is not empty: name a new folder`);

  let brand: Record<string, string>;
  let asked: Asked;
  try {
    // Read whole and checked before anything is written: a default that is broken stops here, never falls back.
    asked = askedLook(o.brand.look, { cwd: process.cwd(), useDefault: true });
    brand = effectiveBrand({ ...o.brand, look: recordedLook(asked) });
    brand = withIconGround(resolveBrandAssets(brand, process.cwd()), copyIn(asked));
    checkIconGround(brand, !copyIn(asked) && hasConfigIconGround(payloadBytes('src/app.config.ts').toString('utf8')));
  } catch (e) { return fail((e as Error).message); }

  for (const rel of payloadFiles()) {
    if (rel.startsWith('skills/')) continue;
    writeIn(root, rel, payloadBytes(rel));
  }

  // pnpm installs from the template's lockfile, with install scripts off (pnpm-workspace.yaml). Without pnpm, corepack
  // (bundled with Node 22) runs it; only without both does npm install, from the version ranges, with scripts off too.
  // The choice is made before branding, so the project's own README names the package manager it can actually run.
  const install: [string, string[]] = hasCommand('pnpm') ? ['pnpm', ['install']] : hasCommand('corepack') ? ['corepack', ['pnpm', 'install']] : ['npm', ['install', '--ignore-scripts']];
  const pm = install[0] === 'npm' ? 'npm' : 'pnpm';
  if (pm === 'npm') {
    for (const f of ['pnpm-lock.yaml', 'pnpm-workspace.yaml']) fs.rmSync(path.join(root, f), { force: true });
    console.log('pnpm is not available: installing with npm from the version ranges, without a lockfile.');
  }

  const name = brand.name ?? path.basename(root).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  brand = effectiveBrand({ ...brand, name });
  if (asked && asked !== 'ours') layCopy(root, asked.copy);
  // A new logo replaces the template's own icon: its file and fields go so the installed icon is drawn from the logo.
  // A brand that is worn brings its own icon, or takes the template's away.
  const configText = fs.readFileSync(path.join(root, 'src/app.config.ts'), 'utf8');
  const dropDefaultIcon = Boolean(!wearsBrand(brand.look) && brand.logo && !brand.icon && hasDefaultBrandAsset(root, configText, brandDefaults(), 'icon'));
  const args = ['scripts/brand.ts', ...brandArgs(brand), ...(dropDefaultIcon ? ['--drop-default-icon'] : []), '--product', '--package-manager', pm];
  if (run(process.execPath, args, root).status !== 0) {
    return fail(`scripts/brand.ts failed (above). ${root} holds the unbranded template and nothing else: fix the cause, delete the folder and run zz-meridian create again with the same flags`);
  }

  // The managed block goes in only now that the installer is known, so its commands match; the template's own lines
  // above `# Working in Meridian` stay. The brief is the template. The manifest walk below records both.
  try {
    writeIn(root, 'AGENTS.md', upsertManagedBlock(fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), managedBlock(VERSION, pm)));
  } catch (e) { return fail(`AGENTS.md: ${(e as Error).message}`); }
  writeIn(root, 'docs/brief.md', BRIEF_TEMPLATE);

  const files: Record<string, string> = {};
  const walk = (rel: string) => {
    for (const e of fs.readdirSync(inside(root, rel || '.'), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (['node_modules', '.git', '.meridian', '.next'].includes(p)) continue;
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) files[p] = sha256(fs.readFileSync(inside(root, p)));
    }
  };
  walk('');
  // The managed set over what is on disk after branding: the payload rule for the files still there, plus the brand outputs.
  const onDisk = Object.keys(files);
  const managed = managedPaths([...payloadFiles().filter((f) => f.startsWith('skills/') || onDisk.includes(f))], 'create', onDisk);
  for (const rel of onDisk) if (!managed.has(rel)) delete files[rel];
  installSkill(root, files);
  writeManifest(root, { version: VERSION, route: 'create', brand: manifestBrand(brand), files });

  if (hasCommand('git')) run('git', ['init', '-q'], root);
  if (o.install && run(install[0], install[1], root).status !== 0) return fail(`${install[0]} ${install[1].join(' ')} failed (above); run it again in ${root}`);

  console.log(`
${name} is a new Meridian ${VERSION} dashboard in ${root}.
  look: ${lookLine(asked, o.brand.look)}
  skill: .agents/skills/zz-meridian (Codex) and .claude/skills/zz-meridian (Claude Code)

${nextStep(pm)}`);
  return 0;
}

/** Which look a new project wears, and why it is that one when nobody said. */
function lookLine(asked: Asked, said: string | undefined): string {
  if (!asked || asked === 'ours') return said === undefined ? "Meridian's own (no brand is the default of this computer)" : "Meridian's own";
  return `${asked.copy.name}${asked.isDefault && said === undefined ? ', the default brand of this computer (--look ours is Meridian\'s own)' : ''}, kept in ${asked.copy.look}`;
}

/** What the person does next, with the release command written so their package manager runs it. */
export function nextStep(pm: 'pnpm' | 'npm'): string {
  return `Next: follow the zz-meridian skill's .agents/skills/zz-meridian/SKILL.md (the template is fetched and branded): fill in the brief it
describes, run its brand-colour check, then build the data and the pages, then run the loop in references/standard.md until ${command(pm, 'test:release', '')} passes
and no view on the scoreboard is Weak.`;
}

function fail(msg: string): number {
  console.error(`zz-meridian create: ${msg}`);
  return 1;
}
