/**
 * The markup, the stylesheet and the one script of the page `show.ts` writes. The page's own frame is neutral, so that a
 * brand's colours are judged on a grey and not on themselves; everything of the brand is drawn with its own values.
 *
 * One grid of twelve columns, one gap, one corner, four sizes of type. A pair is always the brand on the left.
 */
import type { Theme } from '../evidence.ts';
import { FORMS, formOf, GROUPS, wordsOf } from '../names.ts';
import { escapeHtml as e, plain, type BrandSystem, type Value } from '../system.ts';

export type Picture = { url: string; from: string; words: string; file: string; theme: Theme };
export type Moved = { theme: Theme; name: string; stated: string; used: string; why: string };
export type Shown = {
  brand: string; system: BrandSystem; face: { drawn: string; own: boolean; lent: boolean }; pages: Picture[]; phone: Picture | null;
  /** `light.ground`: names nobody has decided, drawn in Meridian's own value. */
  lent: Set<string>; moved: Moved[]; left: string[]; logo: boolean;
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (iso: string) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}` : plain(String(iso), 20); };
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const address = (ref: string) => plain(ref, 120).replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '');
const hex = (v: string | number) => (/^#/.test(String(v)) ? String(v).toUpperCase() : String(v));
const sentence = (s: string) => { const t = plain(s).replace(/[.\s]+$/, ''); return t ? `${t.charAt(0).toUpperCase()}${t.slice(1)}.` : ''; };

// ---- frames --------------------------------------------------------------------------------------------------------

const WORN: Record<string, [string, string]> = { home: ['Home', 'one page of a dashboard in this look'], list: ['A list', 'customers, their plan and their state'], record: ['A record', 'one customer'], 'sign-in': ['Sign-in', 'the first page a person sees'] };
const live = (page: string, w: number, h: number, name: string) => `<div class="live" data-page="${page}" data-w="${w}" data-h="${h}"><iframe title="${name}" tabindex="-1" sandbox="allow-same-origin"></iframe></div>`;
const caption = (name: string, words: string) => `<figcaption><b>${name}</b> ${words}</figcaption>`;
const opened = (name: string) => `<button class="open" type="button" aria-label="Enlarge: ${name}"></button>`;
const worn = (page: string) => { const [name, words] = WORN[page]!; return `<figure class="half"><div class="frame">${live(page, 1440, 900, name)}${opened(name)}</div>${caption(name, words)}</figure>`; };
const brandPage = (p: Picture) => `<figure class="half"><div class="frame"><img src="${p.url}" alt="${e(`${p.from}, ${p.words}`)}">${opened(e(p.from))}</div>${caption(e(p.from), e(p.words))}</figure>`;
const phones = (s: Shown) => `<figure class="half"><div class="frame phones">${s.phone ? `<div class="phone"><img src="${s.phone.url}" alt="${e(`${s.phone.from}, on a phone`)}">${opened('the brand on a phone')}</div>` : ''}<div class="phone">${live('home-phone', 390, 844, 'Home on a phone')}${opened('Home on a phone')}</div></div>${caption('On a phone', s.phone ? `${e(s.phone.from)}, and Home` : 'Home')}</figure>`;

function besides(s: Shown): string {
  const [first, ...more] = s.pages;
  const none = '<figure class="half"><div class="frame none"><p>No picture of the brand\'s own pages was read.<br>Give an address or a picture, and it stands here.</p></div><figcaption><b>The brand</b></figcaption></figure>';
  return `<section id="pages"><h2>The brand, and a dashboard in its look</h2><div class="grid">${first ? brandPage(first) : none}${worn('home')}${more.map(brandPage).join('')}</div></section>
<section><h2>More of the dashboard</h2><div class="grid">${['list', 'record', 'sign-in'].map(worn).join('')}${phones(s)}</div></section>`;
}

// ---- colours -------------------------------------------------------------------------------------------------------

/** Six to a row: what a brand is known by. The rest are among the values below. */
const PALETTE: [title: string, about: string, names: string[]][] = [
  ['Papers', 'What everything lies on', ['ground', 'frame', 'surface', 'surface-sunk', 'surface-raised', 'surface-inverse']],
  ['Main colour', 'The brand\'s own, and where it is spent', ['pigment', 'pigment-hover', 'on-pigment', 'accent', 'accent-ink', 'accent-tint']],
  ['Words', 'From first read to last, and links', ['ink', 'ink-2', 'ink-3', 'link', 'link-hover', 'on-head']],
  ['Lines and places', 'What parts one thing from another', ['line', 'line-strong', 'line-control', 'button-line', 'place', 'head']],
  ['States', 'Well, needs a look, wrong, news', ['positive', 'warning', 'critical', 'info', 'positive-tint', 'critical-tint']],
  ['Charts', 'Told apart beside each other', ['series-1', 'series-2', 'series-3', 'series-4', 'series-5', 'series-6']],
];
/** Under its swatch a name has one line. */
const SHORT: Record<string, string> = { 'pigment-hover': 'Pointed at', 'on-pigment': 'Words on it', 'accent-ink': 'As words', 'accent-tint': 'As a wash', 'link-hover': 'Link, pointed at', 'button-line': 'Second button' };
const by = (s: Shown, name: string, of: (v: Value, t: Theme) => string) => (['light', 'dark'] as const).map((t) => { const v = s.system[t][name]; return v ? `<span class="t-${t}">${of(v, t)}</span>` : ''; }).join('');
const chip = (name: string) => `<i class="chip" style="background:var(--${name})"></i>`;
const colours = (s: Shown) => `<section id="colours"><h2>Colours, and their jobs</h2>${PALETTE.map(([title, about, names]) => `<div class="grid row"><div class="side"><h3>${title}</h3><p>${about}</p></div><ul class="swatches">${names.filter((n) => s.system.light[n]).map((n) => `<li>${chip(n)}<b>${SHORT[n] ?? e(wordsOf(n).words)}</b>${by(s, n, (v) => e(hex(v.value!)))}</li>`).join('')}</ul></div>`).join('')}</section>`;

// ---- values --------------------------------------------------------------------------------------------------------

const OURS = new Set(['derived', 'ours']);
/** Where a value came from, as a person says it. */
export function sourceOf(v: Value, lent: boolean): string {
  if (lent) return 'Not decided yet. Meridian\'s own is drawn until it is.';
  const why = v.why ? sentence(v.why) : '', { seen } = v, where = seen ? ` <span class="file">${e(plain(String(seen.file), 80).replace(/^evidence\//, ''))}</span>` : '';
  const much = seen?.share && seen.share >= 0.0005 ? ` ${seen.share >= 0.1 ? Math.round(seen.share * 100) : (seen.share * 100).toFixed(1)}% of the page.` : '';
  const said = { given: 'Given.', read: 'Read.', measured: 'Measured.', chosen: 'Chosen.', derived: '', ours: 'Meridian\'s own.' }[v.from] ?? '';
  return `${[said, e(why)].filter(Boolean).join(' ')}${much}${where}`;
}
const mark = (v: Value, lent: boolean) => `<i class="mark ${lent ? 'lent' : OURS.has(v.from) ? 'ours' : 'theirs'}"></i>`;
function values(s: Shown): string {
  const row = (name: string, theme: Theme | 'both', v: Value) => {
    const { words, job } = wordsOf(name), lent = s.lent.has(`${theme}.${name}`), said = theme === 'both' ? e(formOf(name, v.value!)) : e(hex(v.value!));
    return `<li class="${theme === 'both' ? '' : `t-${theme}`}"><div class="what"><b>${e(words)}</b><span>${e(job)}</span></div><div class="is">${theme === 'both' ? '' : `<i class="chip" data-theme="${theme}" style="background:var(--${name})"></i>`}<span>${said}</span></div><p class="from">${mark(v, lent)}<span>${sourceOf(v, lent)}${v.stated ? ` The brand's own is ${e(hex(plain(String(v.stated), 40)))}.` : ''}</span></p></li>`;
  };
  const colour = GROUPS.map((g) => { const rows = (['light', 'dark'] as const).map((t) => g.names.flatMap(([n]) => (s.system[t][n] ? [row(n, t, s.system[t][n]!)] : [])).join('')).join(''); return rows ? `<h3>${g.title}</h3><ul class="values">${rows}</ul>` : ''; });
  const form = FORMS.map((g) => `<h3>${g.title}</h3><ul class="values">${g.names.flatMap(([n]) => (s.system.both[n] ? [row(n, 'both', s.system.both[n]!)] : [])).join('')}</ul>`);
  return `<section id="values"><h2>Every value, and where it came from</h2><p class="note"><span><i class="mark theirs"></i>From the brand: given, read, measured or chosen</span><span><i class="mark ours"></i>Worked out by us</span>${s.lent.size ? '<span><i class="mark lent"></i>Not decided yet</span>' : ''}</p>${colour.join('')}${form.join('')}</section>`;
}
const moved = (s: Shown) => `<section id="moved"><h2>What was moved so that it reads</h2>${s.moved.length ? `<ul class="values moves">${s.moved.map((m) => `<li><div class="what"><b>${e(wordsOf(m.name).words)}</b><span>${m.theme === 'light' ? 'Light' : 'Dark'} theme</span></div><div class="is"><i class="chip" style="background:${e(m.stated)}"></i><span>${e(hex(m.stated))}</span><span class="to" aria-label="is used as">&#8594;</span><i class="chip" style="background:${e(m.used)}"></i><span>${e(hex(m.used))}</span></div><p class="from"><span>${e(m.why)}</span></p></li>`).join('')}</ul>` : '<p class="note">Nothing of the brand\'s was moved: every colour it gave reads where it is used.</p>'}</section>`;

// ---- the whole -----------------------------------------------------------------------------------------------------

export function pageOf(s: Shown): string {
  const { system } = s, { shown } = system.themes, all = ([...shown, 'both'] as const).flatMap((p) => Object.entries(system[p]).map(([n, v]) => ({ v, lent: s.lent.has(`${p}.${n}`) }))), ours = all.filter((x) => !x.lent && OURS.has(x.v.from)).length;
  const sources = (Array.isArray(system.source) ? system.source : []).filter((x) => x && typeof x.ref === 'string'), places = sources.filter((x) => x.kind !== 'words'), read = places[0] ?? sources[0], from = (places.length ? places : sources).map((x) => address(x.ref));
  const themes = shown.length === 2 ? 'Light and dark are both the brand\'s' : `${shown[0] === 'dark' ? 'Dark' : 'Light'} is the brand's. ${shown[0] === 'dark' ? 'Light' : 'Dark'} is made from it`;
  const type = plain(String(system.face.name ?? ''), 60), face = s.face.lent ? `Not decided yet. Drawn in ${s.face.drawn}` : s.face.own || type === s.face.drawn ? `${type}, the brand's own` : `${type}. ${s.face.drawn} stands in for it`;
  const facts: [string, string][] = [['Themes', themes], ['Typeface', face], ['Values', ours ? `${all.filter((x) => !x.lent).length - ours} from the brand, ${ours} worked out` : `All ${all.length} from the brand`], ['Logo', s.logo ? 'Given, and drawn' : 'None given. A letter stands in its place']];
  const left = s.left.length ? `<div class="left"><h2>Not finished: ${s.left.length} ${s.left.length === 1 ? 'thing is' : 'things are'} left</h2><ul>${s.left.slice(0, 8).map((l) => `<li>${e(plain(l, 240))}</li>`).join('')}${s.left.length > 8 ? `<li>and ${s.left.length - 8} more, which the check names</li>` : ''}</ul></div>` : '';
  const pick = (t: Theme, word: string) => `<button type="button" data-set="${t}" aria-pressed="${system.themes.default === t}">${word}</button>`;
  return `<header class="bar"><div class="wrap"><a class="name" href="#top">${e(s.brand)}</a><nav aria-label="On this page"><a href="#pages">Pages</a><a href="#colours">Colours</a><a href="#parts">Parts</a><a href="#values">Values</a><a href="#moved">Moved</a></nav><div class="switch" role="group" aria-label="Theme">${pick('light', 'Light')}${pick('dark', 'Dark')}</div></div></header>
<main class="wrap" id="top">
<section class="head"><h1>${e(s.brand)}</h1><p class="lead">The look of a dashboard${read ? `, from ${e(list(from).slice(0, 220))}, read on ${e(day(read.read))}` : ''}.</p><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>${left}</section>
${besides(s)}
${colours(s)}
<section id="parts"><h2>Every part, once</h2><div class="frame sheet"><div class="live" data-page="sheet" data-small="sheet-phone" data-w="1232" data-small-w="358"><iframe title="Type, corners, controls, a table and every chart in this look" tabindex="-1" sandbox="allow-same-origin"></iframe></div></div></section>
${values(s)}
${moved(s)}
</main>
<dialog aria-label="Enlarged"><button type="button" class="close">Close</button><div class="large"></div></dialog>
<noscript><p class="wrap note">This page draws the dashboard with a script of its own. It asks nothing of a network.</p></noscript>`;
}

export const STYLE = `
:root{--m-paper:#f6f6f7;--m-card:#fff;--m-ink:#17171b;--m-ink2:#5d5d67;--m-line:rgb(20 20 30/.11);--m-on:#fff;--m-gap:24px;--m-r:10px;--m-font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
:root[data-theme=dark]{--m-paper:#0f0f11;--m-card:#17171a;--m-ink:#f1f1f3;--m-ink2:#a5a5af;--m-line:rgb(255 255 255/.13);--m-on:#2c2c31}
*{box-sizing:border-box;margin:0}html{scroll-padding-top:80px;background:var(--m-paper);-webkit-text-size-adjust:100%}
body{font:14px/1.5 var(--m-font);color:var(--m-ink);background:var(--m-paper);-webkit-font-smoothing:antialiased}
ul{list-style:none;padding:0}b,h1,h2,h3,dt{font-weight:600}a{color:inherit;text-decoration:none}img,iframe{display:block;border:0}
.wrap{max-width:1280px;margin:0 auto;padding:0 24px}
.bar{position:sticky;top:0;z-index:2;background:color-mix(in srgb,var(--m-paper) 92%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--m-line)}
.bar .wrap{display:flex;align-items:center;height:56px;gap:var(--m-gap)}
.name{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
nav{display:flex;gap:20px;margin-left:auto;color:var(--m-ink2);font-size:13px}nav a:hover{color:var(--m-ink)}
.switch{display:flex;padding:2px;border-radius:8px;background:var(--m-line);flex:none}
.switch button{all:unset;box-sizing:border-box;min-width:60px;height:30px;padding:0 12px;border-radius:6px;font-size:13px;font-weight:500;text-align:center;color:var(--m-ink2);cursor:pointer}
.switch button[aria-pressed=true]{background:var(--m-on);color:var(--m-ink);box-shadow:0 1px 2px rgb(0 0 0/.12)}
button:focus-visible,a:focus-visible{outline:2px solid var(--m-ink)!important;outline-offset:2px}
section{padding-top:72px}section.head{padding-top:56px}main{padding-bottom:96px!important}
h1{overflow-wrap:anywhere;font-size:40px;line-height:1.1;letter-spacing:-.025em}h2{font-size:20px;line-height:1.3;letter-spacing:-.012em;margin-bottom:20px}h3{font-size:14px;line-height:20px}
.lead{margin-top:12px;font-size:16px;color:var(--m-ink2);max-width:72ch;text-wrap:pretty;overflow-wrap:anywhere}
.facts{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--m-gap);margin-top:32px;padding-top:20px;border-top:1px solid var(--m-line)}
dt{font-size:13px}dd{color:var(--m-ink2);font-size:13px;text-wrap:pretty}
.left{margin-top:32px;padding:20px 24px;border:1px solid var(--m-line);border-radius:var(--m-r);background:var(--m-card)}.left h2{font-size:14px;margin-bottom:8px}.left li{font-size:13px;color:var(--m-ink2);padding:2px 0;overflow-wrap:anywhere}
.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:32px var(--m-gap)}.half{grid-column:span 6}
.frame{position:relative;aspect-ratio:1440/900;overflow:hidden;border-radius:var(--m-r);background:var(--m-card);box-shadow:0 0 0 1px var(--m-line)}
.frame>img,.phone>img{width:100%;height:100%;object-fit:cover;object-position:top left}
.live{position:absolute;inset:0;overflow:hidden}.live iframe{position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;background:transparent}
.open{all:unset;position:absolute;inset:0;cursor:zoom-in}
figcaption{margin-top:12px;font-size:13px;color:var(--m-ink2)}figcaption b{color:var(--m-ink);margin-right:6px}
.none{display:grid;place-items:center;text-align:center;color:var(--m-ink2);font-size:13px}
.phones{display:flex;justify-content:center;gap:var(--m-gap);padding:16px;background:none}.phone{position:relative;height:100%;aspect-ratio:390/844;overflow:hidden;border-radius:var(--m-r);background:var(--m-card);box-shadow:0 0 0 1px var(--m-line)}
.row{padding:24px 0;border-top:1px solid var(--m-line);align-items:start}h2+.row{border-top:0;padding-top:0}.row:last-child{padding-bottom:0}
.side{grid-column:span 3}.side p{font-size:13px;color:var(--m-ink2)}
.swatches{grid-column:span 9;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:20px 16px}
.swatches li{font-size:12px;line-height:18px;color:var(--m-ink2)}.swatches b{display:block;color:var(--m-ink)}
.chip{display:block;border-radius:6px;box-shadow:inset 0 0 0 1px var(--m-line)}.swatches .chip{height:56px;margin-bottom:10px;border-radius:8px}
.swatches span,.is span{font-variant-numeric:tabular-nums}
.sheet{aspect-ratio:auto}.sheet .live{position:relative}
.note{font-size:13px;color:var(--m-ink2)}#values>.note{display:flex;flex-wrap:wrap;gap:4px 20px;margin:-8px 0 4px}.note .mark{margin:0 8px 0 0;vertical-align:1px}
#values h3{margin:36px 0 10px}
.values{border-top:1px solid var(--m-line)}
.values li{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:0 var(--m-gap);padding:11px 0;border-bottom:1px solid var(--m-line);font-size:13px;line-height:20px}
.what{grid-column:span 5;display:grid;grid-template-columns:2fr 3fr;gap:0 var(--m-gap)}.what span{color:var(--m-ink2)}
.is{grid-column:span 2;display:flex;align-items:flex-start;gap:10px;min-width:0}.is .chip{flex:none;width:20px;height:20px}
.from{grid-column:span 5;display:flex;gap:10px;color:var(--m-ink2);text-wrap:pretty;overflow-wrap:anywhere}.file{overflow-wrap:normal}
.moves .is{grid-column:span 3}.moves .from{grid-column:span 4}.to{color:var(--m-ink2)}
.mark{display:inline-block;flex:none;width:8px;height:8px;margin-top:6px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--m-ink2)}.mark.theirs{background:var(--m-ink);box-shadow:none}.mark.lent{border-radius:0;transform:rotate(45deg)}
:root[data-theme=light] .t-dark,:root[data-theme=dark] .t-light{display:none!important}
dialog{border:0;padding:0;max-width:none;max-height:none;background:none;margin:auto;overflow:visible}dialog::backdrop{background:rgb(10 10 14/.72)}
.large{position:relative;overflow:hidden;border-radius:var(--m-r);background:var(--m-card)}.large img{width:100%;height:100%;object-fit:cover;object-position:top left}
.close{all:unset;position:absolute;right:0;bottom:calc(100% + 10px);height:32px;padding:0 14px;border-radius:8px;background:var(--m-card);color:var(--m-ink);font-size:13px;font-weight:500;cursor:pointer}
@media (max-width:900px){nav{display:none}.switch{margin-left:auto}.facts{grid-template-columns:repeat(2,1fr)}.half,.side,.swatches{grid-column:1/-1}.row{gap:16px}}
@media (max-width:600px){:root{--m-gap:16px}.wrap{padding:0 16px}section{padding-top:56px}section.head{padding-top:36px}h1{font-size:32px}.lead{font-size:15px}
.grid{row-gap:24px}.row{row-gap:16px}.swatches{grid-template-columns:repeat(3,minmax(0,1fr));gap:20px 12px}.phones{aspect-ratio:auto;padding:16px}.phone{height:auto;flex:1;max-width:190px}
.values li{grid-template-columns:minmax(0,1fr) auto;gap:2px 16px;padding:12px 0}.what{grid-column:auto;display:block}.what span{display:none}.moves .what span{display:block}.is,.moves .is{grid-column:auto}.from,.moves .from{grid-column:1/-1;margin-top:4px}.is{justify-content:flex-end;max-width:176px;text-align:right}.moves .is{grid-column:1/-1;justify-content:flex-start;max-width:none;margin-top:4px}
.switch button{height:36px}}
@media print{.bar{position:static}}
`;

export const CLIENT = `(() => {
  const root = document.documentElement, data = JSON.parse(document.getElementById('specimen').textContent), worn = document.getElementById('worn').textContent.replaceAll('<\\\\/', '</');
  // A picture of a phone is a phone's on any screen, and a desk's a desk's.
  const sheet = (touch) => data.css.replace('/*{{tokens}}*/', () => worn).replace(/\\((pointer|any-pointer|hover|any-hover):\\s*(fine|coarse|hover|none)\\)/g, (_, k, v) => ((v === 'coarse' || v === 'none') === touch ? '(min-width:0px)' : '(max-width:0px)'));
  const css = { true: sheet(true), false: sheet(false) }, still = '*,*::before,*::after{animation:none!important;transition:none!important}html,body{overflow:hidden!important}';
  // What the product places by script stands where the words of this typeface put it.
  const follow = (d) => { for (const e of d.querySelectorAll('[data-follows]')) {
    const [id, x, y, w, h] = e.dataset.follows.split(' ').map(Number), to = d.querySelector('[data-led="' + id + '"]').getBoundingClientRect();
    e.style.width = to.width + w + 'px'; if (e.style.height) e.style.height = to.height + h + 'px';
    const at = e.getBoundingClientRect(), m = new DOMMatrix(d.defaultView.getComputedStyle(e).transform);
    e.style.transform = 'translate(' + (m.m41 + to.left + x - at.left) + 'px,' + (m.m42 + (e.style.height ? to.top + y - at.top : 0)) + 'px)';
  } };
  const fill = (box, page, w, h, done) => {
    const frame = box.querySelector('iframe') || box.appendChild(document.createElement('iframe')), touch = w < 600;
    frame.style.width = w + 'px'; frame.style.height = h + 'px';
    frame.onload = () => { const d = frame.contentDocument; if (d) { d.documentElement.dataset.theme = root.dataset.theme; d.fonts.ready.then(() => { follow(d); done && done(d, frame); }); } };
    frame.srcdoc = '<!doctype html>' + data.pages[page].replace('<html', '<html data-theme="' + root.dataset.theme + '"').replace('<body', () => '<head><meta charset="utf-8"><style>' + css[touch].replaceAll('</', '<\\\\/') + '</style><style>' + still + '</style></head><body');
  };
  const scale = (box, w) => { const k = box.clientWidth / w, f = box.querySelector('iframe'); f.style.transform = k === 1 ? 'none' : 'scale(' + k + ')'; return k; };
  const boxes = [...document.querySelectorAll('main .live')];
  for (const box of boxes) {
    const { page, small, smallW, w, h } = box.dataset;
    if (!small) { fill(box, page, +w, +h); new ResizeObserver(() => scale(box, +w)).observe(box); continue; }
    // The sheet is as tall as it is, and a narrow screen has one of its own.
    let now = '', tall = 0;
    const fit = () => { const k = scale(box, now === small ? +smallW : +w); box.style.height = tall * k + 'px'; };
    const draw = () => {
      const next = box.clientWidth < 700 ? small : page;
      if (next === now) return fit();
      now = next;
      fill(box, next, next === small ? +smallW : +w, 900, (d, frame) => {
        for (const s of d.querySelectorAll('[data-size-of]')) { const t = s.closest('p').parentElement.querySelector('[data-set] > *'); s.textContent = Math.round(parseFloat(d.defaultView.getComputedStyle(t).fontSize) * 10) / 10 + ' px, '; }
        tall = d.querySelector('[data-specimen]').offsetHeight; frame.style.height = tall + 'px'; fit();
      });
    };
    new ResizeObserver(draw).observe(box);
  }
  const buttons = [...document.querySelectorAll('[data-set]')], dialog = document.querySelector('dialog'), large = dialog.querySelector('.large');
  const frames = () => [...document.querySelectorAll('.live iframe, .large iframe')];
  for (const b of buttons) b.onclick = () => {
    root.dataset.theme = b.dataset.set;
    for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
    for (const f of frames()) if (f.contentDocument) f.contentDocument.documentElement.dataset.theme = b.dataset.set;
  };
  for (const b of document.querySelectorAll('.open')) b.onclick = () => {
    const box = b.parentElement, one = box.querySelector('.live'), img = box.querySelector('img'), w = one ? +one.dataset.w : box.classList.contains('phone') ? 390 : 1440, h = one ? +one.dataset.h : w === 390 ? 844 : 900;
    const k = Math.min(1, (innerWidth - 32) / w, (innerHeight - 120) / h);
    large.replaceChildren(); large.style.width = w * k + 'px'; large.style.height = h * k + 'px';
    if (one) { const box = document.createElement('div'); box.className = 'live'; large.append(box); fill(box, one.dataset.page, w, h); box.querySelector('iframe').style.transform = 'scale(' + k + ')'; box.querySelector('iframe').setAttribute('sandbox', 'allow-same-origin'); } else large.append(img.cloneNode());
    dialog.showModal();
  };
  dialog.onclick = (e) => { if (!e.target.closest('.large')) dialog.close(); };
  dialog.onclose = () => large.replaceChildren();
})();`;
