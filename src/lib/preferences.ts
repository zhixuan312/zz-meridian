/** Appearance preferences: theme, accent and density, stored on the device and applied as attributes on <html>. */
import { app, slug } from '@/app.config';
import { BRAND } from '@/styles/look';

const PRESET_ACCENTS: readonly { id: string; name: string }[] = [
  { id: 'meridian', name: 'Indigo' },
  { id: 'azurite', name: 'Azurite' },
  { id: 'verdigris', name: 'Verdigris' },
  { id: 'cobalt-violet', name: 'Cobalt violet' },
  { id: 'ink', name: 'Ink' },
];
const PRESET_IDS = PRESET_ACCENTS.map((a) => a.id);
const PRESET_NAMES = new Map(PRESET_ACCENTS.map((a) => [a.id, a.name]));
// The optional keys are read through a widened type, so an app configuration without them still type checks.
const cfg: { accent: string; theme?: 'dark' | 'light' } = app;
/**
 * The presets in order, plus the product's own accent when `app.accent` is not one of them. A product that wears a brand
 * has the brand's accent and no other: a preset is a colour of Meridian's.
 */
export const ACCENTS: readonly string[] = BRAND ? [cfg.accent] : PRESET_IDS.includes(cfg.accent) ? PRESET_IDS : [...PRESET_IDS, cfg.accent];
/**
 * The name people see for an accent: a preset's own name, or the product's id with a capital. When such a name would
 * equal a preset's name, the product's name goes in front and the colour is lower case (`<app.name> indigo`).
 */
export function accentName(id: string): string {
  const preset = PRESET_NAMES.get(id);
  if (preset !== undefined) return preset;
  const name = id[0].toUpperCase() + id.slice(1);
  return [...PRESET_NAMES.values()].includes(name) ? `${app.name} ${name.toLowerCase()}` : name;
}
type ThemePref = 'system' | 'dark' | 'light';
type Accent = string;
type Density = 'comfortable' | 'compact';
export type Preferences = { theme: ThemePref; accent: Accent; density: Density; /** Whether the assistant's launcher and panel show, when the product has one. */ assistant: boolean };

/** Per product, from the name: two Meridian apps on one host keep their own theme and accent. */
export const STORAGE_KEY = `${slug}.preferences`;

/**
 * Runs before the first paint (inlined in <head>), so a stored choice never flashes the other theme.
 * Kept as a string: it must not depend on the bundle having loaded.
 */
export const PREPAINT = `(function(){try{var p=JSON.parse(localStorage.getItem('${STORAGE_KEY}')||'{}'),d=document.documentElement,t=p.theme||${JSON.stringify(cfg.theme ?? 'system')};
if(t==='light'||t==='dark')d.setAttribute('data-theme',t);
${BRAND ? '' : "if(p.accent)d.setAttribute('data-accent',p.accent);"}if(p.density)d.setAttribute('data-density',p.density);}catch(e){}})();`;
