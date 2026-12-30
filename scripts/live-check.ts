// A person runs this once a month: npm run live, or npm run live -- your-domain.com
// It opens the built page in a real browser and looks up well-known domains, so it also shows
// whether browsers may still read each registry. It is not part of the tests.
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const COMMON = 'com net org uk au ca ai app dev xyz shop online nl fr in br biz info tv co io us de eu me nz ie za ch it es se jp mx pk at be dk no fi pl pt cz gr tr ae sa sg hk my id ph vn th kr cn ru ua hu ro ar cl pe'.split(' ');
const domains = process.argv.length > 2 ? process.argv.slice(2) : ['wikipedia.org', 'github.com', 'bbc.co.uk', 'canada.ca', 'web.dev'];

const { services } = (await (await fetch('https://data.iana.org/rdap/dns.json')).json()) as { services: [string[], string[]][] };
const has = new Set(services.flatMap((s) => s[0]));
console.log(`${has.size} endings have a public lookup.\nCommon endings without one: ${COMMON.filter((e) => !has.has(e)).map((e) => `.${e}`).join(' ')}\n`);

const url = 'http://localhost:4343/site-keys-sheet/';
const server = await preview({ preview: { port: 4343, strictPort: true } });
const browser = await chromium.launch();
const got = { registrar: 0, date: 0, dns: 0, mail: 0, hidden: 0, host: 0 };
const one = async (domain: string) => {
  const page = await browser.newPage();
  await page.goto(url);
  await page.fill('#domain', domain);
  await page.click('#look');
  await page.waitForFunction(() => document.querySelector('#live')!.textContent!.startsWith('Lookup finished') || document.querySelector('#problem')!.textContent, null, { timeout: 45_000 });
  const why = await page.locator('#problem').textContent();
  if (why) { console.log(`${domain}\n  ${why}`); return page.close(); }
  const f = await page.evaluate(() => ['domain', 'dns', 'email', 'hosting'].map((id) => document.querySelector(`#row-${id} .fact p`)!.textContent!));
  await page.close();
  if (/Registered with/.test(f[0]!)) got.registrar++;
  if (/Ends /.test(f[0]!)) got.date++;
  if (!f[1]!.startsWith('unknown')) got.dns++;
  if (!f[2]!.startsWith('unknown')) got.mail++;
  if (/Hidden behind/.test(f[3]!)) got.hidden++; else if (f[3]!.startsWith('likely')) got.host++;
  console.log(`${domain}\n  ${f.join('\n  ')}`);
};
for (let i = 0; i < domains.length; i += 4) await Promise.all(domains.slice(i, i + 4).map(one));
console.log(`\nOf ${domains.length}: registrar ${got.registrar}, end date ${got.date}, name servers ${got.dns}, mail ${got.mail}, host hidden ${got.hidden}, likely host ${got.host}.`);
await browser.close();
await server.close();
process.exit(0);
