// What the public register says about a domain: who it is registered with, and until when.
// RDAP is RFC 9083. The answers name companies. They do not name the person behind the domain.
import { type Tools, ask } from './ask.ts';

const LIST = 'https://data.iana.org/rdap/dns.json';
export type Registry =
  | { state: 'found'; /** Usually one. */ registrars: string[]; /** A shop that sold it for the registrar. */ reseller?: string; expires?: string; /** When the register and the registrar name different days. */ otherDate?: string; /** The registrar has let it go: it is about to be lost. */ leaving?: true }
  | { state: 'no lookup' | 'not found' | 'busy' | 'no answer' | 'broken' };

interface Entity { roles?: unknown; vcardArray?: unknown; handle?: unknown; entities?: unknown }
interface Record_ { objectClassName?: unknown; entities?: unknown; events?: unknown; links?: unknown; status?: unknown }
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as unknown[]).filter((x): x is T => !!x && typeof x === 'object') : []);
const line = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 120) : '');

function nameOf(e: Entity): string {
  const card = Array.isArray(e.vcardArray) ? list<unknown[]>(e.vcardArray[1]) : [];
  return line(card.find((x) => x[0] === 'fn')?.[3]) || line(card.find((x) => x[0] === 'org')?.[3]);
}
const named = (r: Record_, role: string) => [...new Set(list<Entity>(r.entities).filter((e) => Array.isArray(e.roles) && e.roles.includes(role)).map(nameOf).filter(Boolean))];
/** A day such as 2027-09-14, or nothing when the date makes no sense. */
function dayOf(r: Record_, action: string): string | undefined {
  const v = list<{ eventAction?: unknown; eventDate?: unknown }>(r.events).find((e) => e.eventAction === action)?.eventDate;
  if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) return undefined;
  const day = new Date(v).toISOString().slice(0, 10);
  return day >= '1985' && day < '2200' ? day : undefined;
}

let registries: Promise<Map<string, string> | null> | undefined;
/** Forget the list of registries. For the tests. */
export const forget = () => { registries = undefined; };
async function readList(tools: Tools): Promise<Map<string, string> | null> {
  const a = await ask(LIST, tools);
  const services = a.ok ? (a.data as { services?: unknown })?.services : null;
  if (!Array.isArray(services)) return null;
  const map = new Map<string, string>();
  for (const s of list<unknown[]>(services)) {
    const url = Array.isArray(s[1]) ? s[1].find((u) => typeof u === 'string' && u.startsWith('https://')) as string | undefined : undefined;
    if (url && Array.isArray(s[0])) for (const end of s[0]) if (typeof end === 'string') map.set(end.toLowerCase(), url.replace(/\/?$/, '/'));
  }
  return map.size ? map : null;
}
export async function endingsWithLookup(tools: Tools = {}): Promise<Map<string, string> | null> {
  registries ??= readList(tools);
  const map = await registries;
  if (!map) registries = undefined;
  return map;
}

const isRecord = (v: unknown): v is Record_ => !!v && typeof v === 'object' && (Array.isArray((v as Record_).events) || Array.isArray((v as Record_).entities) || (v as Record_).objectClassName === 'domain');

export async function register(domain: string, tools: Tools = {}, early?: (r: Registry) => void): Promise<Registry> {
  const map = await endingsWithLookup(tools);
  const base = map?.get(domain.split('.').at(-1)!);
  if (map && !base) return { state: 'no lookup' };
  // rdap.org finds the registry for us, but allows few requests, so it is only for when the list is out of reach.
  const a = await ask(`${base ?? 'https://rdap.org/'}domain/${encodeURIComponent(domain)}`, tools);
  if (!a.ok) return { state: a.why };
  if (!isRecord(a.data)) return { state: 'broken' };
  const r = a.data;
  const registrars = named(r, 'registrar');
  let expires = dayOf(r, 'registrar expiration') ?? dayOf(r, 'expiration');
  let reseller = named(r, 'reseller')[0];
  let otherDate: string | undefined;
  const leaving = Array.isArray(r.status) && r.status.some((s) => s === 'redemption period' || s === 'pending delete');
  const answer = (): Registry => ({ state: 'found', registrars, ...(reseller ? { reseller } : {}), ...(expires ? { expires } : {}), ...(otherDate ? { otherDate } : {}), ...(leaving ? { leaving } : {}) });
  // The registrar has its own record. After a missed renewal many registries add a year on their own,
  // so the registrar's date is the one that counts.
  const link = list<{ rel?: unknown; type?: unknown; href?: unknown }>(r.links).find((l) => l.rel === 'related' && String(l.type).includes('rdap') && String(l.href).startsWith('https://'));
  if (link) {
    early?.(answer());
    const own = await ask(String(link.href), { ...tools, tries: 1 });
    if (own.ok && isRecord(own.data)) {
      reseller ??= named(own.data, 'reseller')[0];
      const theirs = dayOf(own.data, 'registrar expiration');
      if (theirs && expires && Math.abs(Date.parse(theirs) - Date.parse(expires)) > 2 * 86_400_000) otherDate = expires;
      if (theirs && (otherDate || !expires)) expires = theirs;
    }
  }
  return answer();
}
