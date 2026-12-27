/* eslint-disable @typescript-eslint/no-explicit-any -- Chrome's DevTools protocol has no types here; this file runs in Node, never in a page. */
/** A headless Chrome over the DevTools protocol, with no dependency: Node's own fetch and WebSocket. */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread } from 'node:worker_threads';

/** The Chrome every suite opens: `CHROME`, or the platform's usual install. */
export const CHROME = process.env.CHROME ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : process.platform === 'win32' ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : '/usr/bin/google-chrome');
// A Linux CI runner (Ubuntu 24.04's AppArmor) refuses Chrome's sandbox; there it only ever opens the app just built.
const SANDBOX = process.platform === 'linux' && process.env.CI === 'true' ? ['--no-sandbox'] : [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * `untrusted` is for a page that is not ours (scripts/learn): Chrome keeps its sandbox whatever the machine, takes no
 * download, loads no extension, answers no dialog, and does not start where the sandbox cannot be had. `proxy` sends
 * everything the browser asks for, this computer's own addresses included, through one address. `binary` names another Chrome.
 */
export type LaunchOptions = { untrusted?: boolean; proxy?: string; binary?: string };
const UNSAFE = /^--(?:no-sandbox|disable-setuid-sandbox|disable-namespace-sandbox|disable-seccomp-filter-sandbox|disable-web-security|single-process|no-zygote|load-extension)\b/;
/** The arguments Chrome is started with. */
export function chromeArgs(dir: string, { untrusted = false, proxy }: LaunchOptions = {}): string[] {
  return [
    ...(untrusted
      ? ['--enable-automation', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--block-new-web-contents', '--deny-permission-prompts', '--mute-audio', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp']
      : SANDBOX),
    ...(proxy ? [`--proxy-server=${proxy}`, '--proxy-bypass-list=<-loopback>'] : []),
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank',
  ];
}
/**
 * How long one DevTools command may stay unanswered: a transport guard, not a product bound. It only ends a connection
 * that has nothing else to end it, and the deep fixture that plants a hang blocks the page for 40 s so that this guard,
 * never a budget, ends it. A caller whose page deliberately waits longer than this inside one command says so and passes
 * its own bound (`scripts/live.ts` waits 30 s for a change to arrive, and asks for 35 s here).
 */
const COMMAND_TIMEOUT_MS = 30_000;
/**
 * The device pixel ratio a page is opened at: 1 unless `DPR` asks for another. A check measures geometry, and for as long
 * as this default was 2 while a test run set 1, one suite gave two answers for one page (a
 * table 368px wide in a 356px frame at 2x that fits at 1x). A picture for the eye asks for 2 itself (scripts/shot.ts).
 */
const dpr = () => Number(process.env.DPR ?? 1);

/**
 * What makes a page follow the theme a suite asks for. A product may start everyone in one theme (`theme` in
 * src/app.config.ts, which wearing a brand sets), and its pages then ignore the browser's preference: a picture asked for
 * in the dark came out light, and an audit of the dark theme read the light one twice. So the device starts as one whose
 * person chose to follow the system. A theme the suite itself chooses in the page is stored, and stays. Null for a
 * product that follows the system already.
 */
export function followTheme(product: { app?: { theme?: string }; slug?: string }): string | null {
  if (!product.app?.theme || !product.slug) return null;
  const key = JSON.stringify(`${product.slug}.preferences`);
  return `(() => { try { const p = JSON.parse(localStorage.getItem(${key}) ?? '{}'); if (!p.theme) localStorage.setItem(${key}, JSON.stringify({ ...p, theme: 'system' })); } catch {} })();`;
}
const CONFIG = path.resolve(import.meta.dirname, '../../src/app.config.ts');

/** One uncaught exception, as the DevTools protocol reports it: its text, the script's address, and its stack. */
export type ExceptionDetails = {
  text?: string;
  url?: string;
  stackTrace?: { callFrames?: { functionName?: string; url?: string }[] };
  exception?: { description?: string };
};

/**
 * Whether an uncaught exception is React's streamed-Suspense completion script racing its own placeholder, rather than
 * the page's code: `$RS` reads the `P:<id>` placeholder of a nested segment that React's deferred `$RV` flush has
 * already removed while the document is still parsing, under CPU load. Its frames are the inline script in the page's
 * own HTML, never an application chunk, and the throw leaves the content complete and the page interactive, so it is not
 * an error the product raised (issue #143; the behaviour is React Fizz's and is not yet reported upstream).
 *
 * Only the call the captures showed is tolerated: `$RS` (and React's unminified `completeSegment`). `$RC` and `$RX`
 * belong to other paths, and a `parentNode` throw there stays an error.
 */
export function isStreamedPlaceholderRace(details: ExceptionDetails): boolean {
  const description = details.exception?.description ?? details.text ?? '';
  if (!/^(?:Uncaught(?: \(in promise\))? )?TypeError: Cannot read propert(?:y|ies) of (?:null|undefined) \(reading 'parentNode'\)/.test(description)) return false;
  const frames = details.stackTrace?.callFrames ?? [];
  if (frames.length === 0 || !/^(?:\$RS|completeSegment)$/.test(frames[0]!.functionName ?? '')) return false;
  return frames.every((frame) => !/\.m?js(?:[?#]|$)/.test(frame.url ?? '') && !/\/_next\//.test(frame.url ?? ''));
}

export type Page = {
  /** Uncaught exceptions and console errors since the last open(). */
  errors: string[];
  /** Exceptions tolerated as React's streamed-placeholder race (issue #143): visible, never a page error, never a failure. Absent on a fake page. */
  tolerated?: string[];
  /** How many native file choosers the page has opened: intercepted, so none is shown, and counted, since opening one changes nothing in the DOM. */
  fileChoosers: () => number;
  /**
   * The HTTP status the last open()'s document answered with, after any redirect; 0 when none arrived. A not-found or an
   * error page is a page like any other to every measurement, so a suite that does not read this measures it as the route.
   */
  status: () => number;
  /** `timeoutMs` overrides the transport guard for one command whose page deliberately waits; it defaults to `COMMAND_TIMEOUT_MS`. */
  send: (method: string, params?: Record<string, unknown>, timeoutMs?: number, sessionId?: string) => Promise<any>;
  eval: <T = unknown>(expression: string, timeoutMs?: number) => Promise<T>;
  /**
   * Whether the browser still answers: a fresh tab, its own renderer, evaluated at `1 + 1` under a short guard. A suite
   * asks this when its pages stop answering, to tell a busy machine (the new tab answers, so the sweep goes on) from a
   * browser that has stopped (it does not, so the sweep ends as one `not run` line rather than every page after it).
   */
  responsive: () => Promise<boolean>;
  /**
   * How many animation frames a fresh tab drew in `ms`. A page whose own main thread is wedged still gets a drawing tab,
   * because that is another renderer; a browser whose compositing has stopped gets none, and every page in it stops
   * drawing at once. Measured by reading a counter, never by awaiting a frame: a frame that never comes would make the
   * probe time out, which is the very failure it exists to tell apart.
   */
  frames: (ms?: number) => Promise<number>;
  open: (url: string, opts: { width: number; height?: number; theme?: 'light' | 'dark'; reduced?: boolean; wait?: number; cookie?: { name: string; value: string } }) => Promise<void>;
  shot: (file: string, opts?: { full?: boolean; width?: number; height?: number }) => Promise<number>;
  close: () => void;
};

type Launched = { proc: ChildProcess; dir: string; guard?: ChildProcess };
/** Every Chrome this process launched and has not closed: each is killed, and its profile removed, whichever way the process ends. */
const launched = new Set<Launched>();
/** Profiles whose removal has started in the background and not finished: a process that exits first finishes them itself. */
const removing = new Set<string>();
function removeNow(dir: string) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
  } catch {
    /* a profile left in the temp folder is cheaper than a run that failed tidying up after itself */
  }
}
function removeDetached(dir: string) {
  // A test runner's worker thread is ended with `worker.terminate()` instead of letting the process exit: its exit
  // handlers never run and a pending fs.rm is cut short with the thread. A shell in its own session outlives the
  // worker and removes the profile whichever way the thread ends.
  const script = 'i=0; while [ -e "$1" ] && [ "$i" -lt 100 ]; do rm -rf "$1" 2>/dev/null; i=$((i+1)); sleep 0.05; done';
  const p = spawn('/bin/sh', ['-c', script, 'sh', dir], { stdio: 'ignore', detached: true });
  p.unref();
}
/**
 * Kill a browser and remove its profile. The removal is never the caller's work: a suite closes its browser inside a hook
 * and a hook has a ten-second ceiling, while a profile that has loaded many pages runs to tens of megabytes — removing one
 * that way timed a hook out on a runner (`Hook timed out in 10000ms`, tests/deep-dom.test.ts's afterAll), and before that
 * it threw `ENOTEMPTY: directory not empty` when Chrome was still writing into the directory. So it starts at once, in the
 * background; at exit, where nothing is timed, it is one last synchronous attempt — for a browser nobody closed, and for
 * every removal still under way, since a check ends `page.close(); process.exit()` and a removal the exit cut short left
 * the whole profile behind on every run.
 */
function reap(c: Launched, sync = false) {
  launched.delete(c);
  c.guard?.kill('SIGKILL');
  c.proc.kill('SIGKILL');
  // A helper of Chrome's may outlive it for a while with this pipe in its hand, and an open pipe holds our process.
  c.proc.stderr?.destroy();
  if (sync) return removeNow(c.dir);
  if (!isMainThread && process.platform !== 'win32') return removeDetached(c.dir);
  removing.add(c.dir);
  fs.rm(c.dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 }, () => removing.delete(c.dir));
}
process.on('exit', () => {
  for (const c of [...launched]) reap(c, true);
  for (const dir of removing) removeNow(dir);
});
// A signal that ends the process by default runs no exit handler unless it is caught: a closed terminal (SIGHUP) and a
// quit (SIGQUIT) each left a whole browser running under launchd. The codes are the shell's: 128 plus the signal.
for (const [sig, code] of [['SIGHUP', 129], ['SIGINT', 130], ['SIGQUIT', 131], ['SIGTERM', 143]] as const) process.on(sig, () => process.exit(code));

/**
 * The one ending nothing in this process can answer is being killed outright (SIGKILL: a harness's timeout, `kill -9`),
 * so something outside it has to. A shell watches this process and, once it is gone, kills the browser and removes the
 * profile. It kills only a process whose command line still names this browser's own profile, so a pid the system has
 * handed to something else since is never touched. Not on Windows, which has no such shell; there the handlers above are
 * the whole of it.
 */
function guard(proc: ChildProcess, dir: string): ChildProcess | undefined {
  if (process.platform === 'win32' || !proc.pid) return undefined;
  const watch = 'while kill -0 "$1" 2>/dev/null; do sleep 1; done; case "$(ps -p "$2" -o command= 2>/dev/null)" in *"$3"*) kill -9 "$2" 2>/dev/null;; esac; rm -rf "$3"';
  const g = spawn('/bin/sh', ['-c', watch, 'sh', String(process.pid), String(proc.pid), dir], { stdio: 'ignore', detached: true });
  g.unref();
  return g;
}

export async function launch(options: LaunchOptions = {}): Promise<Page> {
  // Port 0 lets Chrome pick a free port and write it into its own profile, so this never attaches to another
  // session's browser that happens to hold a guessed port.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-chrome-'));
  const proc = spawn(options.binary ?? CHROME, chromeArgs(dir, options), { stdio: options.untrusted ? ['ignore', 'ignore', 'pipe'] : 'ignore' });
  // What Chrome says of its sandbox is the reason a person is given; nothing else it prints is kept.
  let said = '';
  proc.stderr?.on('data', (chunk: Buffer) => { said = (said + chunk.toString('latin1')).slice(-8000); });
  const handle: Launched = { proc, dir, guard: guard(proc, dir) };
  launched.add(handle);
  try {
    const page = await attach(proc, dir, handle, options.untrusted === true);
    if (options.untrusted) await assertSandboxed(page);
    return page;
  } catch (e) {
    reap(handle);
    if (options.untrusted && /sandbox/i.test(said)) throw new ChromeSandboxError();
    throw e;
  }
}

/** The arguments the running browser really has: a wrapper script or a managed policy can add one that `chromeArgs` did not. */
async function assertSandboxed(page: Page) {
  const line = (await page.send('Browser.getBrowserCommandLine', {}, 5000)).result.arguments as string[];
  if (line.some((arg) => UNSAFE.test(arg))) throw new ChromeSandboxError();
}

/**
 * The browser did not get as far as answering: it never opened a page, or a command during the handshake timed out. That
 * is not a verdict about the product — a machine carrying too much work makes it happen — so a suite reports it as a
 * check that could not run, with the reason, rather than as a page that failed or as a stack trace.
 */
export class ChromeStartError extends Error {}
/** Chrome cannot have its sandbox here, so a page that is not ours is not opened. */
export class ChromeSandboxError extends ChromeStartError {
  constructor() { super('Chrome cannot run with its sandbox on this computer, so a website is not opened. Run it as an ordinary user (not root, not a container that forbids user namespaces) with an unmodified Chrome.'); }
}

async function attach(proc: ChildProcess, dir: string, handle: Launched, untrusted: boolean): Promise<Page> {
  // A path that names no browser emits `error` on the child rather than exiting it, and an unhandled one ends the whole
  // run with a stack trace: it is the first kind of "did not start", so it is captured here and reported as one.
  let spawnError: ChromeStartError | undefined;
  proc.on('error', (e) => { spawnError = new ChromeStartError(`Chrome could not be started (${(e as Error).message})`); });
  let target: { webSocketDebuggerUrl: string } | undefined;
  // A cold Chrome on a busy machine or runner can take well over ten seconds to open its debugging port; wait up to 30 s,
  // and stop at once if it exited instead. The port can answer before the first page target exists, with an empty list,
  // so the wait lasts until a page is listed.
  const deadline = Date.now() + 30_000;
  while (!target && Date.now() < deadline && proc.exitCode === null && proc.signalCode === null) {
    if (spawnError) throw spawnError;
    try {
      const port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      const list: { type: string; webSocketDebuggerUrl: string }[] = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch { /* the port is not open yet */ }
    if (!target) await sleep(150);
  }
  if (spawnError) throw spawnError;
  if (!target) throw new ChromeStartError(proc.exitCode !== null || proc.signalCode !== null ? `Chrome exited before it started (${proc.exitCode ?? proc.signalCode})` : 'Chrome did not start a page within 30 s');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  // A socket that never opens or is refused says so, within the same 30 s, instead of leaving the caller waiting.
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new ChromeStartError('Chrome did not open its page connection within 30 s')), 30_000);
    ws.addEventListener('open', () => { clearTimeout(t); resolve(); });
    ws.addEventListener('error', () => { clearTimeout(t); reject(new ChromeStartError('Chrome refused the page connection')); });
  });
  let id = 0;
  const pending = new Map<number, (m: any) => void>();
  const errors: string[] = [];
  const tolerated: string[] = [];
  /** One line a process, so a run says the race happened without repeating it for every page. */
  let announcedRace = false;
  let choosers = 0;
  let status = 0;
  let top = '';
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(String(e.data));
    if (m.method === 'Page.fileChooserOpened') choosers++;
    if (m.method === 'Network.responseReceived' && m.params.type === 'Document' && m.params.frameId === top) status = m.params.response.status;
    // A page that holds unsaved changes asks the browser to warn before it unloads, and the warning waits for an answer: with
    // nobody to give one, the next open() timed out (30 s, measured on a form with a typed-in value). A check that opens
    // another address has chosen to leave, so it says so. Only this question is answered: an alert or a confirm the page
    // raises itself is the page's behaviour, and a check should meet it as it is.
    // A page that is not ours gets no answer but "no": its alert would otherwise hold the browser until the time is up.
    if (m.method === 'Page.javascriptDialogOpening' && (untrusted || m.params.type === 'beforeunload')) ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: m.params.type === 'beforeunload' } }));
    if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') {
      const details = m.params.exceptionDetails ?? {};
      const line = 'exception: ' + (details.exception?.description ?? details.text ?? '').split('\n')[0];
      if (isStreamedPlaceholderRace(details)) {
        tolerated.push(line);
        if (!announcedRace) {
          announcedRace = true;
          console.error('known issue: React streamed a $RS placeholder race; tolerated, not a page error (issue #143)');
        }
      } else errors.push(line);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map((a: any) => a.value ?? a.description ?? '').join(' ').slice(0, 200));
  });
  // A Chrome that crashed fails every command waiting on it, and every later one, at once and by name, not each after its own 30 s.
  const GONE = { error: { message: 'Chrome closed the connection' } };
  ws.addEventListener('close', () => { for (const answer of [...pending.values()]) answer(GONE); pending.clear(); });
  const send = (method: string, params: Record<string, unknown> = {}, timeoutMs = COMMAND_TIMEOUT_MS, sessionId?: string) =>
    new Promise<any>((r, reject) => {
      if (ws.readyState >= WebSocket.CLOSING) return reject(new Error(`${method}: ${GONE.error.message}`));
      const i = ++id;
      const t = setTimeout(() => { pending.delete(i); reject(new Error(`${method} timed out`)); }, timeoutMs);
      // A protocol error rejects: a silently refused command (a bad parameter) would leave the page in the wrong state.
      pending.set(i, (m) => { clearTimeout(t); if (m.error) reject(new Error(`${method}: ${m.error.message}`)); else r(m); });
      ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  // The handshake itself is startup, not a page: a browser that cannot answer `Runtime.enable` in 30 s is a browser that
  // did not start, and a suite reports that as a check that could not run rather than a stack trace of the run.
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    // Exports stay inside this browser's disposable profile, never the person's Downloads folder. The protocol policy
    // also enables downloads in headless-shell, where profile preferences alone did not save them.
    const downloadPath = path.join(dir, 'Downloads');
    if (!untrusted) fs.mkdirSync(downloadPath, { recursive: true });
    await send('Browser.setDownloadBehavior', untrusted ? { behavior: 'deny' } : { behavior: 'allow', downloadPath });
    top = (await send('Page.getFrameTree')).result.frameTree.frame.id;
    await send('Page.setInterceptFileChooserDialog', { enabled: true });
  } catch (e) {
    throw new ChromeStartError(`Chrome did not answer while it was starting (${(e as Error).message})`);
  }
  let follows = false;
  const page: Page = {
    errors,
    tolerated,
    fileChoosers: () => choosers,
    status: () => status,
    send,
    async eval(expression, timeoutMs) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'evaluation failed');
      return r.result?.result?.value;
    },
    async responsive() {
      // A new tab is a new renderer: on a busy machine it starts and answers while the measured page is slow, and on a
      // browser that has stopped it does not start at all. Every command carries the same short guard, so the question
      // costs at most a few seconds and never the transport's own wait.
      const health = 5000;
      let target: string | undefined;
      try {
        target = (await send('Target.createTarget', { url: 'about:blank' }, health)).result.targetId as string;
        const session = (await send('Target.attachToTarget', { targetId: target, flatten: true }, health)).result.sessionId as string;
        const answer = await send('Runtime.evaluate', { expression: '1 + 1', returnByValue: true }, health, session);
        return answer?.result?.result?.value === 2;
      } catch {
        return false;
      } finally {
        if (target) await send('Target.closeTarget', { targetId: target }, health).catch(() => {});
      }
    },
    async frames(ms = 800) {
      // Same short guard as `responsive`, and the same fresh tab: it is a renderer of its own, so one wedged page cannot
      // answer for the whole browser.
      const health = 5000;
      let target: string | undefined;
      try {
        target = (await send('Target.createTarget', { url: 'about:blank' }, health)).result.targetId as string;
        const session = (await send('Target.attachToTarget', { targetId: target, flatten: true }, health)).result.sessionId as string;
        await send('Runtime.evaluate', { expression: 'window.__f = 0; (function s(){ window.__f++; requestAnimationFrame(s); })()' }, health, session);
        await sleep(ms);
        const counted = await send('Runtime.evaluate', { expression: 'window.__f', returnByValue: true }, health, session);
        return Number(counted?.result?.result?.value ?? 0);
      } catch {
        // A tab that cannot even be opened or read drew nothing.
        return 0;
      } finally {
        if (target) await send('Target.closeTarget', { targetId: target }, health).catch(() => {});
      }
    },
    async open(url, { width, height = 900, theme, reduced = true, wait = 2600, cookie }) {
      const features = [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }];
      if (theme) features.push({ name: 'prefers-color-scheme', value: theme });
      errors.length = 0;
      if (theme && !follows) {
        follows = true;
        const source = fs.existsSync(CONFIG) ? followTheme(await import(pathToFileURL(CONFIG).href)) : null;
        if (source) await send('Page.addScriptToEvaluateOnNewDocument', { source });
      }
      await send('Emulation.setEmulatedMedia', { features });
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr(), mobile: width < 600 });
      // A phone is touch: pointer: coarse, so touch targets and tap behaviour are what a phone gets.
      await send('Emulation.setTouchEmulationEnabled', width < 600 ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
      // A cookie is set through the network domain, BEFORE the navigation, so the very first request already carries it
      // (a persona suite signed in this way sees that person's pages, never the signed-out or default one).
      if (cookie) await send('Network.setCookie', { name: cookie.name, value: cookie.value, url });
      status = 0;
      await send('Page.navigate', { url });
      await sleep(wait);
      // Then its load event: on a busy machine a page can still be loading after any fixed wait, and a suite reading it then
      // reads a page that is not all there. Bounded, so a page whose load never ends still opens.
      await page.eval('new Promise((r) => { if (document.readyState === "complete") return r(true); addEventListener("load", () => r(true), { once: true }); setTimeout(() => r(false), 25000); })');
      await page.eval('Promise.race([document.fonts.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 4000))])');
    },
    async shot(file, { full = false, width, height } = {}) {
      const m = await page.eval<{ w: number; h: number; sh: number }>(
        `(() => { const s = document.querySelector('[data-scroll-region]'); return { w: innerWidth, h: innerHeight, sh: s ? s.scrollHeight - s.clientHeight : Math.max(0, document.documentElement.scrollHeight - innerHeight) }; })()`,
      );
      let h = height ?? m.h;
      if (full && m.sh > 0) {
        // The document never scrolls: grow the viewport by the scroll region's overflow so the whole page shows.
        h = m.h + m.sh;
        await send('Emulation.setDeviceMetricsOverride', { width: width ?? m.w, height: h, deviceScaleFactor: dpr(), mobile: (width ?? m.w) < 600 });
        await sleep(1200);
        await page.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))");
      }
      const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full && m.sh > 0, clip: { x: 0, y: 0, width: width ?? m.w, height: h, scale: 1 } });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
      return h;
    },
    // Synchronous, like every other way out: a timer to remove the profile later never fired when the script exited
    // straight after close(), and each run left a 30 MB profile in the temp folder.
    close() { ws.close(); reap(handle); },
  };
  return page;
}
