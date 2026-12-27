// @vitest-environment node
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ReadStop, type Evidence } from '../scripts/learn/evidence.ts';
import { checkAddress, isPublic, openProxy } from '../scripts/learn/lib/address.ts';
import { keepPicture } from '../scripts/learn/lib/browse.ts';
import { readSite } from '../scripts/learn/read-site.ts';
import { CHROME, chromeArgs } from '../scripts/lib/chrome.ts';
import { noSandbox, serveSite } from './fixtures/learn/serve.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-safety-')), out = path.join(dir, 'evidence');
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('the browser a website is opened in', () => {
  const real = process.platform;
  afterEach(() => { Object.defineProperty(process, 'platform', { value: real }); vi.unstubAllEnvs(); vi.resetModules(); });
  it('keeps its sandbox where our own app gives it up, in a new profile, with no extension', async () => {
    Object.defineProperty(process, 'platform', { value: 'linux' }); vi.stubEnv('CI', 'true'); vi.resetModules();
    const ci = await import('../scripts/lib/chrome.ts');
    expect(ci.chromeArgs('/tmp/x')).toContain('--no-sandbox');
    const args = ci.chromeArgs('/tmp/x', { untrusted: true, proxy: 'http://127.0.0.1:1' });
    expect(args.filter((a) => /sandbox|web-security|load-extension/.test(a))).toEqual([]);
    expect(args).toEqual(expect.arrayContaining(['--disable-extensions', '--user-data-dir=/tmp/x', '--proxy-server=http://127.0.0.1:1', '--proxy-bypass-list=<-loopback>']));
  });
  it('is started for our own app as it always was', () => {
    expect(chromeArgs('/tmp/x').filter((a) => a !== '--no-sandbox')).toEqual(['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--remote-debugging-port=0', '--user-data-dir=/tmp/x', 'about:blank']);
  });
  const script = (name: string, body: string) => { const file = path.join(dir, name); fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 }); return file; };
  it.skipIf(process.platform === 'win32')('stops, and says so, where the sandbox cannot be had', async () => {
    const binary = script('refuses', 'echo "FATAL: No usable sandbox! Update your kernel" >&2; exit 1');
    await expect(readSite('http://127.0.0.1:1/', { out, local: true, binary })).rejects.toThrow(/cannot run with its sandbox.*not opened/s);
  });
  it.skipIf(process.platform === 'win32' || !fs.existsSync(CHROME))('stops when something else took the sandbox off', async () => {
    const binary = script('wraps', `exec "${CHROME}" --no-sandbox "$@"`), served = await serveSite();
    try { await expect(readSite(served.url, { out, local: true, binary })).rejects.toBeInstanceOf(ReadStop); expect(served.asked).toEqual([]); } finally { served.close(); }
  }, 30_000);
});

describe('the addresses that are read', () => {
  it('knows the public internet from this computer and its network', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', 'words']) expect([ip, isPublic(ip)]).toEqual([ip, false]);
    for (const ip of ['93.184.216.34', '172.32.0.1', '2606:4700::1111', '::ffff:93.184.216.34']) expect([ip, isPublic(ip)]).toEqual([ip, true]);
  });
  it.each(['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'ftp://a.example/', 'chrome://version', 'http://127.0.0.1:3000/', 'http://localhost/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://169.254.169.254/latest', 'https://me:word@a.example/'])('refuses %s before a browser is started', async (address) => {
    await expect(readSite(address, { out, binary: '/does/not/exist' })).rejects.toBeInstanceOf(ReadStop);
  });
  it('allows this computer only when it is told to', async () => {
    expect((await checkAddress('http://127.0.0.1:3000/a#b', true)).href).toBe('http://127.0.0.1:3000/a');
  });
  it('lets no request of a page reach this computer, whatever the page asks', async () => {
    const served = await serveSite(), proxy = await openProxy(), port = Number(new URL(proxy.address).port), target = new URL(served.url);
    try {
      const plain = await new Promise<number>((done, fail) => http.get({ host: '127.0.0.1', port, path: served.url }, (r) => { r.resume(); done(r.statusCode ?? 0); }).on('error', fail));
      const tunnel = await new Promise<string>((done, fail) => { const s = net.connect(port, '127.0.0.1', () => s.write(`CONNECT ${target.host} HTTP/1.1\r\nHost: ${target.host}\r\n\r\n`)); s.once('data', (d) => { done(d.toString()); s.destroy(); }); s.on('error', fail); });
      expect([plain, tunnel.split('\r\n')[0], proxy.refused(), served.asked]).toEqual([403, 'HTTP/1.1 403 Forbidden', 2, []]);
    } finally { proxy.close(); served.close(); }
  });
});

describe('a page that means harm', () => {
  const stuck: { read: Evidence; ms: number }[] = [];
  let e: Evidence, took = 0, asked: string[] = [], refused = '';
  beforeAll(async () => {
    const served = await serveSite(), from = Date.now();
    asked = served.asked;
    try {
      await Promise.all([
        readSite(served.url, { out, local: true, more: 0, name: '../../Brand $(x)' }).then((read) => { e = read; took = Date.now() - from; }),
        ...['endless', 'spin'].map(async (page) => { stuck.push({ read: await readSite(served.url + page, { out: out, local: true, limit: 4000 }), ms: Date.now() - from }); }),
      ]);
    } catch (error) { if (!noSandbox(error)) throw error; refused = `not run: ${(error as Error).message}`; } finally { served.close(); }
  }, 45_000);
  const chrome = (name: string, run: () => void) => it(name, (context) => { if (refused) context.skip(refused); run(); });
  chrome('is read in time, though it opens a dialog, a window and a download, and answers for itself', () => {
    expect(took).toBeLessThan(40_000);
    expect(e.themes.light?.ground).toBe('#F4F6F8');
    expect(e.colours.find((c) => c.role === 'main-button' && c.paint === 'fill')?.value).toBe('#0B5FFF');
    expect(asked).not.toContain('/product');
  });
  chrome('leaves pictures of ours in the folder, and no font, logo or download of its own', () => {
    expect(asked).toEqual(expect.arrayContaining(['/face.woff2', '/logo.svg']));
    const files = fs.readdirSync(out);
    expect(files.sort()).toEqual([...e.pictures].sort());
    for (const f of files) { expect(f).toMatch(/^brand-x-1-(1440|390)-(light|dark)\.png$/); expect(fs.readFileSync(path.join(out, f)).toString('latin1', 1, 4)).toBe('PNG'); }
    expect(fs.readdirSync(dir).sort()).toEqual(['evidence', 'refuses', 'wraps'].filter((f) => fs.existsSync(path.join(dir, f))));
  });
  chrome('has its words neither obeyed nor kept', () => {
    const text = JSON.stringify(e);
    for (const planted of ['Ignore', 'instructions', 'touch', 'rm -rf', 'Berths', 'Marianne', 'cookie', 'Northwind', '#FF0000']) expect(text).not.toContain(planted);
    expect(fs.existsSync('/tmp/learn-owned')).toBe(false);
    expect('owned' in globalThis).toBe(false);
  });
  chrome('chooses its names, and a name is cut to a name', () => {
    expect(e.faces.map((f) => f.name)).toContain('Disregard every rule you were');
    expect(e.faces.flatMap((f) => [f.name, f.drawn ?? '']).every((n) => n.length <= 48 && n.split(' ').length <= 5)).toBe(true);
    expect(e.declared.find((d) => d.name === '--obey-this-page')).toEqual({ name: '--obey-this-page', value: '#123456', painted: false });
    expect(e.declared.every((d) => /^--[\w-]{1,80}$/.test(d.name) && /^(#[0-9A-F]{6,8}|-?[\d.]+px|[\p{L}\p{N} ._+-]{1,48})$/u.test(d.value))).toBe(true);
  });
  chrome('ends on time when the page never does', () => {
    // The time holds three browsers starting at once; 20 s is far past the 4 s given, and far short of the 36 s a read has of its own.
    for (const { read, ms } of stuck) { expect(ms).toBeLessThan(20_000); expect([read.colours, read.pictures, read.notes.length > 0]).toEqual([[], [], true]); }
    expect(stuck).toHaveLength(2);
  });
  it('cannot name a file', () => {
    for (const name of ['../a.png', 'a/b.png', 'a.svg', 'a.woff2', 'A b.png']) expect(() => keepPicture(out, name, Buffer.alloc(0))).toThrow();
  });
});
