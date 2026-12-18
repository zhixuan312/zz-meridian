/**
 * The gate's rules for `src/app.config.ts`: `app.accent` must name a context of the project's accent resolver
 * (`tokens/zz-meridian.resolver.json`), and `app.logo` and `app.icon` are SVGs under `public/`. A resolver that cannot
 * be read is reported beside the accent it could not check.
 */
import fs from 'node:fs';
import path from 'node:path';
import { logoSource } from '../../src/lib/logo.ts';

export function appLogoProblems(root: string, app: { logo?: unknown; icon?: unknown }): string[] {
  const out: string[] = [];
  for (const key of ['logo', 'icon'] as const) {
    const value = app[key];
    if (value === undefined) continue;
    const source = logoSource(value);
    if (!source) out.push(`src/app.config.ts: app.${key} ${JSON.stringify(value)} is not a root-relative SVG path such as "/${key === 'icon' ? 'app-icon' : 'logo'}.svg"`);
    else if (!fs.existsSync(path.join(root, 'public', source))) out.push(`src/app.config.ts: app.${key} is ${source}, but public${source} does not exist`);
  }
  return out;
}

export function appAccentProblems(root: string, accent: unknown): string[] {
  const out: string[] = [];
  try {
    const r = JSON.parse(fs.readFileSync(path.join(root, 'tokens/zz-meridian.resolver.json'), 'utf8'));
    const ids = Object.keys(r?.modifiers?.accent?.contexts ?? {});
    if (typeof accent === 'string' && !ids.includes(accent)) {
      out.push(`src/app.config.ts: app.accent ${JSON.stringify(accent)} names no accent of this project (${ids.length ? `tokens/zz-meridian.resolver.json has ${ids.join(', ')}` : 'tokens/zz-meridian.resolver.json has no accents'})`);
    }
  } catch (e) {
    out.push(`tokens/zz-meridian.resolver.json: ${(e as Error).message}; app.accent ${JSON.stringify(accent)} cannot be checked`);
  }
  return out;
}
