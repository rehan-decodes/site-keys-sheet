// DNS records, read over https. Google first, Cloudflare when Google does not answer.
import { type Tools, ask } from './ask.ts';

const TYPES = { A: 1, NS: 2, CNAME: 5, MX: 15, AAAA: 28 } as const;
type Type = keyof typeof TYPES;
interface Reply { Status?: unknown; Answer?: unknown }
export type Records = { ok: true; /** False when the name does not exist at all. */ exists: boolean; found: string[]; /** Other names this one points to. */ via: string[] } | { ok: false };

const tidy = (s: string) => s.toLowerCase().replace(/\.$/, '');
export async function records(name: string, type: Type, tools: Tools = {}): Promise<Records> {
  const query = `name=${encodeURIComponent(name)}&type=${type}`;
  let a = await ask(`https://dns.google/resolve?${query}`, tools);
  const good = (x: typeof a) => x.ok && [0, 3].includes((x.data as Reply)?.Status as number);
  if (!good(a)) a = await ask(`https://cloudflare-dns.com/dns-query?${query}`, tools, { accept: 'application/dns-json' });
  if (!a.ok || !good(a)) return { ok: false };
  const reply = a.data as Reply;
  const rows = (Array.isArray(reply.Answer) ? reply.Answer : []).filter((x): x is { type: number; data: string } => !!x && typeof x.type === 'number' && typeof x.data === 'string');
  const of = (t: Type) => rows.filter((x) => x.type === TYPES[t]).map((x) => tidy(x.data));
  return { ok: true, exists: reply.Status === 0, found: of(type), via: of('CNAME') };
}

/** Mail servers, best first. "0 ." means: this domain takes no mail. */
export async function mailServers(domain: string, tools: Tools = {}): Promise<{ ok: boolean; found: string[] }> {
  const r = await records(domain, 'MX', tools);
  if (!r.ok) return { ok: false, found: [] };
  return { ok: true, found: r.found.map((x) => /^(\d+)\s+(.*)$/.exec(x)).filter((m) => m && tidy(m[2]!)).sort((x, y) => Number(x![1]) - Number(y![1])).map((m) => tidy(m![2]!)) };
}
export interface Address { ok: boolean; ip?: string; via: string[] }
/** Where the site itself answers. www is asked too, because many sites live there. */
export async function siteAddress(host: string, domain: string, tools: Tools = {}): Promise<Address> {
  const names = host === domain || host === `www.${domain}` ? [`www.${domain}`, domain] : [host];
  const all = await Promise.all(names.map((n) => records(n, 'A', tools)));
  let ip = all.flatMap((r) => (r.ok ? r.found : []))[0];
  const ok = all.some((r) => r.ok);
  if (!ip && ok) { const six = await records(names.at(-1)!, 'AAAA', tools); ip = six.ok ? six.found[0] : undefined; }
  return { ok, via: all.flatMap((r) => (r.ok ? r.via : [])), ...(ip ? { ip } : {}) };
}
