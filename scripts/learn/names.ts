/**
 * What each name of the look is, in words a brand's owner reads. The page of `show.ts`, the outline of `outline.ts` and
 * the hand-over of `index.ts` all say a name this way; tests/learn-show.test.ts holds the list whole.
 */
export type Group = { title: string; about: string; names: [name: string, words: string, job: string][] };

export const GROUPS: Group[] = [
  { title: 'Papers', about: 'What everything lies on.', names: [
    ['ground', 'Page', 'The paper under everything'],
    ['frame', 'Side bar', 'The navigation and the bar at the top'],
    ['surface', 'Card', 'Cards and tables'],
    ['surface-sunk', 'Recess', 'A well inside a card, and the track of a switch'],
    ['surface-raised', 'Menu', 'Menus, dialogs and notices'],
    ['surface-inverse', 'Tooltip', 'The paper of a tooltip'],
  ] },
  { title: 'Words', about: 'From what is read first to what is read last.', names: [
    ['ink', 'Words', 'Titles, figures and text'],
    ['ink-2', 'Second words', 'Labels and secondary text'],
    ['ink-3', 'Captions', 'Captions, axes and placeholders'],
    ['ink-inverse', 'Words on a tooltip', 'Text on the tooltip\'s paper'],
    ['link', 'Link', 'A name that opens a record'],
    ['link-hover', 'Link, pointed at', 'The same link under the pointer'],
  ] },
  { title: 'Main colour', about: 'The brand\'s own colour, and where it is spent.', names: [
    ['pigment', 'Main button', 'What the one main action is filled with'],
    ['pigment-hover', 'Main button, pointed at', 'The same button under the pointer'],
    ['on-pigment', 'Words on the main button', 'The label of the main action'],
    ['accent', 'Mark', 'The focus ring, the marker of the current page, the lit mark of a chart'],
    ['accent-hover', 'Mark, pointed at', 'The same mark under the pointer'],
    ['accent-ink', 'Colour as words', 'A link in a sentence, and a figure that carries the finding'],
    ['accent-tint', 'Colour as a wash', 'A chosen row, and selected text'],
    ['on-accent', 'Words on the mark', 'Text on the mark\'s own colour'],
  ] },
  { title: 'Lines and buttons', about: 'What parts one thing from another.', names: [
    ['line', 'Line', 'Between rows, and around a card'],
    ['line-strong', 'Strong line', 'The edge of a control at rest'],
    ['line-control', 'Field edge', 'The edge of a checkbox and of a field'],
    ['on-button', 'Words on the second button', 'The label of a button that is not the main one'],
    ['button-line', 'Edge of the second button', 'The line around it'],
    ['field', 'Field', 'The paper of a field and a search box'], ['chosen', 'Chosen option', 'The paper of the chosen part of a switch'],
    ['chosen-line', 'Edge of the chosen option', 'The line around it'],
  ] },
  { title: 'Navigation and tables', about: 'Where a person is, and what a column holds.', names: [
    ['place', 'Current page', 'The fill of the current page in the navigation'],
    ['on-place', 'Words of the current page', 'Its name and its icon'],
    ['place-line', 'Edge of the current page', 'The line around it'],
    ['head', 'Table head', 'The band the column names stand on'],
    ['on-head', 'Column names', 'The words of a table\'s head'],
  ] },
  { title: 'The feature card', about: 'The one card a page sets apart.', names: [
    ['tile', 'Feature card', 'Its paper'],
    ['on-tile', 'Words on it', 'Its figure and its text'],
    ['tile-line', 'Its edge', 'The line around it'],
    ['tile-mark', 'Its strokes', 'The marks of the scale it draws'],
    ['spark', 'Now', 'The one light mark, at the present day'],
  ] },
  { title: 'States', about: 'What is well, what needs a look, what is wrong, and what is only news.', names: [
    ['positive', 'Well', 'A mark for what is as it should be'], ['positive-ink', 'Well, as words', 'The words of its tag'], ['positive-tint', 'Well, as paper', 'The paper of its tag'],
    ['warning', 'Needs a look', 'A mark for what needs somebody soon'], ['warning-ink', 'Needs a look, as words', 'The words of its tag'], ['warning-tint', 'Needs a look, as paper', 'The paper of its tag'],
    ['critical', 'Wrong', 'A mark for what is broken'], ['critical-ink', 'Wrong, as words', 'The words of its tag'], ['critical-tint', 'Wrong, as paper', 'The paper of its tag'],
    ['info', 'News', 'A mark for what is only news'], ['info-ink', 'News, as words', 'The words of its tag'], ['info-tint', 'News, as paper', 'The paper of its tag'],
  ] },
  { title: 'Charts', about: 'Six colours told apart beside each other, and two greys to compare with.', names: [
    ...[1, 2, 3, 4, 5, 6].map((n): [string, string, string] => [`series-${n}`, `Chart colour ${n}`, n === 1 ? 'The first series, and a series alone' : `Series ${n} of a chart`]),
    ['chart-neutral', 'Comparison', 'A bar that is there to compare'],
    ['chart-neutral-strong', 'Comparison line', 'A line that is there to compare'],
  ] },
  { title: 'People', about: 'Six quiet tints behind initials.', names: [1, 2, 3, 4, 5, 6].map((n) => [`avatar-${n}`, `Person ${n}`, 'Behind the initials of a person or a customer']) },
];

export const FORMS: Group[] = [
  { title: 'Corners', about: '', names: [
    ['radius-control', 'Corner of a control', 'Buttons and switches'], ['radius-field', 'Corner of a field', 'Fields, selects and search'], ['radius-card', 'Corner of a card', 'Cards and menus'], ['radius-tag', 'Corner of a tag', 'States and counts'], ['radius-mark', 'End of a bar', 'Bars, columns and tracks'],
  ] },
  { title: 'Weights and spacing', about: '', names: [
    ['weight-title', 'Weight of a title', 'The name of a page'], ['weight-card', 'Weight of a card\'s title', 'The name of a card'], ['weight-figure', 'Weight of a figure', 'The number a card is there to show'],
    ['weight-label', 'Weight of a label', 'Labels, tags and the current page'], ['weight-action', 'Weight of a button', 'The words of a button'], ['weight-head', 'Weight of a column name', 'The words of a table\'s head'],
    ['track-title', 'Spacing of a title', 'Added between its letters'], ['track-figure', 'Spacing of a figure', 'Added between its digits'], ['track-text', 'Spacing of other words', 'Added between their letters'],
  ] },
  { title: 'Forms', about: '', names: [
    ['shade', 'Shade', 'How a card is lifted'], ['glow', 'Light', 'Whether anything gives off light'], ['tag', 'Tag', 'How a state is drawn'], ['rules', 'Rows', 'How the rows of a table are parted'], ['density', 'Room', 'How large things are to begin with'],
    ['shell', 'Navigation', 'Where it stands beside a page'], ['hold', 'Parts', 'What holds a part of a page'], ['scale', 'Large words', 'How far they stand from the small ones'], ['trend', 'Leading days', 'How the leading figure\'s days are drawn'],
  ] },
];

/** What each word of form draws. */
export const WORDS: Record<string, Record<string, string>> = {
  shade: { none: 'none: a line parts a card from the page', soft: 'soft: only what floats casts one', lifted: 'lifted: every card casts one' },
  glow: { flat: 'flat: nothing shines', lit: 'lit: the present day and a chart\'s line shine' },
  tag: { quiet: 'a dot and a word, and a tag only where one is needed', marked: 'a dot in its own hue and a word', outlined: 'a tag with an edge in its own hue', filled: 'a tag with a pale fill and no edge' },
  rules: { lines: 'a line between two rows', room: 'room between two rows, and no line' },
  density: { compact: 'compact', comfortable: 'comfortable', roomy: 'roomy' },
  shell: { side: 'a column at the left, edge to edge', top: 'a bar across the window', inset: 'a column on the ground, and the page a sheet beside it' },
  hold: { cards: 'a box each, with a gap between them', open: 'no box: hairlines across the whole page', bands: 'large round fields of colour, with cards in them', rows: 'no box: a strip with a name, and dense lines under it' },
  scale: { even: 'even: a figure is three times a word', fine: 'large, and set light', loud: 'as large as the page holds', small: 'hardly larger, told by weight' },
  trend: { pen: 'thin strokes', bars: 'columns that fill their width', line: 'a line over a wash' },
};

const ALL = new Map([...GROUPS, ...FORMS].flatMap((g) => g.names.map(([name, words, job]) => [name, { words, job, group: g.title }] as const)));
/** A name in words; a name this list does not hold yet is said as it is written. */
export const wordsOf = (name: string): { words: string; job: string; group: string } => ALL.get(name) ?? { words: name, job: '', group: 'Other' };
/** A value of form as a person says it. */
export function formOf(name: string, value: string | number): string {
  if (name.startsWith('radius-')) return Number(value) >= 100 ? 'fully round' : Number(value) === 0 ? 'square' : `${value} px`;
  if (name.startsWith('track-')) return Number(value) === 0 ? 'none added' : `${Number(value) > 0 ? '+' : '\u2212'}${Math.abs(Number(value))} em`;
  return WORDS[name]?.[String(value)] ?? String(value);
}
