// A pretend internet. Every name and every answer in here is invented.
import type { Get } from '../src/ask.ts';

export const LIST = 'https://data.iana.org/rdap/dns.json';
export const list = { services: [[['com', 'net'], ['http://old.example/', 'https://registry.example/rdap']], [['br'], ['https://br.example/']]] };
type Reply = unknown | number | 'down' | 'nonsense' | Reply[];
export interface Net { get: Get; asked: string[] }

/** Numbers are status codes. A list gives one answer per question, the last one again and again. */
export function pretend(pages: Record<string, Reply>): Net {
  const asked: string[] = [];
  const left = new Map<string, Reply[]>();
  const get = (async (url: string, init?: RequestInit) => {
    asked.push(url);
    if (url.startsWith('https://cloudflare-dns.com') && new Headers(init?.headers).get('accept') !== 'application/dns-json') return new Response('', { status: 400 });
    const key = Object.keys(pages).filter((k) => url === k || (k.endsWith('*') && url.startsWith(k.slice(0, -1)))).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) return new Response('', { status: 404 });
    let reply = pages[key];
    if (Array.isArray(reply)) {
      const q = left.get(key) ?? [...reply];
      reply = q.length > 1 ? q.shift() : q[0];
      left.set(key, q);
    }
    if (reply === 'down') throw new TypeError('Failed to fetch');
    if (typeof reply === 'number') return new Response('', { status: reply });
    return new Response(reply === 'nonsense' ? '<html>Sorry' : JSON.stringify(reply), { status: 200 });
  }) as unknown as Get;
  return { get, asked };
}
export const fast = (net: Net) => ({ get: net.get, pause: 0 });

export const company = (role: string, name: string) => ({ objectClassName: 'entity', roles: [role], vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', name]]] });
export const record = (over: object = {}) => ({
  objectClassName: 'domain', ldhName: 'SUNNY-BAKERY.COM', entities: [company('registrar', 'Example Registrar')],
  events: [{ eventAction: 'registration', eventDate: '2015-09-14T10:00:00Z' }, { eventAction: 'expiration', eventDate: '2031-09-14T10:00:00Z' }], ...over,
});
const N = { A: 1, NS: 2, CNAME: 5, MX: 15, AAAA: 28 } as const;
export const answer = (...rows: Array<[keyof typeof N, string]>) => ({ Status: 0, Answer: rows.map(([t, data]) => ({ name: 'x.', type: N[t], TTL: 300, data })) });
export const google = (name: string, type: string) => `https://dns.google/resolve?name=${name}&type=${type}`;
export const network = (asn: number, holder: string) => ({ data: { asns: [{ asn, holder }] } });
export const RIPE = 'https://stat.ripe.net/data/prefix-overview/data.json?resource=*';
