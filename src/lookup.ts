// Puts the public records into words for four rows of the sheet. A failed lookup is a sentence, never an error.
import type { Tools } from './ask.ts';
import { readable, today } from './dates.ts';
import { mailServers, records, siteAddress } from './dns.ts';
import { networkOf } from './network.ts';
import { builderName, CLOUDFRONT_SOURCE, dnsName, isCloudFront, mailName, networkName } from './providers.ts';
import { type Registry, register } from './rdap.ts';

export type Label = 'public record' | 'likely' | 'unknown';
export interface Fact {
  text: string;
  label: Label;
  /** The record itself, for the technical reader. */
  detail?: string;
  /** A name that fits in a message: "your email runs on Google Workspace". */
  short?: string;
  /** Where the name comes from. */
  source?: string;
}
export type LookedUp = 'domain' | 'dns' | 'hosting' | 'email';
export type Told = (row: LookedUp, fact: Fact, ends?: string) => void;

const and = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const stop = (s: string) => (s.endsWith('.') ? s : `${s}.`);
const unknown = (text: string, detail?: string): Fact => ({ text, label: 'unknown', ...(detail ? { detail } : {}) });

export function domainFact(r: Registry, now = today()): Fact {
  switch (r.state) {
    case 'no lookup': return unknown('This ending has no public lookup. Look at your last domain invoice.');
    case 'not found': return unknown('The registry has no record of this name. Check the spelling.');
    case 'busy': return unknown('The registry is busy. Your sheet still works. Try the lookup again in a minute.');
    case 'no answer': return unknown('The registry did not answer. Your sheet still works.');
    case 'broken': return unknown('The registry sent something this page cannot read. Your sheet still works.');
  }
  const say: string[] = [];
  say.push(r.registrars.length ? stop(`Registered with ${and(r.registrars)}`) : 'The public record does not name the company it is registered with.');
  if (r.reseller && !r.registrars.includes(r.reseller)) say.push(stop(`Sold through ${r.reseller}`));
  if (r.leaving) say.push('The registry marks it as about to be lost. Call the company today.');
  if (!r.expires) say.push('The record shows no end date. Look at your last domain invoice.');
  else if (r.expires < now) say.push(`Ended on ${readable(r.expires)}. Check today that it was renewed.`);
  else say.push(`Ends ${readable(r.expires)}.`);
  if (r.otherDate) say.push(`The registry shows ${readable(r.otherDate)}, but the company you pay shows the date above. Ask which one is paid for.`);
  return { text: say.join(' '), label: 'public record', ...(r.registrars.length ? { short: and(r.registrars) } : {}) };
}

async function dnsFact(domain: string, tools: Tools): Promise<Fact> {
  const r = await records(domain, 'NS', tools);
  if (!r.ok) return unknown('The DNS service did not answer. Your sheet still works.');
  if (!r.found.length) return unknown(r.exists ? 'No name servers found.' : 'This name is not in DNS. Check the spelling.');
  const servers = [...r.found].sort();
  const named = servers.map(dnsName);
  const names = [...new Set(named.flatMap((n) => (n ? [n.name] : [])))];
  const detail = servers.join(', ');
  if (!names.length || named.includes(undefined)) return { text: `Name servers: ${detail}`, label: 'public record', short: servers[0]! };
  return { text: stop(and(names)), label: 'public record', detail, short: and(names), source: named[0]!.source };
}

async function emailFact(domain: string, tools: Tools): Promise<Fact> {
  const r = await mailServers(domain, tools);
  if (!r.ok) return unknown('The DNS service did not answer. Your sheet still works.');
  if (!r.found.length) return { text: 'No mail server is set. This domain does not receive email.', label: 'public record' };
  const detail = r.found.join(', ');
  const named = r.found.map(mailName);
  const names = [...new Set(named.flatMap((n) => (n ? [n.name] : [])))];
  // Mail goes to the first server on the list. The others are spares, so a first one we know is enough to name it.
  if (!named[0]) return { text: `Mail goes to ${detail}`, label: 'public record', short: r.found[0]! };
  const forwards = named.some((n) => n?.filter);
  return { text: stop(and(names)) + (forwards ? ' It passes mail on to a mailbox somewhere else. Ask where.' : '') + (named.includes(undefined) ? ' Other mail servers are listed as well.' : ''), label: 'likely', detail, short: and(names), source: named[0].source };
}

async function hostingFact(host: string, domain: string, tools: Tools): Promise<Fact> {
  const at = await siteAddress(host, domain, tools);
  if (!at.ok) return unknown('The DNS service did not answer. Your sheet still works.');
  const detail = [at.ip, ...new Set(at.via)].filter(Boolean).join(', ');
  const builder = builderName(at.ip, at.via);
  if (builder) return { text: stop(builder.name), label: 'likely', detail, short: builder.name, source: builder.source };
  const hidden = (by: string, source: string): Fact => ({ text: `Hidden behind ${by}. Ask who the real host is.`, label: 'unknown', detail, source });
  if (isCloudFront(at.via)) return hidden('Amazon CloudFront', CLOUDFRONT_SOURCE);
  if (!at.ip) return unknown('No website address found for this name.');
  const net = await networkOf(at.ip, tools);
  if (!net) return unknown('The site has an address, but nobody could say whose network it is on.', detail);
  const known = networkName(net.as);
  if (known?.kind === 'front') return hidden(known.name, known.source);
  const name = known?.name ?? net.name;
  return {
    text: known?.kind === 'rented' ? `${stop(name)} A web host may rent its servers there, so ask who you pay.` : known ? stop(name) : stop(`On the network of ${name}`),
    label: 'likely', detail, short: name, source: known?.source ?? `https://stat.ripe.net/AS${net.as}`,
  };
}

/** Asks everything at once and tells each row as soon as its answer is in. */
export async function lookUp(host: string, domain: string, tell: Told, tools: Tools = {}): Promise<void> {
  const say = (r: Registry) => tell('domain', domainFact(r), r.state === 'found' ? r.expires : undefined);
  await Promise.all([
    register(domain, tools, say).then(say),
    dnsFact(domain, tools).then((f) => tell('dns', f)),
    emailFact(domain, tools).then((f) => tell('email', f)),
    hostingFact(host, domain, tools).then((f) => tell('hosting', f)),
  ]);
}
