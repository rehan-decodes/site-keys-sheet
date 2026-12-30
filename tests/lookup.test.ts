import { beforeEach, describe, expect, it } from 'vitest';
import { type Fact, lookUp } from '../src/lookup.ts';
import { BUILDERS, DNS, DNS_SHAPES, MAIL, NETWORKS } from '../src/providers.ts';
import { forget } from '../src/rdap.ts';
import { answer, fast, google, LIST, list, network, pretend, record, RIPE } from './helpers.ts';

const D = 'sunny-bakery.com';
const base = {
  [LIST]: list, [`https://registry.example/rdap/domain/${D}`]: record(),
  [google(D, 'NS')]: answer(['NS', 'ns2.example-dns.com.'], ['NS', 'ns1.example-dns.com.']),
  [google(D, 'MX')]: answer(['MX', '10 mail.example-mail.com.']),
  [google(D, 'A')]: answer(['A', '192.0.2.10']), [google(`www.${D}`, 'A')]: answer(['CNAME', `${D}.`], ['A', '192.0.2.10']),
  [RIPE]: network(64500, 'EXAMPLE-AS Example Hosting Ltd'),
};
async function run(over: Record<string, unknown> = {}, host = D) {
  const net = pretend({ ...base, ...over });
  const facts = {} as Record<string, Fact>;
  let ends: string | undefined;
  await lookUp(host, D, (row, f, e) => { facts[row] = f; ends ??= e; }, fast(net));
  return { facts, ends, asked: net.asked };
}
beforeEach(forget);

describe('four rows from public records', () => {
  it('fills the first rows', async () => {
    const { facts, ends } = await run();
    expect(ends).toBe('2031-09-14');
    expect(facts.dns).toMatchObject({ label: 'public record', text: 'Name servers: ns1.example-dns.com, ns2.example-dns.com' });
    expect(facts.email).toMatchObject({ label: 'public record', text: 'Mail goes to mail.example-mail.com' });
    expect(facts.hosting).toMatchObject({ label: 'likely', text: 'On the network of Example Hosting Ltd.' });
  });
  it('the first DNS service switched off still gives records', async () => {
    const swap = Object.fromEntries(Object.entries(base).filter(([k]) => k.startsWith('https://dns.google')).map(([k, v]) => [k.replace('https://dns.google/resolve', 'https://cloudflare-dns.com/dns-query'), v]));
    for (const off of ['down', 500, 'nonsense', { Status: 2 }]) {
      forget();
      const { facts } = await run({ ...Object.fromEntries(Object.keys(base).filter((k) => k.startsWith('https://dns.google')).map((k) => [k, off])), ...swap });
      expect(facts.dns!.text).toContain('ns1.example-dns.com');
      expect(facts.email!.text).toContain('mail.example-mail.com');
      expect(facts.hosting!.text).toContain('Example Hosting Ltd');
    }
  });
  it('everything switched off still gives four sentences', async () => {
    const { facts } = await run(Object.fromEntries([...Object.keys(base), 'https://rdap.org/*', 'https://cloudflare-dns.com/*'].map((k) => [k, 'down'])));
    expect(Object.keys(facts).sort()).toEqual(['dns', 'domain', 'email', 'hosting']);
    for (const f of Object.values(facts)) expect(f).toMatchObject({ label: 'unknown', text: expect.stringContaining('did not answer. Your sheet still works.') });
  });
  it('a domain with no mail', async () => {
    for (const none of [{ Status: 0 }, answer(['MX', '0 .'])]) { forget(); expect((await run({ [google(D, 'MX')]: none })).facts.email).toEqual({ label: 'public record', text: 'No mail server is set. This domain does not receive email.' }); }
  });
  it('a name that is not in DNS', async () => {
    const { facts } = await run(Object.fromEntries(['NS', 'MX', 'A', 'AAAA'].map((t) => [google(D, t), { Status: 3 }]).concat([[google(`www.${D}`, 'A'), { Status: 3 }]])));
    expect(facts.dns!.text).toBe('This name is not in DNS. Check the spelling.');
    expect(facts.hosting).toMatchObject({ label: 'unknown', text: 'No website address found for this name.' });
  });
  it('a site that only has a new style address', async () => {
    const { facts } = await run({ [google(D, 'A')]: { Status: 0 }, [google(`www.${D}`, 'A')]: { Status: 3 }, [google(D, 'AAAA')]: answer(['AAAA', '2001:db8::1']) });
    expect(facts.hosting).toMatchObject({ detail: '2001:db8::1', label: 'likely' });
  });
  it('asks about the subdomain that was typed', async () => {
    const { asked, facts } = await run({ [google(`shop.${D}`, 'A')]: answer(['CNAME', 'shops.myshopify.com.'], ['A', '192.0.2.99']) }, `shop.${D}`);
    expect(asked).not.toContain(google(`www.${D}`, 'A'));
    expect(facts.hosting).toMatchObject({ text: 'Shopify.', label: 'likely' });
  });
  it('the first mail server decides the name, and a spare one is mentioned', async () => {
    const mixed = async (a: number, b: number) => { forget(); return (await run({ [google(D, 'MX')]: answer(['MX', `${a} mx.odd.example.`], ['MX', `${b} aspmx.l.google.com.`]) })).facts.email; };
    expect(await mixed(20, 5)).toMatchObject({ label: 'likely', text: 'Google Workspace. Other mail servers are listed as well.', detail: 'aspmx.l.google.com, mx.odd.example' });
    expect(await mixed(5, 20)).toMatchObject({ label: 'public record', text: 'Mail goes to mx.odd.example, aspmx.l.google.com' });
  });
  it('a look-alike name is not matched', async () => {
    const { facts } = await run({ [google(D, 'MX')]: answer(['MX', '1 mail.notgoogle.com.']), [google(D, 'NS')]: answer(['NS', 'ns1.fakens.cloudflare.com.evil.example.']) });
    expect(facts.email!.label).toBe('public record');
    expect(facts.dns!.text).toMatch(/^Name servers/);
  });
});

describe('the table of names', () => {
  it('every name has a source', () => {
    for (const x of [...MAIL, ...DNS, ...DNS_SHAPES, ...BUILDERS, ...NETWORKS]) expect(x.source, x.name).toMatch(/^https:\/\/[a-z0-9.-]+(\/|$)/);
    const all = NETWORKS.flatMap((n) => n.as);
    expect(new Set(all).size).toBe(all.length);
  });
  it('a network that stands in front always gives "hidden", and never a host', async () => {
    const fronts = NETWORKS.filter((n) => n.kind === 'front');
    expect(fronts.length).toBeGreaterThan(5);
    for (const n of fronts) for (const as of n.as) {
      forget();
      const { facts } = await run({ [RIPE]: network(as, 'SOMETHING Something') });
      expect(facts.hosting).toMatchObject({ label: 'unknown', text: `Hidden behind ${n.name}. Ask who the real host is.` });
      expect(facts.hosting).not.toHaveProperty('short');
    }
    const { facts } = await run({ [google(`www.${D}`, 'A')]: answer(['CNAME', 'd111111abcdef8.cloudfront.net.'], ['A', '192.0.2.1']) });
    expect(facts.hosting!.text).toBe('Hidden behind Amazon CloudFront. Ask who the real host is.');
  });
  it('a rented cloud says that a web host may rent there', async () => {
    const { facts } = await run({ [RIPE]: network(16509, 'AMAZON-02 - Amazon.com, Inc.') });
    expect(facts.hosting!.text).toBe('Amazon Web Services. A web host may rent its servers there, so ask who you pay.');
  });
  it('an address with no known network stays unknown', async () => {
    expect((await run({ [RIPE]: { data: { asns: [] } } })).facts.hosting!.label).toBe('unknown');
  });
  it.each(MAIL.map((m) => [m.name, m.ends] as const))('mail: %s', async (name, ends) => {
    const { facts } = await run({ [google(D, 'MX')]: answer(['MX', `10 MX1.${ends}.`]) });
    expect(facts.email).toMatchObject({ label: 'likely', short: name });
  });
  it.each([['ada.ns.cloudflare.com', 'Cloudflare'], ['ns-2048.awsdns-64.com', 'Amazon Route 53'], ['ns1-01.azure-dns.com', 'Microsoft Azure'], ['dns1.registrar-servers.com', 'Namecheap'], ['ns1.vercel-dns.com', 'Vercel'], ['ns1.dns-parking.com', 'Hostinger']])('dns: %s', async (server, name) => {
    expect((await run({ [google(D, 'NS')]: answer(['NS', `${server}.`]) })).facts.dns).toMatchObject({ text: `${name}.`, detail: server });
  });
});
