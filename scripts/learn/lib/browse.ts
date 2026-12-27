/** One untrusted page in a sandboxed Chrome: opened, asked for a theme and a width, read by `walk.ts`, pictured. */
import fs from 'node:fs';
import path from 'node:path';
import { ChromeSandboxError, ChromeStartError, launch, type Page } from '../../lib/chrome.ts';
import { ReadStop, type Theme } from '../evidence.ts';
import { openProxy, type Proxy } from './address.ts';
import { WALK, type RawBox, type RawPage } from './walk.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** One command's longest wait: a page that hangs costs this and no more. */
const COMMAND = 8000;

/** Chrome for a page or a file that is not ours. Where its sandbox cannot be had, this stops and says so. */
export async function openChrome(options: { proxy?: string; binary?: string } = {}): Promise<Page> {
  try {
    return await launch({ untrusted: true, ...options });
  } catch (e) {
    if (e instanceof ChromeSandboxError) throw new ReadStop(e.message);
    if (e instanceof ChromeStartError) throw new ReadStop(`${e.message}. Reading a website, a picture or a PDF page needs Google Chrome; CHROME names another copy.`);
    throw e;
  }
}

export class Browser {
  readonly page: Page;
  readonly proxy: Proxy;
  private world = 0;
  private closed = false;
  private constructor(page: Page, proxy: Proxy) { this.page = page; this.proxy = proxy; }

  /** A browser that has not started within `ms` is given up, and closed if it comes after all. */
  static async open(options: { local?: boolean; binary?: string; ms: number }): Promise<Browser> {
    const proxy = await openProxy({ local: options.local }), starting = openChrome({ proxy: proxy.address, binary: options.binary });
    let late: ReturnType<typeof setTimeout> | undefined;
    const given = new Promise<never>((_, fail) => { late = setTimeout(() => { starting.then((page) => page.close(), () => {}); fail(new ReadStop('Chrome did not start in time.')); }, options.ms); });
    try { return new Browser(await Promise.race([starting, given]), proxy); } catch (e) { proxy.close(); throw e; } finally { clearTimeout(late); }
  }
  close(): void { if (this.closed) return; this.closed = true; this.page.close(); this.proxy.close(); }

  async view(width: number, theme: Theme): Promise<void> {
    await this.page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: theme }] }, COMMAND);
    await this.page.send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 600 }, COMMAND);
  }

  /** Opens an address and waits until it is drawn, at most `ms`. The reason it could not be opened, or null. */
  async go(url: string, ms: number): Promise<string | null> {
    const until = Date.now() + ms;
    // The address is a value of the protocol, never part of an expression.
    const answer = await this.page.send('Page.navigate', { url }, ms).catch((e: Error) => ({ result: { errorText: e.message } }));
    if (answer.result.errorText) return String(answer.result.errorText).replace(/[^\w :.-]/g, '').slice(0, 80);
    let ready = '';
    do {
      await sleep(150);
      ready = await this.page.eval<string>('document.readyState', 3000).catch(() => '');
    } while (ready !== 'complete' && !this.closed && Date.now() < until);
    if (!ready || ready === 'loading') return 'it did not finish loading';
    await this.page.eval('Promise.race([document.fonts.ready.then(() => 1), new Promise((r) => setTimeout(r, 1500))])', 4000).catch(() => 0);
    await sleep(500);
    this.world = 0;
    const status = this.page.status();
    return status >= 400 ? `it answered ${status}` : null;
  }

  private async context(): Promise<number> {
    if (!this.world) {
      const frameId = (await this.page.send('Page.getFrameTree', {}, COMMAND)).result.frameTree.frame.id;
      this.world = (await this.page.send('Page.createIsolatedWorld', { frameId, worldName: 'learn' }, COMMAND)).result.executionContextId as number;
      await this.page.send('DOM.getDocument', { depth: 0 }, COMMAND);
      await this.run(WALK);
    }
    return this.world;
  }
  /** Runs one of our own expressions in the reader's world. Nothing the page holds may be part of it. */
  async run<T>(expression: string, byValue = true): Promise<T> {
    const contextId = await this.context();
    const r = (await this.page.send('Runtime.evaluate', { expression, contextId, returnByValue: byValue, awaitPromise: true }, COMMAND)).result;
    if (r.exceptionDetails) throw new Error('the page could not be read');
    return (byValue ? r.result?.value : r.result?.objectId) as T;
  }

  async read(): Promise<{ page: RawPage; boxes: RawBox[] }> {
    const page = await this.run<RawPage>('__learn.read()');
    const boxes: RawBox[] = [];
    while (boxes.length < page.boxes) {
      const some = await this.run<RawBox[]>(`__learn.part(${boxes.length})`);
      if (!some.length) break;
      boxes.push(...some);
    }
    return { page, boxes };
  }

  async picture(clip: { x: number; y: number; width: number; height: number }): Promise<Buffer> {
    const r = await this.page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...clip, scale: 1 } }, COMMAND + 4000);
    return Buffer.from(r.result.data, 'base64');
  }

  /** The DevTools number of one of the reader's own handles (`__learn.node(3)`), for a style question. */
  async nodeId(expression: string): Promise<number> {
    const objectId = await this.run<string>(expression, false);
    if (!objectId) return 0;
    return (await this.page.send('DOM.requestNode', { objectId }, COMMAND)).result.nodeId as number;
  }
}

/** Writes a picture under a name of ours; the material's words never reach a path. */
export function keepPicture(out: string, name: string, png: Buffer): string {
  if (!/^[a-z0-9-]+\.(png|jpg|webp)$/.test(name)) throw new Error('a picture is named by the reader');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, name), png);
  return name;
}
