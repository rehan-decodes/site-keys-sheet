// An invented bakery on a pretend internet, so no test and no picture touches a real registry.
import type { Page } from '@playwright/test';
import { KEYS, type Row, emptySheet } from '../src/sheet.ts';
import { toJson } from '../src/files.ts';
import { answer, network, pretend, record } from '../tests/helpers.ts';

export const SITE = 'sunny-bakery.example';
const google = (type: string, name = SITE) => `https://dns.google/resolve?name=${name}&type=${type}`;
export const PAGES: Record<string, unknown> = {
  'https://data.iana.org/rdap/dns.json': { services: [[['example', 'com'], ['https://registry.example/']]] },
  [`https://registry.example/domain/${SITE}`]: record({ events: [{ eventAction: 'expiration', eventDate: '2027-09-14T10:00:00Z' }] }),
  [google('NS')]: answer(['NS', 'ns1.example-dns.com.'], ['NS', 'ns2.example-dns.com.']),
  [google('MX')]: answer(['MX', '1 smtp.google.com.']),
  [google('A')]: answer(['A', '192.0.2.10']), [google('A', `www.${SITE}`)]: answer(['A', '192.0.2.10']),
  'https://stat.ripe.net/*': network(13335, 'CLOUDFLARENET - Cloudflare, Inc.'),
};
/** Returns the list of addresses the page asked for. */
export async function internet(page: Page, over: Record<string, unknown> = {}, wait: (url: string) => number = () => 0): Promise<string[]> {
  const net = pretend({ ...PAGES, ...over });
  await page.route((u) => u.hostname !== 'localhost', async (route) => {
    const url = route.request().url();
    const ms = wait(url);
    if (ms) await new Promise((r) => setTimeout(r, ms));
    try {
      const r = await net.get(url, { headers: route.request().headers() });
      await route.fulfill({ status: r.status, body: await r.text(), contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }).catch(() => {});
    } catch { await route.abort().catch(() => {}); }
  });
  return net.asked;
}

const rows: Partial<Record<string, Partial<Row>>> = {
  domain: { state: 'ours', holder: 'Sara, owner', recovery: 'sara@sunny-bakery.example', ends: '2027-09-14' },
  dns: { state: 'ours', holder: 'Sara, owner', recovery: 'sara@sunny-bakery.example' },
  admin: { state: 'theirs', holder: 'Omar, freelancer', recovery: 'omar@web-studio.example', ends: '2027-03-31', note: 'Contract ends in March. Sara has a login too.' },
  email: { state: 'ours', holder: 'Sara, owner', recovery: '+1 555 0100' },
  analytics: { state: 'ours', holder: 'Sara, owner', recovery: 'sara@sunny-bakery.example' },
  profile: { state: 'ours', holder: 'Lena, shop manager', recovery: 'lena@sunny-bakery.example' },
  payments: { state: 'ours', holder: 'Sara, owner', recovery: '+1 555 0100' },
  licences: { state: 'theirs', holder: 'Omar, freelancer', recovery: 'omar@web-studio.example', ends: '2027-06-02', note: 'Form plugin, renews on his card.' },
  automations: { state: 'none' },
};
/** Nine of twelve known, as a saved file. */
export function bakery(): string {
  const s = emptySheet(SITE);
  s.lookedUp = '2027-01-10';
  s.facts = {
    domain: { text: 'Registered with Example Registrar. Ends 14 September 2027.', label: 'public record', short: 'Example Registrar' },
    dns: { text: 'Name servers: ns1.example-dns.com, ns2.example-dns.com', label: 'public record', short: 'ns1.example-dns.com' },
    hosting: { text: 'Hidden behind Cloudflare. Ask who the real host is.', label: 'unknown', detail: '192.0.2.10', source: 'https://stat.ripe.net/AS13335' },
    email: { text: 'Google Workspace.', label: 'likely', detail: 'smtp.google.com', short: 'Google Workspace', source: 'https://support.google.com/a/answer/174125' },
  };
  for (const k of KEYS) if (rows[k.id]) Object.assign(s.rows[k.id], { checked: '2027-01-10' }, rows[k.id]);
  return toJson(s);
}
