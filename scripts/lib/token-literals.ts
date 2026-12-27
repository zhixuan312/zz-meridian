/**
 * The px a token's name may be written beside in a card's or a page's specification (`scripts/check.ts` holds them to it).
 *
 * A token whose first definition is no plain px (a clamp, a var, a calc) has no single number and is left out, but for a
 * corner the engine works out, whose token states it. In a project that wears a brand the look's own names are left out
 * whole: a specification states Meridian's look, and the values there are the brand's.
 */
import fs from 'node:fs';
import path from 'node:path';

export function tokenLiterals(root: string): Map<string, Set<number>> {
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
  const literal = new Map<string, Set<number>>(), first = new Map<string, string>();
  for (const m of read('src/styles/tokens.css').matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+)/g)) {
    if (!first.has(m[1]!)) first.set(m[1]!, m[2]!.trim());
    if (/^[0-9.]+px$/.test(m[2]!.trim())) {
      if (!literal.has(m[1]!)) literal.set(m[1]!, new Set());
      literal.get(m[1]!)!.add(Number(m[2]!.trim().replace('px', '')));
    }
  }
  for (const [name, def] of first) if (!/^[0-9.]+px$/.test(def)) literal.delete(name);
  if (!fs.existsSync(path.join(root, 'tokens/look.tokens.json'))) return literal;
  const look: { radius?: Record<string, { $value: { value: number }; $extensions?: object }>; $extensions?: Record<string, { brand?: { name?: string } }> } = JSON.parse(read('tokens/look.tokens.json'));
  for (const [name, t] of Object.entries(look.radius ?? {})) if (t.$extensions) literal.set(name, new Set([t.$value.value]));
  if (look.$extensions?.['dev.zz.meridian']?.brand?.name) for (const { name } of JSON.parse(read('tokens/look.schema.json')).names) literal.delete(name);
  return literal;
}
