/**
 * Which addresses a website reading may reach. The browser's every request, redirects and frames included, goes through
 * a small proxy in this process that looks the name up once, refuses an address on this computer or its network, and
 * connects to the address it checked; a name that answers differently the second time gains nothing.
 */
import dns from 'node:dns/promises';
import http from 'node:http';
import net, { type AddressInfo, type Socket } from 'node:net';
import { ReadStop } from '../evidence.ts';

const blocked = new net.BlockList();
for (const [address, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) blocked.addSubnet(address, bits, 'ipv4');
// Only 2000::/3 is public; inside it, the documentation, Teredo and 6to4 ranges are not a website either.
for (const [address, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) blocked.addSubnet(address, bits, 'ipv6');
const global6 = new net.BlockList();
global6.addSubnet('2000::', 3, 'ipv6');

/** Whether an IP address is on the public internet. */
export function isPublic(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return isPublic(mapped);
  const kind = net.isIP(ip);
  if (kind === 4) return !blocked.check(ip, 'ipv4');
  return kind === 6 && global6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

/** The checked addresses of a host. One private answer among public ones refuses them all. */
export async function resolvePublic(host: string, local: boolean): Promise<string[]> {
  const name = host.replace(/^\[|\]$/g, '');
  const ips = net.isIP(name) ? [name] : (await dns.lookup(name, { all: true })).map((a) => a.address);
  if (!ips.length) throw new Error('no address');
  if (!local && !ips.every(isPublic)) throw new ReadStop(`${name} is an address on this computer or its own network, which is not read as a website.`);
  return ips;
}

/** An address a person typed, checked before a browser is started. `local` allows this computer's own, for tests and a site under work. */
export async function checkAddress(raw: string, local = false): Promise<URL> {
  let url: URL;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^/:]+:\d+(\/|$)/.test(raw) ? raw : `https://${raw}`); } catch { throw new ReadStop('That is not a web address.'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ReadStop(`Only http and https addresses are read, not ${url.protocol.replace(/[^a-z:]/g, '')}`);
  if (url.username || url.password) throw new ReadStop('An address with a name or a password in it is not read.');
  url.hash = '';
  try { await resolvePublic(url.hostname, local); } catch (e) {
    if (e instanceof ReadStop) throw e;
    throw new ReadStop(`${url.hostname} was not found.`);
  }
  return url;
}

export type Proxy = { address: string; refused: () => number; full: () => boolean; close: () => void };

/** The only way out the browser has. It carries at most `maxBytes` back, then closes every connection. */
export async function openProxy({ local = false, maxBytes = 120 * 1024 * 1024 } = {}): Promise<Proxy> {
  const sockets = new Set<Socket>();
  let carried = 0, refused = 0, closed = false;
  const known = new Map<string, Promise<string[]>>();
  const resolve = (host: string) => {
    let found = known.get(host);
    if (!found) { found = resolvePublic(host, local); known.set(host, found); found.catch(() => {}); }
    return found;
  };
  // A connection that arrives as the proxy closes would hold the process for as long as its other end likes.
  const keep = (s: Socket) => { sockets.add(s); s.on('close', () => sockets.delete(s)); s.on('error', () => s.destroy()); if (closed) s.destroy(); };
  const count = (n: number) => { carried += n; if (carried > maxBytes) for (const s of sockets) s.destroy(); };
  const refuse = () => { refused++; };
  const server = http.createServer((req, res) => {
    void (async () => {
      try {
        const url = new URL(req.url ?? '');
        if (url.protocol !== 'http:' || carried > maxBytes) throw new Error('not carried');
        const [ip] = await resolve(url.hostname);
        const headers: http.OutgoingHttpHeaders = { ...req.headers, host: url.host };
        delete headers['proxy-connection'];
        if (closed || res.destroyed) return;
        const up = http.request({ agent: false, host: ip, port: Number(url.port || 80), method: req.method, path: url.pathname + url.search, headers }, (answer) => {
          res.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.on('data', (c: Buffer) => count(c.length));
          answer.pipe(res);
        });
        up.on('socket', keep);
        up.on('error', () => res.destroy());
        req.pipe(up);
      } catch { refuse(); res.writeHead(403).end(); }
    })();
  });
  server.on('connect', (req, client: Socket, head: Buffer) => {
    keep(client);
    void (async () => {
      try {
        const at = /^(.*):(\d+)$/.exec(req.url ?? '');
        if (!at || carried > maxBytes) throw new Error('not carried');
        const [ip] = await resolve(at[1]!);
        // While its name was looked up the browser may have gone: nobody would then end a connection opened for it.
        if (closed || client.destroyed) return;
        const up = net.connect(Number(at[2]), ip);
        keep(up);
        up.on('connect', () => { client.write('HTTP/1.1 200 OK\r\n\r\n'); up.write(head); up.pipe(client); client.pipe(up); });
        up.on('data', (c: Buffer) => count(c.length));
        up.on('close', () => client.destroy());
        client.on('close', () => up.destroy());
      } catch { refuse(); client.end('HTTP/1.1 403 Forbidden\r\n\r\n'); }
    })();
  });
  server.on('connection', keep);
  server.on('clientError', (_e, s) => s.destroy());
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done); });
  return {
    address: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    refused: () => refused, full: () => carried > maxBytes,
    close: () => { closed = true; for (const s of sockets) s.destroy(); server.close(); server.closeAllConnections(); },
  };
}
