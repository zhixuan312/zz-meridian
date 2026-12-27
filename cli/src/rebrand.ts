/**
 * `brand`: change a project's brand without hand edits. The new brand is reconstructed from the running release (never
 * from the working copy), the files it changes are checked against the old reconstruction, and the brand outputs, the
 * app configuration and the manifest move together or not at all.
 *
 * `--look` is the same change with a brand system in it: the project's copy of the brand and its drawings move with the
 * rest. A project that wears one, before or after, takes what the look decides of its app configuration from the release's
 * own reconstruction, never from an edit of the old one.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BRAND_FLAGS, VERSION, accentNames, brandArgs, brandAsset, brandDefaults, checkIconGround, configIconGround, configString, effectiveBrand, hasConfigIconGround, hasDefaultBrandAsset, inside, manifestBrand, manifestText, run, sha256, type BrandDefaults, type Manifest } from './files.js';
import { askedLook, copyIn, filesOf, ignoredNote, isIntact, layCopy, lookName, recordedLook, wearsBrand, withIconGround, type Asked, type Copy } from './look.js';
import { managedPaths, parseManifest } from './ownership.js';
import { replayRelease, runningRelease } from './replay.js';
import { writeAtomic } from './session.js';

export type RebrandContext = {
  root: string;
  /** The running version; must equal the manifest's. */
  version: string;
  replay: (brand: Record<string, string>) => { tree: string; hashes: Map<string, string>; payload: string[] };
  /** The app configuration after the change; throws when it is unsupported. */
  brandConfig: (appConfig: string, change: Record<string, string>) => string;
  /** The template's own logo and icon; the running release's when omitted. */
  defaults?: BrandDefaults;
  /** The brand `change.look` names, ready to be copied into the project; absent when the change names no brand. */
  copy?: Copy;
  log: (line: string) => void;
};

const ACCENT = ['accent', 'hex', 'hue', 'chroma', 'accent-name'];
const APP_CONFIG = 'src/app.config.ts';
const SESSION = '.meridian/update';
const LOCK = '.meridian/update.lock';
const MANIFEST = '.meridian/manifest.json';

/**
 * The recorded brand with `change` applied: a change that names any accent value replaces the whole accent choice. A
 * change to a brand system replaces the accent and the default theme too, unless it gives them, since both are the
 * brand's to say; a logo or an icon that was given stays the project's. `ours` keeps every flag: they are Meridian's own.
 */
export function mergeBrand(recorded: Record<string, string>, change: Record<string, string>): Record<string, string> {
  const wears = wearsBrand(change.look);
  const replaces = wears || ACCENT.some((k) => change[k]);
  const kept = Object.fromEntries(Object.entries(recorded).filter(([k]) => !(replaces && ACCENT.includes(k)) && !(wears && (k === 'theme' || (k === 'icon-ground' && !recorded.icon)))));
  return effectiveBrand({ look: 'ours', ...kept, ...change });
}

/** A cause the rebrand refuses for, before it writes anything. */
class Refusal extends Error {}

const same = (a: Record<string, string>, b: Record<string, string>) => BRAND_FLAGS.every((k) => (a[k] ?? '') === (b[k] ?? ''));

/** The file's bytes, null when absent; a symbolic link or a non-file on the way is a refusal. */
function read(root: string, rel: string): Buffer | null {
  const abs = inside(root, rel);
  const st = fs.lstatSync(abs, { throwIfNoEntry: false });
  if (!st) return null;
  if (!st.isFile()) throw new Refusal(`${rel} is not a regular file`);
  return fs.readFileSync(abs);
}

const hashOf = (b: Buffer | null) => (b ? sha256(b) : null);

const DEFAULT_BRAND = "Meridian's own (the default)";

/** What a look decides of the app configuration, in the order `scripts/brand.ts` keeps its keys. */
const LOOK_KEYS = ['accent', 'theme', 'logo', 'logoDark', 'icon', 'iconGround'] as const;

/** `text` with one of those keys set, added in its place, or taken out; an error where the line is not one a script wrote. */
export function setLookKey(text: string, key: (typeof LOOK_KEYS)[number], value: string | null): string {
  if (configString(text, key) === value) return text;
  const line = new RegExp(`^ {2}${key}: (['"])(?:\\\\.|(?!\\1).)*\\1( as const)?,?\\n`, 'm');
  const written = value === null ? '' : `  ${key}: '${value.replace(/[\\']/g, '\\$&')}'${key === 'accent' ? ' as const' : ''},\n`;
  if (line.test(text)) return text.replace(line, () => written);
  if (new RegExp(`^[ \\t]*${key}\\s*:`, 'm').test(text)) throw new Error(`it has an "${key}" line this script cannot edit`);
  for (let i = LOOK_KEYS.indexOf(key) - 1; i >= 0; i--) {
    const before = new RegExp(`^ {2}${LOOK_KEYS[i]}: [^\\n]*\\n`, 'm').exec(text);
    if (before) return text.slice(0, before.index + before[0].length) + written + text.slice(before.index + before[0].length);
  }
  throw new Error(`it has no "accent" line to put ${key} after`);
}

/** The flags that name the product and not its look: `scripts/brand.ts` edits their words into the configuration as it stands. */
const PRODUCT = ['name', 'workspace', 'timezone', 'currency', 'user', 'role'];

/** The drawings a look may bring, by their place in the project. */
const DRAWINGS = { logo: 'public/logo.svg', logoDark: 'public/logo-dark.svg', icon: 'public/app-icon.svg' } as const;

/** `brand` with no flag: the brand the project holds now and the flag that changes each part. Read-only; needs no clean tree. */
export function brandStatus(root: string, log: (line: string) => void, defaults: BrandDefaults = brandDefaults()): number {
  let text: string;
  try { text = fs.readFileSync(inside(root, APP_CONFIG), 'utf8'); } catch (e) {
    log(`zz-meridian brand: ${APP_CONFIG} cannot be read (${(e as Error).message})`);
    return 1;
  }
  let recorded: Record<string, string> = {};
  try { recorded = parseManifest(fs.readFileSync(inside(root, MANIFEST), 'utf8')).brand; } catch { /* the config says what it holds; the manifest only adds a colour */ }
  const name = configString(text, 'name');
  const accent = configString(text, 'accent');
  const logo = configString(text, 'logo');
  const icon = configString(text, 'icon');
  const iconGround = configString(text, 'iconGround');
  const theme = configString(text, 'theme');
  const logoDefault = hasDefaultBrandAsset(root, text, defaults, 'logo');
  const iconDefault = hasDefaultBrandAsset(root, text, defaults, 'icon');
  const presets = accentNames().join('|');

  const wears = wearsBrand(recorded.look) ? lookName(recorded.look) : null;
  let colour: string;
  let colourFlag: string;
  if (wears && !ACCENT.some((k) => recorded[k])) {
    colour = `the brand's own, from ${wears}`;
    colourFlag = `--hex '#RRGGBB'`;
  } else if (accent === 'brand') {
    if (recorded.hex) {
      colour = recorded.hex;
      colourFlag = `--hex '${recorded.hex}'`;
    } else if (recorded.hue !== undefined) {
      const chroma = recorded.chroma ?? '0.16';
      colour = `hue ${recorded.hue}, chroma ${chroma}`;
      colourFlag = `--hue ${recorded.hue} --chroma ${chroma}`;
    } else {
      colour = 'brand (a custom accent)';
      colourFlag = `--hex '#RRGGBB' | --hue <hue> --chroma <chroma>`;
    }
  } else if (accent) {
    colour = accent;
    colourFlag = `--accent ${presets} | --hex '#RRGGBB'`;
  } else {
    colour = `unset (the default accent, ${accentNames()[0]}, is used)`;
    colourFlag = `--accent ${presets} | --hex '#RRGGBB'`;
  }

  const rows: [string, string, string][] = [
    ['name', name ?? 'unset', name ? `--name ${JSON.stringify(name)}` : '--name "<Product>"'],
    ['look', wears ? `${wears} (${recorded.look})` : "Meridian's own", '--look <kept brand, folder or ours>'],
    ['colour', colour, colourFlag],
    ['logo', logoDefault ? DEFAULT_BRAND : logo ?? 'unset (the default mark is used)', '--logo <path to an SVG>'],
    ['icon', iconDefault ? DEFAULT_BRAND : icon ?? (logo ? 'unset (drawn from the logo)' : 'unset (drawn from the default mark)'), '--icon <path to a square SVG>'],
    ['icon ground', iconGround ?? 'unset (the accent colour is used)', '--icon-ground <CSS colour>'],
    ['theme', theme ?? 'unset (the system theme is used)', '--theme dark|light'],
  ];
  for (const [label, value, flag] of rows) {
    log(`${label}: ${value}`);
    log(`  change with: ${flag}`);
  }
  return 0;
}

/** Rebrands the project at `ctx.root`; 0 when rebranded or nothing to change, 1 when refused. Nothing changes on a refusal. */
export function rebrand(ctx: RebrandContext, change: Record<string, string>, { allowDirty }: { allowDirty: boolean }): number {
  try {
    return attempt(ctx, change, allowDirty);
  } catch (e) {
    if (!(e instanceof Refusal)) throw e;
    ctx.log(`zz-meridian brand: ${e.message}`);
    return 1;
  }
}

function attempt(ctx: RebrandContext, change: Record<string, string>, allowDirty: boolean): number {
  const { root, log } = ctx;
  const listed = (paths: string[]) => paths.map((p) => `\n  ${p}`).join('');

  const manifestBytes = read(root, MANIFEST);
  if (!manifestBytes) throw new Refusal(`${MANIFEST} is missing; this project was not set up by zz-meridian`);
  let manifest: Manifest;
  try { manifest = parseManifest(manifestBytes.toString('utf8')); } catch (e) { throw new Refusal(`${MANIFEST} is unusable: ${(e as Error).message}`); }

  if (fs.existsSync(path.join(root, SESSION)) || fs.existsSync(path.join(root, LOCK))) {
    throw new Refusal(`an update is in progress (${fs.existsSync(path.join(root, SESSION)) ? SESSION : LOCK}). Finish it with its --finalize or --abort first. Nothing was changed.`);
  }
  if (manifest.version !== ctx.version) {
    throw new Refusal(`this project was set up by zz-meridian ${manifest.version} and this is ${ctx.version}. Run npx zz-meridian@${ctx.version} update first. Nothing was changed.`);
  }
  if (!allowDirty) {
    const git = run('git', ['status', '--porcelain'], root, true);
    if (git.status !== 0) throw new Refusal('this folder is not a git repository, so the change could not be reviewed or undone as one diff. Commit it to git first, or pass --allow-dirty.');
    if (git.stdout.trim()) throw new Refusal('the git tree has uncommitted changes. Commit or stash them first, so the rebrand is one reviewable diff (or pass --allow-dirty).');
  }

  const configBefore = read(root, APP_CONFIG);
  if (!configBefore) throw new Refusal(`${APP_CONFIG} is missing; branding changes it, so the rebrand cannot run`);
  const configText = configBefore.toString('utf8');

  // A logo or icon is read from the folder the command runs in before anything changes, and kept as bytes for the
  // transaction; the manifest records only the project's own path, so later updates never need the source file.
  let resolvedChange = { ...change };
  const files = new Map<string, Buffer | null>();
  // What the look before this one and the one after it draw: a project that wears a brand on either side takes the look's
  // part of its configuration and its drawings from the release's reconstruction.
  const lookBefore = manifest.brand.look ?? 'ours', lookAfter = change.look ?? lookBefore;
  const wears = wearsBrand(lookBefore) || wearsBrand(lookAfter);
  try {
    if (change.logo) { const a = brandAsset('logo', change.logo, root); resolvedChange.logo = a.path; files.set(DRAWINGS.logo, a.bytes); }
    if (change.icon) { const a = brandAsset('icon', change.icon, root); resolvedChange.icon = a.path; files.set(DRAWINGS.icon, a.bytes); }
    resolvedChange = withIconGround(resolvedChange, ctx.copy ?? null);
    checkIconGround(resolvedChange, !ctx.copy && hasConfigIconGround(configText));
  } catch (e) { throw new Refusal((e as Error).message); }

  // A new logo on a new project keeps the installed icon its own: while the icon is still Meridian's drawing, the
  // icon file and fields go so the installed icon is drawn from the project's logo, in the same step.
  const defaults = ctx.defaults ?? brandDefaults();
  const dropDefaultIcon = Boolean(!wears && change.logo && !change.icon && hasDefaultBrandAsset(root, configText, defaults, 'icon'));
  const merged = mergeBrand(manifest.brand, resolvedChange);
  if (dropDefaultIcon) {
    delete merged.icon;
    if (!resolvedChange['icon-ground']) delete merged['icon-ground'];
  }
  if (change.icon && !resolvedChange['icon-ground'] && !merged['icon-ground']) {
    const ground = configIconGround(configText);
    if (ground) merged['icon-ground'] = ground;
  }
  // The project's copy of the brand that is worn next, laid again where it is missing or was edited.
  const lays = Boolean(ctx.copy && !isIntact(root, ctx.copy.look));
  if (!change.logo && !change.icon && !lays && same(merged, effectiveBrand({ look: 'ours', ...manifest.brand }))) { log('brand: nothing to change'); return 0; }

  // The old baseline must be reproduced exactly, or the recorded hashes say nothing about what the release wrote.
  const old = ctx.replay(manifest.brand);
  const oldManaged = managedPaths(old.payload, manifest.route, [...old.hashes.keys()]);
  const drift = Object.entries(manifest.files).filter(([p, h]) => oldManaged.has(p) && old.hashes.get(p) !== h).map(([p]) => p).sort();
  if (drift.length) throw new Refusal(`the release does not reproduce the recorded baseline for the current brand, so the recorded hashes cannot be trusted:${listed(drift)}\nNothing was changed.`);

  // A drawing the project put in place of the look's, by a flag or by hand, is the project's: it stays through any look.
  const oldTree = (rel: string) => { const at = inside(old.tree, rel); return fs.existsSync(at) ? fs.readFileSync(at) : null; };
  const oldConfig = wears ? oldTree(APP_CONFIG)?.toString('utf8') ?? '' : '';
  const isLooks = (key: keyof typeof DRAWINGS) => configString(configText, key) === configString(oldConfig, key) && hashOf(read(root, DRAWINGS[key])) === hashOf(oldTree(DRAWINGS[key]));
  const ownLogo = wears && !change.logo && Boolean(manifest.brand.logo || !isLooks('logo') || !isLooks('logoDark'));
  const ownIcon = wears && !change.icon && Boolean(manifest.brand.icon || !isLooks('icon'));
  if (ownLogo) merged.logo = '/logo.svg';
  if (ownIcon) {
    merged.icon = '/app-icon.svg';
    const ground = configIconGround(configText);
    if (ground && !change['icon-ground']) merged['icon-ground'] = ground;
  }
  const recorded = manifestBrand(merged);

  const next = ctx.replay(recorded);
  const managed = managedPaths(next.payload, manifest.route, [...old.hashes.keys(), ...next.hashes.keys()]);
  const affected = [...managed].filter((p) => (old.hashes.get(p) ?? null) !== (next.hashes.get(p) ?? null)).sort();

  // Each affected file must still be exactly what the release wrote for the old brand.
  const before = new Map<string, Buffer | null>(affected.map((p) => [p, read(root, p)]));
  const edited = affected.filter((p) => hashOf(before.get(p)!) !== (old.hashes.get(p) ?? null));
  if (edited.length) throw new Refusal(`these brand outputs differ from what the release generated, so a rebrand would overwrite your work:${listed(edited)}\nRevert them (or move the change somewhere else), then run brand again. Nothing was changed.`);

  let configAfter: string;
  try {
    // The look's part is not a flag's to edit into the old look's files: only the product's own words go that way.
    const worded = wears ? Object.fromEntries(Object.entries(resolvedChange).filter(([k]) => PRODUCT.includes(k))) : resolvedChange;
    configAfter = Object.keys(worded).length ? ctx.brandConfig(configText, worded) : configText;
    if (dropDefaultIcon) for (const key of ['icon', ...(resolvedChange['icon-ground'] ? [] : ['iconGround'])] as const) configAfter = setLookKey(configAfter, key as 'icon' | 'iconGround', null);
    if (wears) {
      const nextConfig = fs.readFileSync(inside(next.tree, APP_CONFIG), 'utf8');
      const given: Record<string, boolean> = { theme: Boolean(change.theme), logo: Boolean(change.logo), icon: Boolean(change.icon), iconGround: Boolean(change.icon || change['icon-ground']) };
      for (const key of LOOK_KEYS) {
        // A line the team wrote by hand stays, but for the accent, which must be one the look holds.
        const kept = key !== 'accent' && !given[key] && (configString(configText, key) !== configString(oldConfig, key) || (key === 'logoDark' && !isLooks(key)) || (ownLogo && key.startsWith('logo')) || (ownIcon && key.startsWith('icon')));
        if (!kept) configAfter = setLookKey(configAfter, key, configString(nextConfig, key));
      }
    }
  } catch (e) { throw new Refusal(`${APP_CONFIG} cannot be rebranded: ${(e as Error).message}. Nothing was changed.`); }

  // The new bytes, checked against the replay's hashes before anything is written.
  const bytes = new Map<string, Buffer | null>();
  for (const p of affected) {
    const want = next.hashes.get(p);
    if (want === undefined) { bytes.set(p, null); continue; }
    const b = fs.readFileSync(inside(next.tree, p));
    if (sha256(b) !== want) throw new Refusal(`the replay's ${p} does not match its own hash`);
    bytes.set(p, b);
  }

  const recordedFiles = { ...manifest.files };
  for (const p of affected) { const h = next.hashes.get(p); if (h === undefined) delete recordedFiles[p]; else recordedFiles[p] = h; }
  const manifestAfter = manifestText({ ...manifest, brand: recorded, files: recordedFiles });

  // The files beside the managed ones: the drawings of the look, and the project's copies of the brand before and after.
  if (dropDefaultIcon && defaults.icon) files.set(`public/${defaults.icon.path.replace(/^\/+/, '')}`, null);
  if (wears) for (const [key, own] of [['logo', ownLogo], ['logoDark', ownLogo], ['icon', ownIcon]] as const) {
    const rel = DRAWINGS[key], at = inside(next.tree, rel);
    // A dark logo that is not the look's is the team's file, and a flag for the light one does not take it away.
    if (own || files.has(rel) || (key === 'logoDark' && !isLooks('logoDark'))) continue;
    files.set(rel, fs.existsSync(at) ? fs.readFileSync(at) : null);
  }
  if (ctx.copy && lays) {
    for (const rel of filesOf(inside(root, ctx.copy.look)).keys()) files.set(`${ctx.copy.look}/${rel}`, null);
    for (const [rel, b] of ctx.copy.files) files.set(`${ctx.copy.look}/${rel}`, b);
  }
  if (wearsBrand(lookBefore) && lookAfter !== lookBefore) for (const rel of filesOf(inside(root, lookBefore)).keys()) files.set(`${lookBefore}/${rel}`, null);

  // Check every destination before writing: a directory or link there is a refusal, not a write failure.
  const filesBefore = new Map([...files.keys()].map((rel) => [rel, read(root, rel)]));

  // Write everything, the manifest last; any failure puts every preimage back, copied logo and icon included.
  const touched: { rel: string; was: Buffer | null; mode?: number }[] = [];
  const modeOf = (rel: string) => fs.lstatSync(inside(root, rel), { throwIfNoEntry: false })?.mode;
  const put = (rel: string, data: Buffer | string | null) => {
    const abs = inside(root, rel);
    touched.push({ rel, was: read(root, rel), mode: modeOf(rel) });
    if (data === null) fs.rmSync(abs, { force: true });
    else writeAtomic(abs, data, modeOf(rel));
  };
  /** Takes the folders a file left empty, up to the project; one that holds anything else ends the walk. */
  const clear = (rel: string) => {
    for (let dir = path.dirname(rel); dir !== '.'; dir = path.dirname(dir)) try { fs.rmdirSync(inside(root, dir)); } catch { return; }
  };
  try {
    for (const [rel, data] of files) if (hashOf(filesBefore.get(rel)!) !== hashOf(data)) put(rel, data);
    for (const p of affected) put(p, bytes.get(p)!);
    if (configAfter !== configText) put(APP_CONFIG, configAfter);
    put(MANIFEST, manifestAfter);
  } catch (e) {
    const unrestored: string[] = [];
    for (const t of touched.reverse()) {
      try {
        if (hashOf(read(root, t.rel)) === hashOf(t.was)) continue; // the write that failed never reached it
        if (t.was === null) { fs.rmSync(inside(root, t.rel), { force: true }); clear(t.rel); }
        else writeAtomic(inside(root, t.rel), t.was, t.mode);
      } catch (restoreError) { unrestored.push(`${t.rel}: ${(restoreError as Error).message}`); }
    }
    if (unrestored.length) throw new Refusal(`a write failed (${(e as Error).message}); rollback is incomplete. Recover these files before retrying:\n${unrestored.map((line) => `  ${line}`).join('\n')}`);
    throw new Refusal(`a write failed (${(e as Error).message}); every file was put back. Nothing was changed.`);
  }
  for (const [rel, data] of files) if (data === null && rel.startsWith('.meridian/')) clear(rel);

  log(`brand: ${Object.entries(recorded).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  for (const p of affected) log(`  ${bytes.get(p) === null ? 'removed' : before.get(p) === null ? 'added' : 'updated'} ${p}`);
  for (const [rel, data] of files) {
    const was = filesBefore.get(rel) ?? null;
    if (hashOf(was) !== hashOf(data)) log(`  ${data === null ? 'removed' : was === null ? 'added' : 'updated'} ${rel}`);
  }
  if (configAfter !== configText) log(`  updated ${APP_CONFIG}`);
  log(`  updated ${MANIFEST}`);
  if (change.look && ownLogo) log(`  kept your own logo: --logo changes it`);
  if (change.look && ownIcon) log(`  kept your own icon: --icon changes it`);
  return 0;
}

/** The command: the real context, which replays the running release and runs its branding script in scratch. */
export function brandCommand({ root, flags, allowDirty }: { root: string; flags: Record<string, string>; allowDirty: boolean }): number {
  const log = (line: string) => (line.startsWith('zz-meridian brand:') ? console.error(line) : console.log(line));
  // The flags are read before anything is copied, and a value the branding script refuses is refused here with the
  // command's own sentence: `adopt` and `create` read the same flags through `effectiveBrand` and answer its Error
  // (in `adopt` and `create`), where `brand` let it out as a stack trace.
  let brand: Record<string, string>;
  let asked: Asked;
  try {
    asked = askedLook(flags.look, { cwd: root, useDefault: false });
    brand = effectiveBrand({ ...flags, look: asked ? recordedLook(asked) : undefined });
  } catch (e) { log(`zz-meridian brand: ${(e as Error).message}`); return 1; }
  const copy = copyIn(asked) ?? undefined;
  if (Object.keys(brand).length === 0) return brandStatus(root, log);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-meridian-brand-'));
  const replays = new Map<string, ReturnType<RebrandContext['replay']>>();
  let n = 0;
  try {
    let manifest: Manifest | undefined;
    try { manifest = parseManifest(fs.readFileSync(inside(root, MANIFEST), 'utf8')); } catch { /* rebrand names the cause */ }
    const pkg = runningRelease();
    // A brand that is not in the project yet is replayed from a copy of its own, laid as the project will hold it.
    const laid = path.join(scratch, 'look');
    if (copy) layCopy(laid, copy);
    const ctx: RebrandContext = {
      root,
      version: VERSION,
      log,
      copy,
      replay: (brand) => {
        const m = manifest ?? { version: VERSION, route: 'adopt' as const, brand, files: {} };
        const dir = path.join(scratch, `r${n++}`);
        fs.mkdirSync(dir);
        const r = replayRelease(pkg, { ...m, brand }, dir, copy && brand.look === copy.look ? laid : root);
        const out = { tree: r.tree, hashes: r.hashes, payload: r.payload };
        replays.set(JSON.stringify(brand), out);
        return out;
      },
      brandConfig: (text, change) => {
        const old = replays.get(JSON.stringify(manifest?.brand));
        if (!old) throw new Error('the old replay is missing');
        const copy = path.join(scratch, `brand-${n++}`);
        fs.cpSync(old.tree, copy, { recursive: true });
        fs.writeFileSync(path.join(copy, APP_CONFIG), text);
        const r = run(process.execPath, ['scripts/brand.ts', '--existing', ...brandArgs(change)], copy, true);
        if (r.error) throw new Error(`the branding script could not run: ${r.error.message}`);
        if (r.status !== 0) throw new Error(`the branding script failed: ${`${r.stderr ?? ''}${r.stdout ?? ''}`.trim().split('\n').filter(Boolean).pop() ?? `exit ${r.status}`}`);
        return fs.readFileSync(path.join(copy, APP_CONFIG), 'utf8');
      },
    };
    const code = rebrand(ctx, brand, { allowDirty });
    if (code === 0 && asked && asked !== 'ours') {
      for (const line of asked.filled) log(line);
      const ignored = ignoredNote(root, asked.copy.look);
      if (ignored) log(`note: ${ignored}`);
    }
    return code;
  } catch (e) {
    // A replay that stops says why: a copy of the brand that is gone or was edited, or a release that refuses a flag.
    log(`zz-meridian brand: ${(e as Error).message}`);
    return 1;
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
