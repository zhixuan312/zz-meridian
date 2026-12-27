/**
 * Walk through the assistant against a running build.
 *
 *   node scripts/assistant.ts --base <url> --expect off
 *   node scripts/assistant.ts --base <url> --expect on --llm <fake llm url> --key <the app's ASSISTANT_API_KEY>
 *
 * off: no panel, no launcher and no Ask on any rail route or embed view, and POST /api/assistant answers 404.
 * on:  the launcher opens the panel, a question gets the streamed reply, the model was told which page it was on, a
 *      reply renders as markdown, the thread survives following the rail, Clear empties it, the layout holds at 1440px
 *      and 390px, a provider that refuses the key says so, and the key itself never reaches the browser.
 *
 * Beyond the panel, the walk-through drives the template's own sample where it is still there. On Home: its facts of a
 * year ("A year, counted") with the assistant off and again once it is switched off; the view context it hands the
 * model, three of whose lines are matched by their shape, so a sample whose figures move still passes; the question
 * its revenue leaves for the panel; and `view_home` for the last 90 days, whose answer is the fake model quoting the first insight of the
 * result it received (scripts/fake-llm.ts), recognised by its address and by being a line of that context, never by a
 * sentence written here. On /members, a lookup through its prepared query (`explore_members`) with no Proposal, an
 * approved change by the ids it drilled shown without a reload and its Activity line arriving on Now's "Changes" open in
 * a second tab, a dismissed removal, a row-menu change the next lookup finds, and a waiting removal expiring on a reload
 * into /keys; there, a key's revocation, a change /keys makes, expiring on moving on; on /usage and /tests, the first
 * question each page's specification lists, asked through that page's prepared query (`explore_usage`, `explore_tests`),
 * handed there and no other page's, whose answer is the fake model quoting the first group line of the result it
 * received; and the Settings switch. A product that removed one of those pages has no such flow to walk: each step says
 * `n/a` with the reason, and the rest still runs. Whether a sample surface is there is decided from its files
 * (scripts/lib/sample.ts), so Meridian's own repository, which has every one, always walks all of them.
 *
 * Controls are found through open shadow roots (scripts/lib/deep.ts), so a design system whose buttons, rows and menus are
 * web components is walked the same way: a control is searched for under the light-DOM container that holds it (the panel,
 * the page's scroll region, the rail's `nav`) and named by its rendered text.
 *
 * A rail may draw only the part of the navigation its page belongs to. The walk-through therefore follows only a link that is on
 * screen (the first one that is neither the page it is on nor an Atlas page), and where a step needs a page the rail on screen
 * does not link to, it opens that address.
 */
import path from 'node:path';
import { slug } from '../src/app.config.ts';
import { launch } from './lib/chrome.ts';
import { DEEP_SOURCE } from './lib/deep.ts';
import { APP_DIR, discover, railRoutes } from './lib/routes.ts';
import { exploreSurfaces, sampleSurfaces } from './lib/sample.ts';
import { holdArgs } from './lib/args.ts';

const SAMPLE = sampleSurfaces(path.resolve(import.meta.dirname, '..'), APP_DIR);
const EXPLORE = exploreSurfaces(path.resolve(import.meta.dirname, '..'), APP_DIR);

const args = process.argv.slice(2);
holdArgs('assistant', args, ['--base', '--expect', '--key', '--llm']);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const base = (opt('--base') ?? '').replace(/\/$/, '');
const expect = opt('--expect');
const llm = opt('--llm')?.replace(/\/$/, '');
const key = opt('--key');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

if (!base || (expect !== 'off' && expect !== 'on') || (expect === 'on' && (!llm || !key))) {
  console.error('usage: node scripts/assistant.ts --base <url> --expect off | --expect on --llm <url> --key <key>');
  process.exit(1);
}

const ok = (what: string) => console.log(`ok   assistant ${expect}: ${what}`);
/** The steps the product has no sample surface for: printed `n/a` as they pass, and once at the end as `judged nothing:`, which
 *  verify carries to the coverage line, so a walk-through that ran none of its sample steps does not read as one that ran all. */
const skipped: string[] = [];
const na = (what: string, why: string) => { skipped.push(what.replace(/, /g, '; ')); console.log(`n/a  assistant ${expect}: ${what} (${why})`); };
const { routes: rail, landing } = await railRoutes();
const fail = (why: string): never => { throw new Error(why); };
const until = async <T>(what: string, read: () => Promise<T>, done: (v: T) => boolean, ms = 15000) => {
  let v = await read();
  for (const end = Date.now() + ms; !done(v) && Date.now() < end; ) { await sleep(200); v = await read(); }
  return done(v) ? v : fail(`timed out waiting for ${what} (last: ${JSON.stringify(v)})`);
};

/** A browser whose every page defines the deep-DOM helpers. */
const browser = async () => { const p = await launch(); await p.send('Page.addScriptToEvaluateOnNewDocument', { source: DEEP_SOURCE }); return p; };
const page = await browser();
/** Page expressions: the panel, the page's own content, and the controls in the panel. The panel is a `[data-assistant]`
 *  element that is not marked `omit`: the column is an `aside` and the phone sheet a dialog's own element, and page nodes
 *  the assistant must not read are marked `data-assistant="omit"`. A bare `data-assistant` in JSX renders as
 *  `data-assistant="true"` — React stringifies a boolean on a custom attribute — so `[data-assistant=""]` matched nothing
 *  and every step after the first timed out. */
const PANEL = `deepQuery('[data-assistant]:not([data-assistant="omit"])')`;
const CONTENT = `deepQuery('[data-scroll-region]')`;
/** Every launcher in the markup, drawn or not. It stands twice, in the top bar and in the page's head, and the window draws
 *  one of the two: a press goes to the drawn one (`LAUNCHER`), and "no launcher" means none in the markup at all. */
const LAUNCHERS = `deepQueryAll('[data-assistant-launcher]')`;
const LAUNCHER = `${LAUNCHERS}.find((b) => b.getBoundingClientRect().width > 0)`;
const MESSAGE = `deepQuery('textarea[aria-label="Message"]', ${PANEL})`;
const SEND = `deepQuery('button[aria-label="Send"]', ${PANEL})`;
const PROPOSALS = `deepQueryAll('article[aria-label^="Proposal from Assistant"]', ${PANEL})`;
/** The card a page heads `title`: the outermost element around that heading that holds no other heading. */
const card = (title: string) => `(() => { const h = deepQueryAll('h2', ${CONTENT}).find((x) => deepText(x).trim() === ${JSON.stringify(title)}); let c = h; while (c && c.parentElement && deepQueryAll('h2', c.parentElement).length === 1) c = c.parentElement; return c ?? null; })()`;
/** Home's facts of a year: a part the page draws whatever an agent does, so it is what the walk waits on with the assistant off. */
const YEAR = 'A year, counted';
const yearFacts = () => page.eval<number>(`deepQueryAll('li', ${card(YEAR)}).length`);
/** A message's text, as the fake model reads it: a string, or the text of its parts. */
const textOf = (content: unknown): string =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('') : '';

/** Type `text` into the panel and press Send. */
async function ask(text: string) {
  await page.eval(`${MESSAGE}.focus()`);
  await page.send('Input.insertText', { text });
  await until('Send to enable', () => page.eval<boolean>(`!${SEND}.disabled`), Boolean);
  await page.eval(`${SEND}.click()`);
}
/** What the assistant's latest text says (a Proposal card's own text is not the assistant speaking).
 *  `data-assistant-text` is the reply block's own handle: a reply is markdown, so its text may be in a paragraph, a
 *  list item or a table cell, and a selector that assumed a paragraph would break the day a model answers with a list. */
const said = () => page.eval<string>(`deepQueryAll('[data-assistant-text]', ${PANEL}).at(-1)?.textContent.trim() ?? ''`);
/** The titles of the Proposal cards in the panel. */
const proposals = () => page.eval<string[]>(`${PROPOSALS}.map((a) => a.getAttribute('aria-label'))`);
/** A table row's text: the member's name, role, team, status and activity. */
const row = (name: string) => page.eval<string | null>(`deepQueryAll('tr').map((r) => deepText(r)).find((t) => t.includes(${JSON.stringify(name)})) ?? null`);
/** Press with the mouse, as a person does: menus open on the pointer, not on a synthetic click. */
async function press(find: string) {
  const where = `(() => { const el = ${find}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()`;
  // A menu animates open: wait for the target to exist and stop moving.
  let at = await page.eval<{ x: number; y: number } | null>(where);
  for (let i = 0; i < 50; i++) {
    await sleep(150);
    const next = await page.eval<{ x: number; y: number } | null>(where);
    if (next && at && next.x === at.x && next.y === at.y) break;
    at = next;
  }
  if (!at) return fail(`nothing to press: ${find}`);
  // A control the layout has hidden at this width still answers a rect of 0x0, so the click below would land at the
  // page's top-left corner and the step would fail somewhere else entirely (another session lost twenty minutes to
  // exactly that on a pager hidden by a container query). Say which it is.
  if (at.x === 0 && at.y === 0) return fail(`the control is in the DOM but has no box at 0x0 — hidden at this width?: ${find}`);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'] as const) await page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
}
/** Press the button named `label` in the open Proposal card. */
const decide = (label: string) => press(`${PROPOSALS}.flatMap((a) => deepQueryAll('button', a)).find((b) => deepText(b).trim() === ${JSON.stringify(label)})`);
try {
  if (expect === 'off') {
    // Without an assistant, and outside any host, no agent control appears anywhere: no launcher, no panel, no Ask.
    // The product's own pages: the Design Atlas under /system is Meridian's documentation, whose specimens show agent controls.
    const ROUTES = [...rail.filter((r) => !r.startsWith('/system')), ...discover().filter((r) => r.startsWith('/embed/'))];
    for (const route of ROUTES) {
      await page.open(`${base}${route}`, { width: 1440 });
      await sleep(400);
      const found = await page.eval<number>(`deepQueryAll('[data-assistant], [data-assistant-launcher], [data-ask], button[aria-label^="Ask: "]').length`);
      if (found) fail(`${route} has ${found} agent control(s) with no assistant and no host`);
    }
    ok(`${ROUTES.length} pages and views have no panel, no launcher and no Ask`);
    // What the page found for the person does not depend on any agent.
    if (SAMPLE.home) {
      await page.open(`${base}/`, { width: 1440 });
      const facts = await until(`the facts of "${YEAR}" on Home`, yearFacts, (n) => n > 0);
      ok(`Home's "${YEAR}" states ${facts} facts with no assistant`);
    } else na(`Home's "${YEAR}" with no assistant`, 'the sample Home is not in this product');
    const status = (await fetch(`${base}/api/assistant`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"messages":[]}' })).status;
    if (status !== 404) fail(`POST /api/assistant answered ${status}, expected 404`);
    ok('POST /api/assistant answers 404');
  } else {
    const LAUNCH = `${LAUNCHER}.click()`;
    const panelOpen = () => page.eval<boolean>(`!!${PANEL}`);
    const openPanel = async () => { await page.eval(LAUNCH); await until('the panel to open', panelOpen, Boolean); };
    const stored = () => page.eval<string | null>(`localStorage.getItem(${JSON.stringify(`${slug}.assistant`)})`);
    const here = () => page.eval<string>(`location.pathname`);
    const cards = () => page.eval<{ text: string; buttons: string[] }[]>(`${PROPOSALS}.map((a) => ({ text: a.textContent, buttons: deepQueryAll('button', a).map((b) => deepText(b).trim()) }))`);
    // The rail's link, as navigate.ts finds it: a link inside a nav, the one on screen.
    const linkTo = (href: string) => `deepQueryAll('nav a[href="${href}"]').find((a) => a.getBoundingClientRect().width > 0)`;
    const follow = async (href: string) => { await press(linkTo(href)); await until(`the address to be ${href}`, here, (p) => p === href); };
    // The rail may draw only the part of the navigation the address belongs to: follow the link when it is on screen, open the address when it is not.
    const reach = async (href: string) => { if (await page.eval<boolean>(`!!${linkTo(href)}`)) await follow(href); else await page.open(`${base}${href}`, { width: 1440 }); };
    type Recorded = { messages?: { role: string; content: unknown; tool_call_id?: string; tool_calls?: { id: string; function: { name: string } }[] }[]; tools?: { function?: { name?: string } }[] };
    const recorded = async () => (await (await fetch(`${llm}/requests`)).json()) as Recorded[];
    /**
     * That the requests since `since`, all from `route`, were each handed `name` and no other page's prepared query, and
     * that the model called it: a lookup made through the page's prepared query, read from the fake model's record.
     */
    const lookedUp = async (route: string, name: string, since: number, reply: string) => {
      const requests = (await recorded()).slice(since);
      if (!requests.length) fail(`the lookup on ${route} reached no model`);
      for (const r of requests) {
        const prepared = (r.tools ?? []).map((t) => t.function?.name ?? '').filter((n) => n.startsWith('explore_'));
        if (prepared.join() !== name) fail(`a request from ${route} handed ${prepared.join(', ') || 'no prepared query'}, not ${name} alone; the reply read "${reply}"`);
      }
      if (!requests.at(-1)!.messages?.some((m) => m.tool_calls?.some((c) => c.function.name === name))) fail(`the lookup on ${route} did not call ${name}; the reply read "${reply}"`);
    };
    const LOCAL = `${slug}.assistant`;
    const ABOUT_PAGE = /^This is the .+ page\.$/;

    await page.open(`${base}${landing}`, { width: 1440 });
    if (!(await page.eval<boolean>(`!!${LAUNCHER}`))) fail(`no launcher on ${landing}`);
    ok(`the launcher is on ${landing}`);

    // The panel is a SEPARATE CHUNK, and this is what says so. The page is measured with the panel closed, then again
    // with it open: the scripts that appear in between are the panel's. If the launcher's own chunk carried the panel
    // — which it did until issue #7 — opening it fetches nothing new, because every page already had all of it.
    const loadedScripts = () => page.eval<string[]>(`performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.js')).map((e) => e.name)`);
    const beforeOpen = await loadedScripts();
    await openPanel();
    const panelChunks = (await loadedScripts()).filter((u) => !beforeOpen.includes(u));
    if (!panelChunks.length) fail('opening the panel downloaded no script a page with it closed had not already fetched, so the panel is in every page\'s first load');
    ok(`the panel is its own chunk: opening it fetched ${panelChunks.length} script(s) that a page with it closed never downloads`);
    ok('pressing the launcher opens the panel');

    await ask('What is this page?');
    const reply = await until('the reply', said, (t) => ABOUT_PAGE.test(t));
    ok(`the streamed reply reads "${reply}"`);
    const landingTitle = /^This is the (.+) page\.$/.exec(reply)![1];
    const told = `Page: ${landingTitle} (${landing})`;
    if (!JSON.stringify(await recorded()).includes(told)) fail(`no request to the model carried "${told}"`);
    ok(`the model request carried "${told}"`);

    if (SAMPLE.home) {
      if (landing !== '/') {
        await page.open(`${base}/`, { width: 1440 });
        await openPanel();
        await ask('What is this page?');
        await until('the reply', said, (t) => t === 'This is the Home page.');
      }
      const requests = await recorded();
      // The view's shared context (decision 0011): Home's own account of the company, as an Owner reads it. Each line
      // is matched by its shape, the definition word for word and the figures as figures, so the sample may move.
      const homeSystem = String(requests.filter((r) => JSON.stringify(r.messages?.[0]).includes('Page: Home (/)')).at(-1)?.messages?.find((m) => m.role === 'system')?.content ?? '');
      const viewContext = /<view-context>\n([\s\S]*?)\n<\/view-context>/.exec(homeSystem)?.[1] ?? '';
      const CHANGE = String.raw`(, ((up|down) [\d.]+%|unchanged) vs the previous \d+ days)?`;
      const POINTS = String.raw`(, ((up|down) [\d.]+ points|unchanged) vs the previous \d+ days)?`;
      const lines: [string, RegExp][] = [
        ['revenue with its definition', new RegExp(String.raw`^- Revenue: [^\d\s]*[\d,]+\.\d{2}${CHANGE}\. \(Billed for metered usage, before credits\.\)$`, 'm')],
        ['the gross margin an Owner reads', new RegExp(String.raw`^- Gross margin: [\d.]+%${POINTS}\. \(Revenue less compute cost, over revenue\.\)$`, 'm')],
        ['the day in progress, counted in no total', /^- \d{1,2} [A-Z][a-z]{2} is in progress and counted in no total\.$/m],
      ];
      for (const [what, shape] of lines) if (!shape.test(viewContext)) fail(`Home's view context does not state ${what} (${shape})`);
      // It leads with the news the page opens on, which the Tile states: each figure, change and run in the first line is
      // in the Tile's words, or in the sentence its scale is described by.
      const lead = viewContext.split('\n').find((_, i, all) => all[i - 1]?.startsWith('Insights'))?.replace(/^- /, '') ?? '';
      const claims = lead.match(/[\d,]+\.\d{2}(?![\d%])|\d+(?:st|nd|rd|th) record in a row|(?:up|down) [\d.]+%/gi) ?? [];
      const opens = await page.eval<string>(`(() => { const t = deepQuery('[data-tile]', ${CONTENT}); return t ? [deepText(t), ...deepQueryAll('[role="img"]', t).map((i) => i.getAttribute('aria-label') ?? '')].join(' ') : ''; })()`);
      const unsaid = claims.filter((c) => !opens.toLowerCase().includes(c.toLowerCase()));
      if (!claims.length || unsaid.length) fail(`Home's view context leads its insights with "${lead}", and the Tile the page opens on does not state ${unsaid.join(', ') || 'any figure of it'}: "${opens.replace(/\s+/g, ' ')}"`);
      ok(`the model was given Home's view context: ${viewContext.length} characters, led by the news the page opens on, with ${lines.map(([what]) => what).join(', ')}`);

      // Handoff: on the console a card draws no Ask of its own. It leaves its question for the panel, which offers it as a
      // button; pressing that posts it as the person's, with the page's view context.
      const question = await page.eval<string>(`deepQuery('[data-protagonist="Revenue"] [data-ask]', ${CONTENT})?.getAttribute('data-ask') ?? ''`);
      if (!question) fail('Home\'s revenue leaves no question for the panel while the assistant is on');
      const ASK = `deepQueryAll('button', ${PANEL}).find((b) => deepText(b).trim() === ${JSON.stringify(question)})`;
      await until(`the panel to offer "${question}"`, () => page.eval<boolean>(`!!${ASK}`), Boolean);
      const beforeAsk = (await recorded()).length;
      await press(ASK);
      await until('the asked question in the thread', () => page.eval<string[]>(`deepQueryAll('[data-role="user"]', ${PANEL}).map((m) => m.textContent)`), (ms) => ms.some((m) => m.includes(question)));
      const asked = await until('the request carrying the question', async () => (await recorded()).slice(beforeAsk), (rs) => rs.some((r) => JSON.stringify(r.messages?.at(-1)).includes(question.slice(0, 40))));
      const askedSystem = String(asked.find((r) => JSON.stringify(r.messages?.at(-1)).includes(question.slice(0, 40)))?.messages?.find((m) => m.role === 'system')?.content ?? '');
      if (!askedSystem.includes('<view-context>')) fail('the question of Home\'s revenue, asked from the panel, reached the model without the view context');
      ok(`the panel offered the question of Home's revenue, "${question}"; pressed, it was posted, and the model received it with Home's view context`);

      // A view tool: another period, read without navigating. The fake model quotes the first insight of the result it
      // received, so the answer is recognised by that result's address and by being a line of the context it carried.
      const ADDRESS = '/?period=90d';
      await ask('Open the home for the last 90 days');
      const viewReply = await until('the view tool\'s reply', said, (t) => t.startsWith(`From ${ADDRESS}: `));
      const results = (await recorded()).flatMap((r) => r.messages ?? []).filter((m) => m.role === 'tool').map((m) => {
        try { return JSON.parse(textOf(m.content)) as { address?: string; context?: unknown }; } catch { return null; }
      });
      const result = results.findLast((o) => o?.address === ADDRESS);
      if (typeof result?.context !== 'string') fail(`no result of view_home for ${ADDRESS} reached the model`);
      const quoted = viewReply.slice(`From ${ADDRESS}: `.length);
      if (!(result!.context as string).split('\n').includes(`- ${quoted}`)) fail(`the answer about ${ADDRESS} is not a line of the context view_home returned: "${quoted}"`);
      ok(`view_home read the last 90 days without leaving the page, and the answer quotes a line of its context: "${viewReply.slice(0, 120)}"`);
    } else na('Home\'s view context, the question of its revenue and view_home', 'the sample Home is not in this product');

    // A reply is rendered as markdown, never as the model's own markup: the list, the bold and the table are
    // ELEMENTS, and the characters that made them are gone from the panel's text.
    await ask('Show me a markdown summary');
    const md = await until('the markdown reply', () => page.eval<{ list: number; bold: number; table: number; text: string }>(
      `(() => { const b = deepQueryAll('[data-assistant-text]', ${PANEL}).at(-1);
                return b ? { list: deepQueryAll('li', b).length, bold: deepQueryAll('strong', b).length,
                             table: deepQueryAll('table', b).length, text: b.textContent } : { list: 0, bold: 0, table: 0, text: '' }; })()`),
      (v) => v.table > 0);
    if (!md.list || !md.bold) fail(`the markdown reply rendered ${md.list} list items and ${md.bold} bold runs`);
    if (md.text.includes('**') || md.text.includes('|---') || md.text.includes('| ---')) fail(`the markdown reply still shows its markup: "${md.text}"`);
    ok(`the reply is rendered markdown: ${md.list} list items, ${md.bold} bold runs and a table, with no markup characters left`);

    if (SAMPLE.members) {
      // The collections: ask, approve, dismiss, and a change made on the page.
      await page.open(`${base}/members`, { width: 1440 });
      await page.eval(`window.__walk = true`);
      await openPanel();

      // The table is newest-joined first at 20 a page, so the long-tenured members are on page 2: show 50 to read them all.
      await press(`deepQueryAll('button', deepQuery('nav[aria-label="Pagination"]')).find((b) => deepText(b).includes('per page'))`);
      await press(`deepQueryAll('[role="menuitem"]').find((i) => deepText(i).includes('50 per page'))`);
      await until('every member to show', () => row('Alice Moreno'), Boolean);

      const beforeLookup = (await recorded()).length;
      await ask('Which Support viewers have been inactive for more than 60 days?');
      const listed = await until('the lookup\'s result', said, (t) => t.includes('Alice Moreno') && t.includes('Ravi Patel'));
      if ((await proposals()).length) fail(`the lookup raised a Proposal: ${JSON.stringify(await proposals())}`);
      if (/Amara|Noah|Grace/.test(listed)) fail(`the lookup listed more than two members: "${listed}"`);
      await lookedUp('/members', 'explore_members', beforeLookup, listed);
      ok(`explore_members, handed on /members, listed Alice Moreno and Ravi Patel with no Proposal ("${listed}")`);

      await ask('Suspend them');
      await until('a Proposal to change two members', proposals, (t) => t.some((l) => l?.startsWith('Proposal from Assistant: Change 2 members')));
      // A second tab holds Now open, as a teammate would: the Activity line must reach its Changes without a reload.
      const watcher = SAMPLE.now ? await browser() : null;
      await watcher?.open(`${base}/engineering`, { width: 1440 });
      await decide('Approve');
      const suspended = await until('both rows to read Suspended', async () => [await row('Alice Moreno'), await row('Ravi Patel')], (r) => r.every((t) => t?.includes('Suspended')));
      if (!(await page.eval<boolean>(`window.__walk === true`))) fail('the page reloaded instead of refreshing');
      ok(`the approved suspension shows Alice Moreno and Ravi Patel as Suspended without a reload (${suspended.length} rows)`);
      await until('the assistant to say Done.', said, (t) => t === 'Done.');
      if (watcher) {
        // Provenance: the approved change left an Activity line naming the agent and the person it acted for.
        const object = 'status to Suspended for Alice Moreno and Ravi Patel';
        const line = await until('the Activity line on Now\'s "Changes"', () => watcher.eval<string>(`deepQueryAll('li', ${card('Changes')}).map((l) => l.textContent).find((t) => t.includes(${JSON.stringify(object)})) ?? ''`), Boolean);
        watcher.close();
        if (!/^Assistant ?changed/.test(line.trim()) || !line.includes('for Maya Chen')) fail(`the Activity line on Now's "Changes" does not name the Assistant and the person it acted for: "${line}"`);
        ok(`Now's "Changes", open in a second tab, showed "${line.replace(/\s+/g, ' ').trim()}" without a reload`);
      } else na('the Activity line on Now\'s "Changes"', 'the sample Now is not in this product');

      await ask('Remove Alice Moreno');
      await until('a removal Proposal', proposals, (t) => t.some((l) => l?.startsWith('Proposal from Assistant: Remove')));
      await decide('Dismiss');
      await until('the assistant to say Nothing changed.', said, (t) => t === 'Nothing changed.');
      const kept = await row('Alice Moreno');
      if (!kept) fail('the dismissed removal took Alice Moreno out of the table');
      ok('the dismissed removal left Alice Moreno in the table');

      // Which member, read from the first page rather than written here: the roster is ordered by last active, so a
      // name in this line moves to page 2 the moment the sample's activity changes, and the row menu is then simply
      // absent (found by a full run: "Actions for Amara Okafor" is on the second page).
      const who = await until('a first-page row that offers its menu', () => page.eval<string | null>(`(() => {
        for (const tr of deepQueryAll('tbody tr')) {
          if (!/Active/.test(deepText(tr))) continue;
          const b = deepQueryAll('button[aria-label^="Actions for "]', tr)[0];
          if (b && !b.disabled) return (b.getAttribute('aria-label') || '').slice('Actions for '.length);
        }
        return null;
      })()`), (v) => v !== null);
      await press(`deepQueryAll('button[aria-label="Actions for ' + ${JSON.stringify(who)} + '"]')[0]`);
      await until('the row menu', () => page.eval<boolean>(`!!deepQuery('[role="menu"]')`), Boolean);
      await press(`deepQueryAll('[role="menuitem"]').find((i) => deepText(i).trim() === 'Suspend')`);
      await until(`${who} to read Suspended`, () => row(who as string), (t) => !!t?.includes('Suspended'));
      const beforeFound = (await recorded()).length;
      await ask('Who is suspended?');
      const found = await until(`the answer to name ${who}`, said, (t) => t.includes(who as string));
      await lookedUp('/members', 'explore_members', beforeFound, found);
      ok(`a member suspended from the row menu is found by the assistant's next lookup through explore_members ("${found}")`);

      // The page context: the title and path, and the page's text, capped.
      const onMembers = (await recorded()).filter((r) => JSON.stringify(r.messages?.[0]).includes('Page: Members (/members)')).at(-1);
      const system = String(onMembers?.messages?.find((m) => m.role === 'system')?.content ?? '');
      if (!system) fail('no request to the model carried "Page: Members (/members)"');
      const text = /<page-text>\n([\s\S]*?)\n<\/page-text>/.exec(system)?.[1] ?? '';
      if (!text.includes('Alice Moreno')) fail('the page text the model was given does not contain "Alice Moreno"');
      if (text.length > 24_000) fail(`the page text the model was given is ${text.length} characters, over 24,000`);
      ok(`the last request from /members carried "Page: Members (/members)" and ${text.length} characters of page text with "Alice Moreno"`);
    } else na('the collection walk-through on /members', 'the sample Members page is not in this product');

    // Navigation: the rail keeps the panel open with the thread, each message labelled with the page it was asked on.
    const from = await here();
    const fromTitle = SAMPLE.members ? 'Members' : from === landing ? landingTitle : 'Home';
    let to: string | undefined;
    for (const r of rail) if (!to && r !== from && !r.startsWith('/system') && (await page.eval<boolean>(`!!${linkTo(r)}`))) to = r;
    if (to) {
      await follow(to);
      if (!(await panelOpen())) fail(`following the rail to ${to} closed the panel`);
      const labels = () => page.eval<string[]>(`deepQueryAll('span', ${PANEL}).map((s) => s.textContent.trim()).filter((t) => t.startsWith('On '))`);
      const tagged = await labels();
      if (!tagged.includes(`On ${fromTitle}`)) fail(`${to} shows the labels ${JSON.stringify(tagged)}, none "On ${fromTitle}"`);
      if (!(await page.eval<boolean>(`${PANEL}.textContent.includes('Show me a markdown summary')`))) fail(`${to} lost the earlier messages`);
      ok(`following the rail to ${to} kept the panel open with the earlier messages and their "On ${fromTitle}" labels (${tagged.length} labels)`);
    } else na('the thread across navigation', 'the rail has one route');

    if (SAMPLE.members && SAMPLE.keys) {
      // Reload: a removal that waited is Expired with the reload reason and cannot be approved. The members' writes are
      // handed on /members alone, so the removal is asked there.
      await page.open(`${base}/members`, { width: 1440 });
      if (!(await panelOpen())) await openPanel();
      await ask('Remove Ravi Patel');
      await until('a waiting removal', cards, (c) => c.length > 0 && c.at(-1)!.buttons.some((b) => b.startsWith('Approve')));
      await sleep(500);
      await page.open(`${base}/keys`, { width: 1440 });
      await openPanel();
      const afterReload = await until('the stored thread', cards, (c) => c.length > 0);
      const reloaded = afterReload.at(-1)!;
      if (!reloaded.text.includes('Expired') || !reloaded.text.includes('The page was reloaded before anyone approved it.')) fail(`after a reload the waiting card reads "${reloaded.text}"`);
      if (afterReload.some((c) => c.buttons.some((b) => b.startsWith('Approve')))) fail('after a reload a card still offers Approve');
      ok('after a reload the thread is back and the waiting removal reads Expired with the reload reason and no Approve');

      // Moved on: a new message closes whatever still waits. On /keys the change asked for is one /keys makes, revoking a
      // key, by the id its prepared query drills; the key is one the page offers this person to revoke.
      const before = afterReload.length;
      const key = (await until('a key the page offers to revoke', () => page.eval<string>(`deepQuery('button[aria-label^="Revoke "]', ${CONTENT})?.getAttribute('aria-label') ?? ''`), Boolean)).slice('Revoke '.length);
      const beforeKeys = (await recorded()).length;
      await ask('Which keys are there?');
      const keys = await until('the keys\' lookup', said, (t) => t.includes(key));
      await lookedUp('/keys', 'explore_keys', beforeKeys, keys);
      await ask(`Revoke ${key}`);
      await until('a new waiting revocation', cards, (c) => c.length === before + 1 && c.at(-1)!.buttons.some((b) => b.startsWith('Approve')));
      await ask('What is this page?');
      await until('the reply', said, (t) => t === 'This is the API keys page.');
      const closed = (await cards()).at(-1)!;
      if (!closed.text.includes('Expired') || !closed.text.includes('You moved on before approving it.') || closed.buttons.length) fail(`after moving on the waiting card reads "${closed.text}" with buttons ${JSON.stringify(closed.buttons)}`);
      ok(`asking something else closes the waiting revocation of ${key}, found through explore_keys on /keys, as Expired with the moved-on reason`);
    } else na('a waiting Proposal expiring on reload and on moving on', 'the sample Members and API keys pages are not both in this product');

    // Clear: the panel and the stored thread are both emptied.
    await press(`deepQuery('button[aria-label="Clear conversation"]', ${PANEL})`);
    await until('the panel to empty', () => page.eval<number>(`deepQueryAll('[data-role]', ${PANEL}).length`), (n) => n === 0);
    await until('the stored thread to go', stored, (v) => v === null);
    ok(`Clear conversation empties the panel and removes ${LOCAL} from local storage`);

    /**
     * A page's prepared query: ask the page's first question on it, and read from the fake model's record which tools
     * each request handed and what `explore_<view>` returned. The answer is the fake model quoting the result's first
     * group line, so the step holds that the reply carries that line's figure, whatever the sample's figures are.
     * Returns the answer's lines for the step's own line.
     */
    const explore = async (route: string, view: string, question: string) => {
      const name = `explore_${view}`;
      await page.open(`${base}${route}`, { width: 1440 });
      if (!(await panelOpen())) await openPanel();
      const before = (await recorded()).length;
      const earlier = await said();
      await ask(question);
      const reply = await until(`the reply on ${route}`, said, (t) => t !== '' && t !== earlier);
      const requests = (await recorded()).slice(before);
      if (!requests.length) fail(`asking "${question}" on ${route} reached no model`);
      for (const r of requests) {
        const prepared = (r.tools ?? []).map((t) => t.function?.name ?? '').filter((n) => n.startsWith('explore_'));
        if (!prepared.includes(name)) fail(`a request from ${route} was not handed ${name} (it handed ${prepared.join(', ') || 'no prepared query'}); the reply read "${reply}"`);
        if (prepared.length > 1) fail(`a request from ${route} was handed another page's prepared query beside ${name}: ${prepared.filter((n) => n !== name).join(', ')}`);
      }
      const messages = requests.at(-1)!.messages ?? [];
      const calls = new Set(messages.flatMap((m) => m.tool_calls ?? []).filter((c) => c.function.name === name).map((c) => c.id));
      const returned = messages.findLast((m) => m.role === 'tool' && calls.has(m.tool_call_id ?? ''));
      if (!returned) fail(`no result of ${name} reached the model from ${route}; the reply read "${reply}"`);
      let result: { address?: unknown; answer?: unknown } | null = null;
      try { result = JSON.parse(textOf(returned!.content)); } catch { /* an error the tool returned is plain text */ }
      if (typeof result?.answer !== 'string') fail(`${name} returned no answer on ${route}: "${textOf(returned!.content).slice(0, 200)}"`);
      const lines = (result!.answer as string).split('\n');
      const groups = lines.filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
      const figure = /: (-?[\d,]+(?:\.\d+)?)/.exec(groups[0] ?? '')?.[1];
      if (!figure) fail(`${name}'s answer on ${route} has no group line with a figure: "${(result!.answer as string).slice(0, 200)}"`);
      // The figure as a whole number, so 8 is not found inside 18 or 2,800.
      const quotes = new RegExp(`(^|[^\\d.,])${figure!.replace(/[.]/g, '\\.')}(?![\\d]|[.,]\\d)`).test(reply);
      if (!quotes) fail(`the reply on ${route} does not carry ${figure}, the figure of ${name}'s first group line "${groups[0]}": "${reply}"`);
      return { name, address: String(result!.address), head: lines[0].replace(/\.$/, ''), groups, figure: figure!, reply };
    };

    if (EXPLORE.usage) {
      // Usage's first question (W10): the hours at 22:00, a weekday at a time, which is how one Sunday hour is found.
      const a = await explore('/usage', 'usage', 'How many requests came at 22:00 UTC on each weekday?');
      if (a.groups.length < 2) fail(`${a.name}'s answer on /usage has ${a.groups.length} group line(s), not a weekday against the next`);
      ok(`${a.name} was handed on /usage and no other page's; it answered at ${a.address} "${a.groups[0]}" against "${a.groups[1]}" (${a.head}), and the reply quotes ${a.figure}`);
    } else na('explore_usage on /usage', 'the sample Usage page or its prepared query, src/logic/usage-explore.ts, is not in this product');

    if (EXPLORE.tests) {
      // Tests' first question (W11): the runs of the last seven complete days, by how they ended.
      const a = await explore('/tests', 'tests', 'How many runs passed in the last seven days?');
      const passed = a.groups.find((g) => g.startsWith('passed: '));
      if (!passed) fail(`${a.name}'s answer on /tests has no group of passed runs: ${JSON.stringify(a.groups)}`);
      ok(`${a.name} was handed on /tests and no other page's; it answered at ${a.address} "${passed}" (${a.head}), and the reply quotes ${a.figure}`);
    } else na('explore_tests on /tests', 'the sample Tests page or its prepared query, src/logic/tests-explore.ts, is not in this product');

    if (SAMPLE.settings) {
      // The switch: off hides the launcher and the panel and keeps the thread; on brings both back.
      await ask('What is this page?');
      await until('the reply', said, (t) => ABOUT_PAGE.test(t));
      await until('the thread to be stored', stored, (v) => !!v?.includes('What is this page?'));
      await reach('/settings');
      const SWITCH = `deepQueryAll('label').find((x) => deepText(x).includes('Show the assistant'))?.control`;
      const absent = () => page.eval<boolean>(`!${LAUNCHERS}.length && !${PANEL}`);
      await press(SWITCH);
      await until('the launcher and panel to go from /settings', absent, Boolean);
      const elsewhere = SAMPLE.members ? '/members' : rail.find((r) => r !== '/settings' && r !== '/' && !r.startsWith('/system')) ?? landing;
      await page.open(`${base}${elsewhere}`, { width: 1440 });
      if (!(await absent())) fail(`${elsewhere} still shows the assistant with the switch off`);
      if (!(await stored())?.includes('What is this page?')) fail('switching the assistant off removed the stored thread');
      // Switched off, the pages work as they would without any agent: no Ask anywhere, and the person's findings still there.
      if (SAMPLE.home) {
        await page.open(`${base}/`, { width: 1440 });
        await until(`the facts of "${YEAR}" on Home with the assistant switched off`, yearFacts, (n) => n > 0);
        if (await page.eval<boolean>(`!!deepQuery('button[aria-label^="Ask: "], [data-ask]')`)) fail('Home still offers its cards\' questions with the assistant switched off');
        if (!(await absent())) fail('/ still shows the assistant with the switch off');
      }
      await page.open(`${base}/settings`, { width: 1440 });
      if (!(await absent())) fail('/settings still shows the assistant with the switch off');
      await press(SWITCH);
      await until('the launcher to return', () => page.eval<boolean>(`!!${LAUNCHER}`), Boolean);
      await openPanel();
      await until('the thread to return', () => page.eval<boolean>(`${PANEL}.textContent.includes('What is this page?')`), Boolean);
      ok(`Show the assistant off hides the launcher on /settings and ${elsewhere}${SAMPLE.home ? ` and / and every Ask, keeps Home's "${YEAR}"` : ''} and the thread; on brings the launcher and the thread back`);
    } else {
      na('the Settings switch', 'the sample Settings page, which holds "Show the assistant", is not in this product');
    }

    // Layout: a column beside the page at 1440px, over it at 390px; Escape closes it.
    if (!(await panelOpen())) await openPanel();
    const geometry = () => page.eval<{ position: string; main: number; panel: number; width: number; role: string }>(`(() => { const a = ${PANEL}; return { position: getComputedStyle(a).position, main: Math.round(document.querySelector('main').getBoundingClientRect().right), panel: Math.round(a.getBoundingClientRect().left), width: document.documentElement.clientWidth, role: a.getAttribute('role') ?? 'none' }; })()`);
    const wide = await geometry();
    if (wide.position === 'fixed' || Math.abs(wide.main - wide.panel) > 1) fail(`at 1440px the panel is ${wide.position} with the page ending at ${wide.main}px and the panel starting at ${wide.panel}px`);
    if (wide.role !== 'none') fail(`at 1440px the panel is role ${wide.role}; a column beside the page must not be a dialog, which would shut the page out`);
    await page.open(`${base}${landing}`, { width: 390 });
    await openPanel();
    const narrow = await geometry();
    if (narrow.position !== 'fixed' || narrow.main !== narrow.width || narrow.panel >= narrow.main) fail(`at 390px the panel is ${narrow.position}, the page ends at ${narrow.main}px and the panel starts at ${narrow.panel}px`);
    // Over the page it has to behave like a dialog, not like a column drawn on top: modal, and Tab cannot leave it into
    // the dimmed page behind. The column at 1440px must not be a dialog, or the page beside it would be shut out.
    const sheet = await page.eval<{ role: string; modal: string | null }>(`(() => { const a = ${PANEL}; const last = deepQueryAll('button, textarea, a[href]', a).filter((el) => !el.disabled).at(-1); last?.focus(); return { role: a.getAttribute('role') ?? 'none', modal: a.getAttribute('aria-modal') }; })()`);
    if (sheet.role !== 'dialog' || sheet.modal !== 'true') fail(`at 390px the panel is role ${sheet.role} with aria-modal ${sheet.modal}; a sheet over the page must be a modal dialog`);
    for (const type of ['keyDown', 'keyUp'] as const) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    if (!(await page.eval<boolean>(`${PANEL}.contains(document.activeElement)`))) fail('at 390px Tab left the open sheet for the page behind it');
    await page.eval(`${MESSAGE}.focus()`);
    for (const type of ['keyDown', 'keyUp'] as const) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until('Escape to close the panel', panelOpen, (v) => !v);
    ok(`at 1440px the panel is a column (page ends at ${wide.main}px, panel starts at ${wide.panel}px); at 390px it is fixed over the page; Escape closes it`);

    // A provider that refuses the key: plain words and Retry, and nothing of the key. Responses are kept as the browser got them.
    await page.open(`${base}${landing}`, { width: 1440 });
    await page.eval(`(() => { window.__api = []; const f = window.fetch; window.fetch = async (...a) => { const r = await f(...a); if (String(a[0]).includes('/api/assistant')) r.clone().text().then((t) => window.__api.push(t)); return r; }; })()`);
    await openPanel();
    await ask('Please fail now');
    const panelText = () => page.eval<string>(`${PANEL}.textContent`);
    await until('the failure to show', panelText, (t) => t.includes('The assistant is not set up correctly'));
    if (!(await page.eval<boolean>(`deepQueryAll('button', ${PANEL}).some((b) => deepText(b).trim() === 'Retry')`))) fail('the failure offers no Retry');
    if ((await panelText()).includes(key!)) fail('the panel shows the key');
    ok('a refused key shows "The assistant is not set up correctly" with Retry');
    const seen = await page.eval<string[]>(`window.__api`);

    // The key never reaches the browser: console pages, their RSC payloads, their scripts and the route's answers.
    const bodies: [string, string][] = seen.map((t, i) => [`the panel's /api/assistant response ${i + 1}`, t]);
    const post = async (said: string) => {
      const res = await fetch(`${base}/api/assistant`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: said }] }], page: { path: '/', title: 'Home', text: '' } }) });
      return await res.text();
    };
    bodies.push(['POST /api/assistant (an answer)', await post('Hello')], ['POST /api/assistant (a refused key)', await post('Please fail')]);
    const scripts = new Set<string>();
    let pages = 0;
    for (const route of discover()) {
      const html = await (await fetch(`${base}${route}`)).text();
      const rsc = await (await fetch(`${base}${route}`, { headers: { RSC: '1' } })).text();
      pages += 1;
      bodies.push([`${route} (HTML)`, html], [`${route} (RSC)`, rsc]);
      for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s)]+?\.js/g)) scripts.add(m[0]);
    }
    for (const src of scripts) bodies.push([src, await (await fetch(`${base}${src}`)).text()]);
    if (!bodies.some(([, t]) => t.includes('not set up correctly'))) fail('no /api/assistant response carried the failure sentence, so the key check proved nothing');
    const leaked = bodies.filter(([, t]) => t.includes(key!)).map(([what]) => what);
    if (leaked.length) fail(`the key appears in: ${leaked.join(', ')}`);
    ok(`the key is in none of ${pages} pages, ${pages} RSC payloads, ${scripts.size} scripts or ${seen.length + 2} /api/assistant responses`);
  }
} catch (e) {
  console.log(`FAIL assistant ${expect}: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  page.close();
  if (skipped.length) console.log(`judged nothing: ${skipped.map((s) => `assistant: ${s}`).join(', ')}`);
}
