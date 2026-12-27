/**
 * The outline of `BRAND.md`: what the brand's main colour is for and never for, how much of it a page carries, its type,
 * its corners and lines, and what was not in the material. Each is answered from `brand.json` where the values answer
 * it. What only somebody who looks at the brand can say is one line marked `TO WRITE:`, and `learn check` refuses the
 * brand until none is left.
 */
import type { Evidence, Theme } from './evidence.ts';
import { formOf, wordsOf } from './names.ts';
import { isGrey } from './rules.ts';
import { apart, lch } from './solve.ts';
import { plain, readList, setNames, TO_WRITE, type BrandSystem } from './system.ts';

const both = (a: string[], last = 'and') => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${last} ${a.at(-1)}`);
const percent = (share: number) => (share < 0.001 ? 'under 0.1%' : `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`);
/** The groups whose names were all worked out by us, in one theme. */
const unseen = (system: BrandSystem, theme: Theme): string[] => {
  const all: [string, string[]][] = [
    ["a second button's words and edge", ['on-button', 'button-line']], ["a table's head", ['head', 'on-head']], ['the current page in a navigation', ['place', 'on-place']], ['a coloured link', ['link']],
    ['what is well', ['positive', 'positive-ink']], ['what needs a look', ['warning', 'warning-ink']], ['what is wrong', ['critical', 'critical-ink']], ['news', ['info', 'info-ink']], ['the colours of a chart', ['series-2', 'series-3']],
  ];
  return all.filter(([, names]) => names.every((n) => system[theme][n]?.from === 'derived')).map(([words]) => words);
};
/** What the material did not show, in words, most telling first: for the hand-over and the outline alike. */
export const notShown = (system: BrandSystem): string[] => {
  const forms = [['radius-tag', 'the corner of a tag'], ['tag', 'how a state is drawn'], ['rules', 'how rows are parted'], ['weight-head', 'the weight of a column name']].filter(([n]) => system.both[n!]?.from === 'derived').map(([, w]) => w!);
  return [...unseen(system, system.themes.shown[0] ?? system.themes.default), ...forms];
};

export function outline(system: BrandSystem, evidence: Evidence[]): string {
  const theme = system.themes.shown.includes(system.themes.default) ? system.themes.default : system.themes.shown[0]!, other: Theme = theme === 'light' ? 'dark' : 'light', v = system[theme];
  const is = (name: string) => { const x = v[name]?.value; return typeof x === 'string' ? x : null; }, near = (a: string, b: string) => { const [x, y] = [is(a), is(b)]; return Boolean(x && y && apart(x, y) < 8); };
  const main = is('pigment'), mark = is('accent'), grey = main ? isGrey(main) : false, form = (name: string) => formOf(name, system.both[name]?.value ?? '');
  const picture = evidence.flatMap((e) => e.pictures)[0] ?? v.pigment?.seen?.file, where = picture ? ` in \`${picture.startsWith('evidence/') ? picture : `evidence/${picture}`}\`` : '';
  const code = (name: string) => `\`${is(name)}\``;

  const colour = !main ? [`- ${TO_WRITE} the main colour is not decided. Set \`pigment\` in \`brand.json\`, then say here what it is for.`] : (() => {
    const own = grey ? 'accent' : 'pigment', uses = [grey ? null : 'the one main action on a page', near('place-line', own) || near('on-place', own) ? 'the current page in the navigation' : null, near('accent', own) ? 'the focus ring and the lit mark of a chart' : null, near('series-1', own) ? 'the first series of a chart' : null, near('link', own) ? 'links' : null, near('tile', own) ? 'the one card a page sets apart' : near('tile-mark', own) ? 'the strokes of the one card a page sets apart' : null].filter((x): x is string => x !== null);
    const never = ['a state', near('link', own) ? null : `a link (links are ${is('link') && isGrey(is('link')!) ? 'the ink' : code('link')})`, near('tile', own) ? null : 'a large block'].filter((x): x is string => x !== null);
    return [
      grey ? `- **The main button** is ${code('pigment')}, with ${code('on-pigment')} words. It has no hue. **The brand's colour** is ${mark ? `\`${mark}\`` : 'not set'}, and it is for ${both(uses)}.` : `- **The main colour** is ${code('pigment')}. It is for ${both(uses)}.`,
      `- **It is never for** ${both(never, 'or')}.`,
      `- ${TO_WRITE} look at the brand's pages${where} and say in one sentence what else it keeps this colour for, or away from.`,
    ];
  })();

  const share = mark && Math.max(0, ...evidence.map((e) => e.colours.filter((c) => c.seen.theme === theme && (c.paint === 'fill' || c.paint === 'pixels') && !c.state && apart(c.value, grey ? mark : main!) < 4).reduce((n, c) => n + (c.area ?? 0), 0)));
  const much = share ? `- The page that shows most of it paints ${percent(share)} of itself in ${grey ? 'the colour' : 'it'}. A dashboard carries it in its small parts only: ${near('tile', 'pigment') ? 'one button, one place, one card, one series' : 'one button, one place, one series'}.` : `- ${TO_WRITE} no area was measured. Say how much of a page the colour covers, from what you see${where}.`;

  const { face } = system, w = (name: string) => String(system.both[name]?.value ?? '?');
  const type = [
    face.files ? `- **Type** is ${plain(face.name, 60)}, ${face.from === 'given' ? 'from the files that were given' : `the brand's own typeface${face.why ? `: ${plain(face.why)}` : ''}`}.` : face.name.toLowerCase().replace(/ (variable|var|vf)$/, '') === face.standIn?.toLowerCase() ? `- **Type** is ${face.standIn}, the brand's own typeface.` : `- **Type** is ${plain(face.name, 60)}. It is not in this folder, so ${face.standIn} stands in for it${face.why ? `: ${plain(face.why)}` : ''}.`,
    `- A page title is set at weight ${w('weight-title')}, a card's title at ${w('weight-card')}, a figure at ${w('weight-figure')}, a label at ${w('weight-label')} and a button at ${w('weight-action')}. Letter spacing of a title: ${form('track-title')}.`,
  ];
  const shape = [
    `- A control's corner is ${form('radius-control')}, a card's ${form('radius-card')}, a tag's ${form('radius-tag')}, and the end of a bar ${form('radius-mark')}.`,
    `- A card stands on ${code('ground')} with a ${code('line')} line. Shade is ${form('shade')}. A state is ${form('tag')}. Rows are parted by ${form('rules')}. Things start ${form('density')}.`,
  ];

  const names = setNames(readList()), list = notShown(system), moved = (['light', 'dark'] as const).flatMap((t) => names.colours.flatMap((n) => { const x = system[t][n.name]; return x?.stated ? [`${wordsOf(n.name).words.toLowerCase()} in the ${t} theme (the brand's ${x.stated}, used as ${x.value})`] : []; }));
  const unset = (['light', 'dark', 'both'] as const).flatMap((t) => Object.entries(system[t]).filter(([, x]) => x.value === null && x.from === 'chosen').map(([n]) => `${t === 'both' ? '' : `${t} `}${n}`));
  const missing = [
    ...(system.themes.shown.length === 1 ? [`- **The ${other} theme** is ours. ${plain(system.themes.why ?? '')}`] : []),
    list.length ? `- **Not shown, and worked out by rule:** ${both(list)}.` : '- Every part a dashboard draws was seen in the material.',
    ...(moved.length ? [`- **Moved so that it reads:** ${both(moved)}.`] : []),
    system.assets.logo ? '- The logo was given as a file.' : "- No logo was given, and none is drawn: the product's first letter stands in its place.",
    ...(unset.length ? [`- ${TO_WRITE} ${both(unset)} ${unset.length === 1 ? 'is' : 'are'} not decided yet. Set ${unset.length === 1 ? 'it' : 'them'} in \`brand.json\` and take this line out.`] : []),
    `- ${TO_WRITE} open \`evidence/brand.html\` and name what still tells the dashboard from the brand's own page, or say that nothing does.`,
  ];
  const large = lch(is('ground') ?? '#FFFFFF').L > 0.5 ? 'light' : 'dark';
  return [`# ${system.brand}`, '', `Read from ${both(system.source.map((s) => plain(s.ref, 120)))} on ${system.source[0]?.read ?? ''}. The brand's page is ${large}.`, '', '## The main colour', '', ...colour, '', '## How much of it a page carries', '', much, '', '## Type', '', ...type, '', '## Corners and lines', '', ...shape, '', '## What was not in the material', '', ...missing, ''].join('\n');
}
