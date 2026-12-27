/**
 * The brand's own typeface, where it is an open one: many are. It is looked up by its name among the typefaces Fontsource
 * publishes on npm, and nothing is taken from the brand's own site. Only the typeface's public name leaves this computer.
 *
 *   openFaceFor(given: (Evidence | Weighed)[], said?: Said, options?: Options): Promise<{ face: OpenFace | null; said: string }>
 *   keepOpenFace(folder: string, face: OpenFace): void
 *
 * `openFaceFor` never fails: a miss, a refusal or no network is `face: null` and one sentence for the person. Its face is
 * `said.found` for `designSystem` and `valuesFrom`, which stay offline; `keepOpenFace` writes the files the brand
 * system then names into the brand's folder.
 *
 * The archive is untrusted. It is held to the registry's own sha512, unpacked in memory, and asked for files by names made
 * here. The name of the typeface is a page's own words: it is an address only as letters, digits and hyphens.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fontWeights, fontWidth } from '../lib/font-width.ts';
import { cleanName, type Evidence } from './evidence.ts';
import { readTar } from './lib/tar.ts';
import { brandFace, type Said, type Weighed } from './values.ts';

export type OpenFace = {
  /** The typeface as the material names it. */
  name: string;
  /** The package and its version, such as "@fontsource/poppins 6.0.0". */
  source: string;
  /** One file that holds a range of weights, or one for each weight, the lightest first. */
  files: { name: string; weights: [number, number]; bytes: Buffer }[];
  licence: { name: string; id: string; bytes: Buffer };
};
export type Options = { registry?: string; ms?: number };

const REGISTRY = 'https://registry.npmjs.org', MS = 20_000;
const MB = 1024 * 1024, MOST = { about: MB, packed: 16 * MB, unpacked: 32 * MB, font: MB, licence: 64 * 1024 };
/** The licences that let a project carry the files, as a package declares them: the last is Ubuntu's. */
const LICENCES = ['OFL-1.1', 'Apache-2.0', 'UFL-1.0'];
/** What a page of a dashboard is set in. */
const WEIGHTS = [400, 500, 600, 700];

/** Why a typeface that was found is not used. */
class Refused extends Error {}

/** The names a package of this typeface may have: its words, and the words its capitals part. */
export function slugsOf(name: string): string[] {
  const words = name.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[\s_+.-]*(?:variable|\bvar|\bvf)$/i, '');
  const slug = (s: string) => s.toLowerCase().replace(/[\s_.-]+/g, '-').replace(/^-+|-+$/g, '');
  const parted = words.replace(/([a-z\d])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2');
  return [...new Set([slug(words), slug(parted)])].filter((s) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length <= 48);
}

type About = { version: string; licence: string; sum: string };
async function get(url: string, most: number, signal: AbortSignal): Promise<Buffer | null> {
  const answer = await fetch(url, { signal, redirect: 'error' });
  if (answer.status === 404) { await answer.body?.cancel(); return null; }
  if (!answer.ok || !answer.body) { await answer.body?.cancel(); throw new Error('no answer'); }
  const parts: Uint8Array[] = [], reader = answer.body.getReader();
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts);
    size += value.length;
    if (size > most) { await reader.cancel(); throw new Refused('it is larger than a typeface needs to be'); }
    parts.push(value);
  }
}
async function ask(registry: string, id: string, signal: AbortSignal): Promise<About | null> {
  const bytes = await get(`${registry}/${id.replace('/', '%2f')}/latest`, MOST.about, signal);
  if (!bytes) return null;
  let about: Record<string, unknown>;
  try { about = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>; } catch { throw new Error('no answer'); }
  const { version, license } = about ?? {}, dist = (about?.dist ?? {}) as Record<string, unknown>;
  if (about?.name !== id || typeof version !== 'string' || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)) throw new Refused('the registry does not say which version it is');
  if (typeof license !== 'string' || !LICENCES.includes(license)) throw new Refused('its licence is not one a project may carry it under');
  const sum = /(?:^|\s)sha512-([A-Za-z0-9+/]{86}==)(?:\s|$)/.exec(String(dist.integrity))?.[1];
  if (!sum) throw new Refused('the registry gives no sum to check it by');
  if (!(typeof dist.unpackedSize === 'number' && dist.unpackedSize <= MOST.unpacked)) throw new Refused('it is larger than a typeface needs to be');
  return { version, licence: license, sum };
}

async function take(registry: string, name: string, scope: string, slug: string, signal: AbortSignal): Promise<OpenFace | null> {
  const id = `${scope}/${slug}`, about = await ask(registry, id, signal);
  if (!about) return null;
  // The address is made here; the one the registry's answer holds is not followed.
  const packed = await get(`${registry}/${id}/-/${slug}-${about.version}.tgz`, MOST.packed, signal);
  if (!packed) throw new Error('no answer');
  if (createHash('sha512').update(packed).digest('base64') !== about.sum) throw new Refused("it is not the file the registry's own sum describes");
  const one = `package/files/${slug}-latin-wght-normal.woff2`, each = WEIGHTS.map((w) => [w, `package/files/${slug}-latin-${w}-normal.woff2`] as const), terms = 'package/LICENSE';
  let held: Map<string, Buffer>;
  try { held = readTar(zlib.gunzipSync(packed, { maxOutputLength: MOST.unpacked }), new Set([one, terms, ...each.map(([, at]) => at)])); } catch { throw new Refused('its archive cannot be read'); }
  const licence = held.get(terms);
  if (!licence?.length || licence.length > MOST.licence) throw new Refused('its licence is not in it');
  const files: OpenFace['files'] = [];
  const font = (bytes: Buffer): Buffer => {
    try { if (bytes.length <= MOST.font && bytes.toString('latin1', 0, 4) === 'wOF2' && fontWidth(bytes) > 0) return Buffer.from(bytes); } catch { /* said below */ }
    throw new Refused('one of its files is not a font this reads');
  };
  if (held.has(one)) {
    const bytes = font(held.get(one)!), weights = fontWeights(bytes);
    if (weights) files.push({ name: `${slug}.woff2`, weights, bytes });
  } else for (const [w, at] of each) if (held.has(at)) files.push({ name: `${slug}-${w}.woff2`, weights: [w, w], bytes: font(held.get(at)!) });
  // Plain words, and something that stands out from them: with less, a dashboard has no headings.
  if (!files.some((f) => f.weights[0] <= 400 && f.weights[1] >= 400) || !files.some((f) => f.weights[1] >= 600)) throw new Refused('it does not hold both a plain and a bold weight');
  return { name, source: `${id} ${about.version}`, files, licence: { name: `${slug}-LICENSE.txt`, id: about.licence, bytes: Buffer.from(licence) } };
}

/** A typeface by its name. */
export async function findOpenFace(raw: string, { registry = REGISTRY, ms = MS }: Options = {}): Promise<{ face: OpenFace | null; said: string }> {
  const name = cleanName(raw), slugs = slugsOf(name), signal = AbortSignal.timeout(ms), stands = 'the nearest of the typefaces we hold stands in for it';
  let refused = '';
  try {
    for (const scope of ['@fontsource-variable', '@fontsource']) for (const slug of slugs) try {
      const face = await take(registry, name, scope, slug, signal);
      if (face) return { face, said: `${name} is an open typeface (${face.licence.id}), so its own files are used, from ${face.source}.` };
    } catch (e) { if (!(e instanceof Refused)) throw e; refused ||= e.message; }
  } catch { return { face: null, said: `npm's registry did not answer, so it is not known whether ${name} is open: ${stands}.` }; }
  return { face: null, said: refused ? `${name} was found among the open typefaces and is not used, since ${refused}: ${stands}.` : `${name || 'The typeface'} is not among the open typefaces that are published: ${stands}.` };
}

/** The typeface that sets most of the brand's words, where it is open and is not one we hold already. */
export async function openFaceFor(given: (Evidence | Weighed)[], said: Said = {}, options: Options = {}): Promise<{ face: OpenFace | null; said: string }> {
  if (said.face ?? said.kept?.face) return { face: null, said: 'The typeface was said already, so none was looked for.' };
  const main = brandFace(given);
  if (!main) return { face: null, said: 'No typeface was seen, so none was looked for.' };
  return main.own ? { face: null, said: `${main.standIn} is an open typeface, and one we hold.` } : findOpenFace(main.name, options);
}

/** Writes the files and the licence into the brand's folder, by the names `designSystem` gives them. */
export function keepOpenFace(folder: string, face: OpenFace): void {
  const to = path.join(folder, 'fonts');
  fs.mkdirSync(to, { recursive: true });
  for (const f of [...face.files, face.licence]) fs.writeFileSync(path.join(to, f.name), f.bytes);
}
