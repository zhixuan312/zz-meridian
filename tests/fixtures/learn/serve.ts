/** Serves the fixture site on this computer, and says what was asked for. */
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { photo } from './make.ts';

const HERE = path.join(process.cwd(), 'tests/fixtures/learn');
const KIND: Record<string, string> = { html: 'text/html', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' };

export async function serveSite(): Promise<{ url: string; asked: string[]; close: () => void }> {
  const asked: string[] = [], file = (name: string) => () => fs.readFileSync(path.join(HERE, name));
  const pages: Record<string, [kind: string, body: () => Buffer]> = {
    '/': ['html', file('home.html')], '/product': ['html', file('product.html')], '/frame': ['html', file('frame.html')], '/logo.svg': ['svg', file('logo.svg')], '/photo.png': ['png', photo],
    '/face.woff2': ['woff2', () => fs.readFileSync(path.join(process.cwd(), 'src/styles/fonts/Sora-Variable.woff2'))],
  };
  const server = http.createServer((q, r) => {
    asked.push(q.url ?? '');
    // A page whose end never comes, and one whose script never ends.
    if (q.url === '/endless') { r.writeHead(200, { 'content-type': 'text/html' }).write('<!doctype html><p>And then'); return; }
    if (q.url === '/spin') { r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><p>Round</p><script>for (;;);</script>'); return; }
    const page = pages[q.url ?? ''];
    if (q.url === '/save') r.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="brand.json"' }).end('{}');
    else if (page) r.writeHead(200, { 'content-type': KIND[page[0]] }).end(page[1]()); else r.writeHead(404).end();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, asked, close: () => { server.closeAllConnections(); server.close(); } };
}

/** A machine that refuses Chrome its sandbox cannot run the readers, by design: the check is then not run, and says why. */
export const noSandbox = (e: unknown): boolean => process.platform === 'linux' && e instanceof Error && /sandbox/i.test(e.message);
