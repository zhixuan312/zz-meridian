/**
 * The script that reads a page, run by Chrome in a world of its own: it shares the page's elements and none of its
 * scripts, so a page cannot answer for it. It is browser source in a string (no types, `String.raw`), it takes no word of
 * the page into an expression, and it returns facts only; what each box is for is decided in `roles.ts`, in Node.
 */
export type Rgba = [number, number, number, number];
export type RawBox = {
  /** Its number, in the order the page paints, and that of the nearest recorded box around it (-1 for none). */
  i: number; p: number;
  /** x, y, width and height on the page, and the part of it that is not cut off. */
  r: [number, number, number, number]; v: [number, number, number, number];
  tag: string; role: string; type: string;
  fill: Rgba | null; stops: Rgba[]; picture: 'image' | 'video' | 'svg' | null;
  line: { c: Rgba; w: number; sides: number } | null;
  corner: number; shadow: string | null; inset: number;
  /** The control it belongs to (its own number when it is one), the landmark, whether it is the current place. */
  ctl: number; nav: number; place: boolean; head: boolean; row: boolean; fixed: boolean; aside: boolean; pseudo: boolean; logo: boolean;
  words: { n: number; c: Rgba; r: [number, number, number, number]; face: number; under: boolean } | null;
};
export type RawFace = { stack: string[]; weight: number; /** A weight set past the declared one, straight on the variable font; 0 for none. */ axis: number; size: number; track: number; caps: boolean; lineHeight: number };
export type RawPage = {
  width: number; height: number; full: number; canvas: Rgba; boxes: number; faces: RawFace[];
  declared: { name: string; colour?: Rgba; px?: number; family?: string }[];
  links: string[]; frames: number; closed: number;
  /** The largest frame of another place, which cannot be read from here. */
  framed: { url: string; area: number } | null; cut: boolean;
};

export const WALK = String.raw`(() => {
  const LIMIT = 6000, DEEP = 5000;
  const store = { boxes: [], kept: new Map(), faceNodes: [] };
  const paint = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  const seen = new Map();
  // Any colour CSS can write, as Chrome paints it.
  const rgba = (css) => {
    let v = seen.get(css);
    if (v) return v;
    paint.clearRect(0, 0, 1, 1); paint.fillStyle = '#000'; paint.fillStyle = css; paint.fillRect(0, 0, 1, 1);
    const d = paint.getImageData(0, 0, 1, 1).data; v = [d[0], d[1], d[2], Math.round(d[3] / 2.55) / 100];
    seen.set(css, v); return v;
  };
  const COLOUR = /(?:rgba?|hsla?|oklch|oklab|lab|lch|color|hwb)\([^()]*\)|#[0-9a-f]{3,8}\b/gi;
  const cut = (a, b) => { const x = Math.max(a[0], b[0]), y = Math.max(a[1], b[1]); return [x, y, Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - x), Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - y)]; };
  const px = (s) => parseFloat(s) || 0;
  const round = (r) => r.map((n) => Math.round(n * 10) / 10);
  const CONTROL = 'button,summary,select,textarea,input,a[href],[role=button],[role=tab],[role=textbox],[role=combobox],[role=searchbox],[role=menuitem]';
  const LAND = 'header,nav,aside,[role=navigation],[role=banner],[class*=sidebar i],[class*=side-nav i],[class*=navbar i]';
  const ASIDE = /cookie|consent|gdpr|onetrust|truste|usercentrics|intercom|drift-|zendesk|zopim|crisp|livechat|chat-?(?:bot|widget|bubble|launcher)|hubspot-messages|feedback-|launcher/i;

  function read() {
    const W = innerWidth, full = Math.max(document.documentElement.scrollHeight, innerHeight), H = Math.min(full, DEEP);
    const out = { width: W, height: H, full, canvas: [255, 255, 255, 1], faces: [], declared: [], links: [], frames: 0, framed: null, closed: 0, cut: false };
    const faceIndex = new Map(); const boxes = []; store.boxes = boxes; store.kept = new Map(); store.faceNodes = [];
    const sheet = [0, 0, W, H], docs = [document];

    function face(s, el) {
      const key = [s.fontFamily, s.fontWeight, s.fontSize, s.letterSpacing, s.fontVariationSettings, s.fontStretch, s.fontStyle, s.textTransform].join('|');
      let n = faceIndex.get(key);
      if (n === undefined && out.faces.length < 400) {
        n = out.faces.length; faceIndex.set(key, n); store.faceNodes.push(el);
        const size = px(s.fontSize);
        out.faces.push({ stack: s.fontFamily.split(',').slice(0, 8).map((f) => f.trim().replace(/^["']|["']$/g, '').slice(0, 80)), weight: Number(s.fontWeight) || 400, axis: px((/"wght" ([\d.]+)/.exec(s.fontVariationSettings) || [])[1]), size, track: size ? Math.round(px(s.letterSpacing) / size * 1000) / 1000 : 0, caps: s.textTransform === 'uppercase', lineHeight: px(s.lineHeight) });
      }
      return n === undefined ? -1 : n;
    }
    function stopsOf(image) { return /gradient\(/.test(image) ? (image.match(COLOUR) || []).slice(0, 12).map(rgba) : []; }
    function paintOf(s, alpha) {
      const image = s.backgroundImage, clipped = (s.webkitBackgroundClip || s.backgroundClip || '').includes('text');
      const f = rgba(s.backgroundColor), fill = !clipped && f[3] * alpha > 0.02 ? [f[0], f[1], f[2], f[3] * alpha] : null;
      const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((k) => px(s['border' + k + 'Width']) > 0 && !/none|hidden/.test(s['border' + k + 'Style']) && rgba(s['border' + k + 'Color'])[3] * alpha > 0.04);
      let line = null;
      if (sides.length) { const c = rgba(s['border' + sides[0] + 'Color']); line = { c: [c[0], c[1], c[2], c[3] * alpha], w: px(s['border' + sides[0] + 'Width']), sides: sides.length }; }
      const shadow = s.boxShadow === 'none' ? null : s.boxShadow.slice(0, 400);
      // A ring drawn as a shadow (0 0 0 1px) is a line to the eye.
      if (!line && shadow) { const m = /^(.*?\)|#\w+|\w+) 0px 0px 0px ([\d.]+)px/.exec(shadow); if (m && px(m[2]) <= 3 && rgba(m[1])[3] * alpha > 0.04) { const c = rgba(m[1]); line = { c: [c[0], c[1], c[2], c[3] * alpha], w: px(m[2]), sides: 4 }; } }
      return { fill, stops: clipped ? [] : stopsOf(image).filter((c) => c[3] * alpha > 0.05), picture: !clipped && /url\(/.test(image) ? 'image' : null, line, shadow };
    }
    function corner(s, r) { const v = s.borderTopLeftRadius, n = px(v); return v.includes('%') ? Math.min(r[2], r[3]) * n / 100 : n; }

    function record(el, s, r, v, ctx, extra) {
      if (boxes.length >= LIMIT) { out.cut = true; return -1; }
      const i = boxes.length;
      boxes.push({ i, p: ctx.p, r: round(r), v: round(v), tag: el.localName.slice(0, 40), role: (el.getAttribute('role') || '').slice(0, 20), type: el.localName === 'input' ? (el.type || '').slice(0, 20) : '', fill: null, stops: [], picture: null, line: null, corner: 0, shadow: null, inset: 0, ctl: ctx.ctl, nav: ctx.nav, place: ctx.place, head: ctx.head, row: false, fixed: ctx.fixed || ctx.above, aside: ctx.aside, pseudo: false, logo: false, words: null, ...extra });
      store.kept.set(i, el); return i;
    }
    function measured(s, r) { return { corner: Math.round(corner(s, r) * 10) / 10, inset: Math.min(px(s.paddingLeft), px(s.paddingTop) * 2) }; }

    function walk(el, ctx) {
      if (out.cut || !(el.nodeType === 1)) return;
      const name = el.localName;
      if (/^(script|style|template|noscript|head|meta|link|title)$/.test(name)) return;
      const win = el.ownerDocument.defaultView; if (!win) return;
      const s = win.getComputedStyle(el);
      if (s.display === 'none') return;
      const alpha = ctx.alpha * (s.opacity === '' ? 1 : Number(s.opacity));
      if (alpha < 0.05) return;
      const b = el.getBoundingClientRect(), r = [b.left + ctx.x, b.top + ctx.y, b.width, b.height];
      const held = s.position === 'fixed' || s.position === 'sticky';
      const clip = s.position === 'fixed' ? ctx.sheet : ctx.clip, v = cut(r, clip);
      const shown = s.visibility === 'visible' && v[2] >= 1 && v[3] >= 1, contents = s.display === 'contents';
      const next = { ...ctx, alpha, clip };
      if (s.position === 'fixed') next.fixed = true;
      if (!contents) {
        if (/hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY)) next.clip = v;
        if (s.clipPath !== 'none' && /inset\(50%|inset\(100%/.test(s.clipPath)) return;
        // A box that floats over the page and is neither its top edge nor its side is not part of the design: a cookie banner, a chat bubble.
        const label = held || s.position === 'absolute' || /dialog/.test(name + (el.getAttribute('role') || '')) ? el.id + ' ' + (el.getAttribute('class') || '') + ' ' + name + ' ' + (el.getAttribute('aria-label') || '') : '';
        if (label && ASIDE.test(label)) next.aside = true;
        else if (s.position === 'fixed' && shown && !ctx.fixed) {
          const top = r[1] < 160 && r[2] > W * 0.6 && r[3] < innerHeight * 0.4, side = r[3] > innerHeight * 0.6 && r[2] < W * 0.45, whole = r[2] > W * 0.95 && r[3] > innerHeight * 0.95;
          if (!top && !side && !whole) next.aside = true;
        }
        if (!next.aside && (held || name === 'dialog') && shown && r[3] < 700 && /cookies?\b/i.test((el.textContent || '').slice(0, 1500)) && (el.textContent || '').length < 1500 && el.querySelector('button,a')) next.aside = true;
      }
      const box = shown && !contents ? paintOf(s, alpha) : { fill: null, stops: [], picture: null, line: null, shadow: null };
      if (/^(img|picture|video|canvas|embed|object)$/.test(name)) box.picture = name === 'video' ? 'video' : 'image';
      if (name === 'svg') box.picture = 'svg';
      const control = !contents && el.matches(CONTROL) && !(name === 'a' && ctx.ctl >= 0);
      const land = !contents && el.matches(LAND);
      if (el.matches('[aria-current]:not([aria-current=false]),[aria-selected=true]')) next.place = true;
      if (name === 'th' || el.getAttribute('role') === 'columnheader' || name === 'thead') next.head = true;
      const row = name === 'tr' || el.getAttribute('role') === 'row';
      const painted = box.fill || box.stops.length || box.picture || box.line || box.shadow;
      if (shown && !contents && (painted || control || land || row)) {
        const i = record(el, s, r, v, next, { ...box, ...measured(s, r), row });
        if (i >= 0) {
          next.p = i;
          const own = boxes[i];
          if (control) { next.ctl = i; own.ctl = i; }
          if (land && r[2] >= 40 && r[3] >= 24) { next.nav = i; own.nav = i; }
          const mark = (el.id + ' ' + (el.getAttribute('class') || '') + ' ' + (el.getAttribute('alt') || '') + ' ' + (el.getAttribute('aria-label') || ''));
          own.logo = (/logo|brand|wordmark/i.test(mark) || (name === 'a' && /^(\/|\.\/|https?:\/\/[^/]+\/?)$/.test(el.getAttribute('href') || '') && el.href === location.origin + '/')) && r[1] < 220 && r[2] < 420 && r[3] < 140 && r[2] > 12;
        }
      }
      if (/^(svg|img|picture|video|canvas|embed|object)$/.test(name)) return;
      if (control || (land && !painted)) for (const which of ['::before', '::after']) {
        const q = win.getComputedStyle(el, which);
        if (q.content === 'none' || q.content === 'normal' || q.display === 'none' || Number(q.opacity) < 0.05) continue;
        const g = paintOf(q, alpha * Number(q.opacity || 1));
        const w = q.position === 'absolute' && q.top === '0px' && q.left === '0px' ? r[2] : px(q.width), h = q.position === 'absolute' && q.top === '0px' && q.left === '0px' ? r[3] : px(q.height);
        if ((g.fill || g.line || g.stops.length) && w >= r[2] * 0.7 && h >= r[3] * 0.7) record(el, q, r, v, next, { ...g, ...measured(q, r), pseudo: true });
      }
      if (name === 'iframe') {
        let inner = null; try { inner = el.contentDocument; } catch { inner = null; }
        if (inner && inner.documentElement && inner.body) {
          const x = r[0] + el.clientLeft, y = r[1] + el.clientTop, area = cut([x, y, el.clientWidth, el.clientHeight], next.clip);
          if (area[2] > 40 && area[3] > 40) { out.frames++; docs.push(inner); walk(inner.documentElement, { ...next, x, y, clip: area, sheet: area, nav: -1, fixed: false, above: next.fixed || ctx.above }); }
        } else if (shown) { record(el, s, r, v, next, { picture: 'image' }); if (/^https?:\/\//.test(el.src) && el.src.length < 1000 && (!out.framed || v[2] * v[3] > out.framed.area)) out.framed = { url: el.src, area: v[2] * v[3] }; }
        return;
      }
      if (shown && (name === 'input' || name === 'textarea' || name === 'select')) {
        const text = name === 'select' ? 'choice' : el.value || el.placeholder || '';
        if (text && !/checkbox|radio|range|color|hidden|file/.test(el.type || '')) {
          const c = rgba(el.value || name === 'select' ? s.color : win.getComputedStyle(el, '::placeholder').color);
          record(el, s, r, v, next, { words: { n: Math.min(60, text.replace(/\s/g, '').length), c, r: round(v), face: face(s, el), under: false } });
        }
        return;
      }
      const kids = el.shadowRoot ? el.shadowRoot.childNodes : name === 'slot' && el.assignedNodes().length ? el.assignedNodes() : el.childNodes;
      if (!el.shadowRoot && name.includes('-') && !el.childNodes.length && b.height > 20) out.closed++;
      let letters = 0, area = null;
      for (const k of kids) {
        if (k.nodeType === 3) {
          const t = k.data; if (!t.trim() || s.visibility !== 'visible') continue;
          const range = k.ownerDocument.createRange(); range.selectNodeContents(k);
          const q = range.getBoundingClientRect(), w = cut([q.left + ctx.x, q.top + ctx.y, q.width, q.height], next.clip);
          if (w[2] < 3 || w[3] < 3) continue;
          letters += t.replace(/\s/g, '').length;
          area = area ? [Math.min(area[0], w[0]), Math.min(area[1], w[1]), Math.max(area[0] + area[2], w[0] + w[2]) - Math.min(area[0], w[0]), Math.max(area[1] + area[3], w[1] + w[3]) - Math.min(area[1], w[1])] : w;
        }
      }
      if (letters && area) {
        const c = rgba(s.webkitTextFillColor || s.color);
        const i = record(el, s, r, v, next, { tag: name, words: { n: letters, c: [c[0], c[1], c[2], c[3] * alpha], r: round(area), face: face(s, el), under: /underline/.test(s.textDecorationLine) } });
        if (i < 0) return;
      }
      for (const k of kids) if (k.nodeType === 1) walk(k, next);
    }

    const root = document.documentElement;
    // The paper under everything: the browser's own when the page paints none.
    const tester = document.createElement('div'); tester.style.setProperty('background-color', 'Canvas', 'important'); tester.style.setProperty('color-scheme', getComputedStyle(root).colorScheme || 'normal', 'important');
    root.append(tester); out.canvas = rgba(getComputedStyle(tester).backgroundColor); tester.remove();
    // The root's own ground, or else the body's, is painted on the whole sheet.
    for (const el of [root, document.body]) { const c = el && rgba(getComputedStyle(el).backgroundColor); if (c && c[3] > 0) { out.canvas = [0, 1, 2].map((k) => Math.round(c[k] * c[3] + out.canvas[k] * (1 - c[3]))).concat(1); break; } }
    walk(root, { x: 0, y: 0, alpha: 1, clip: sheet, sheet, p: -1, ctl: -1, nav: -1, place: false, head: false, fixed: false, above: false, aside: false });

    // The names a page declares, and each frame of it, from the root and the body.
    const names = new Map();
    for (const el of docs.flatMap((d) => [d.documentElement, d.body])) { if (!el || !el.computedStyleMap) continue; let n = 0; for (const [k] of el.computedStyleMap()) { if (k.startsWith('--') && /^--[\w-]{1,80}$/.test(k) && n++ < 3000) names.set(k, el); } }
    for (const [k, el] of names) {
      const v = el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(k).trim();
      if (!v || v.length > 200) continue;
      if (/^(#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|oklab|lab|lch|color|hwb)\([^()]*\)|[a-z]{3,20})$/i.test(v) && CSS.supports('color', v) && !/^(inherit|initial|unset|revert|currentcolor|transparent)$/i.test(v)) out.declared.push({ name: k, colour: rgba(v) });
      else if (/^-?[\d.]+(px|rem|em)$/.test(v)) out.declared.push({ name: k, px: Math.round(px(v) * (v.endsWith('px') ? 1 : 16) * 100) / 100 });
      else if (/font|family|typeface/i.test(k) && /^[\p{L}\p{N}\s"',._-]+$/u.test(v) && /[a-z]/i.test(v)) out.declared.push({ name: k, family: v.split(',')[0].replace(/["']/g, '').trim() });
    }
    const links = new Set();
    for (const a of document.querySelectorAll('a[href]')) { if (links.size > 400) break; try { const u = new URL(a.href); if (u.origin === location.origin && u.pathname !== location.pathname) links.add(u.origin + u.pathname); } catch { /* not an address */ } }
    out.links = [...links].filter((l) => l.length < 200);
    out.boxes = boxes.length;
    return out;
  }
  const part = (from) => store.boxes.slice(from, from + 1500);
  // Lazy parts draw when they are scrolled to, and a page is read from its top.
  async function scroll(step) { const end = Math.min(document.documentElement.scrollHeight, DEEP); for (let y = 0; y < end; y += step) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); } scrollTo(0, 0); await new Promise((r) => setTimeout(r, 200)); return end; }

  // Rows of one sentence of ours, black on white, each in the face of a kept element or in a given one, above everything.
  let host = null;
  function sheetOf(rows, sample) {
    clear();
    const first = rows.map((r) => r.face === undefined ? null : store.faceNodes[r.face]).find((n) => n && n.isConnected);
    const doc = first ? first.ownerDocument : document, win = doc.defaultView;
    host = doc.createElement('div'); host.setAttribute('popover', 'manual');
    const set = (el, values) => { for (const [k, v] of Object.entries(values)) el.style.setProperty(k, v, 'important'); };
    set(host, { all: 'initial', position: 'fixed', inset: '0 auto auto 0', margin: '0', padding: '0', border: '0', background: '#fff', width: '1400px', height: '10px', 'max-width': 'none', 'max-height': 'none', overflow: 'visible', display: 'block', 'z-index': '2147483647', 'color-scheme': 'light', opacity: '1', visibility: 'visible' });
    const inside = host.attachShadow({ mode: 'open' });
    let y = 8; const out = [];
    for (const row of rows) {
      const el = doc.createElement('div'), node = row.face === undefined ? null : store.faceNodes[row.face];
      const size = Math.min(row.size, 84);
      if (node && node.ownerDocument !== doc) { out.push(null); continue; }
      set(el, { position: 'absolute', left: '12px', top: y + 'px', 'white-space': 'pre', color: '#000', 'letter-spacing': '0', 'line-height': '1.6', 'font-size': size + 'px' });
      if (node && node.ownerDocument === doc) { const s = win.getComputedStyle(node); for (const k of ['font-family', 'font-weight', 'font-style', 'font-stretch', 'font-variation-settings', 'font-optical-sizing', '-webkit-font-smoothing', 'text-rendering']) set(el, { [k]: s.getPropertyValue(k) }); }
      else if (row.family) set(el, { 'font-family': row.family, 'font-weight': String(row.weight), '-webkit-font-smoothing': row.smoothing || 'auto' });
      el.textContent = sample; inside.append(el);
      out.push({ el, y, h: Math.ceil(size * 1.6) }); y += Math.ceil(size * 1.6) + 8;
    }
    set(host, { height: y + 'px' });
    doc.documentElement.append(host); if (host.showPopover) host.showPopover();
    const frame = doc === document ? { left: 0, top: 0 } : win.frameElement.getBoundingClientRect();
    store.rows = out.map((o) => o && o.el);
    return doc.fonts.ready.then(() => new Promise((r) => setTimeout(r, 120))).then(() => ({ x: frame.left, y: frame.top, height: y, rows: out.map((o) => o && ({ y: o.y, h: o.h, w: o.el.getBoundingClientRect().width })) }));
  }
  function clear() { if (host) host.remove(); host = null; store.rows = []; }
  globalThis.__learn = {
    read, part, scroll, sheet: sheetOf, clear, row: (n) => store.rows[n], node: (i) => store.kept.get(i),
    stateOf: (i) => { const el = store.kept.get(i); if (!el) return null; const at = (e, which) => { const s = e.ownerDocument.defaultView.getComputedStyle(e, which); const o = px(s.outlineWidth); return { fill: rgba(s.backgroundColor), words: rgba(s.color), line: s.borderTopStyle === 'none' || !px(s.borderTopWidth) ? null : rgba(s.borderTopColor), ring: s.outlineStyle !== 'none' && o > 0 ? rgba(s.outlineColor) : null, shadow: s.boxShadow === 'none' ? null : rgba((s.boxShadow.match(COLOUR) || ['transparent'])[0]), opacity: Number(s.opacity) }; }; return { self: at(el), before: at(el, '::before'), after: at(el, '::after') }; },
  };
  return true;
})()`;
