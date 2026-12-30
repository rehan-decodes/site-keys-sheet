import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { type Download, type Page, expect, test } from '@playwright/test';
import { KEYS, LIMITS } from '../src/sheet.ts';
import { answer, record } from '../tests/helpers.ts';
import { bakery, internet, SITE } from './pretend.ts';

const row = (page: Page, id: string) => page.locator(`#row-${id}`);
const choose = (page: Page, id: string, name: string) => row(page, id).getByRole('radio', { name }).check();
const look = async (page: Page, what = SITE) => { await page.getByLabel('Type your website address').fill(what); await page.getByRole('button', { name: 'Look it up' }).click(); };
const load = (page: Page, text: string) => page.locator('#file').setInputFiles({ name: 'sheet.json', mimeType: 'application/json', buffer: Buffer.from(text) });
const read = async (d: Download) => readFile((await d.path())!, 'utf8');
const press = async (page: Page, name: string) => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]); return d; };
const message = (page: Page) => page.getByRole('textbox', { name: 'Ask for this' });
const open = async (page: Page, day = new Date(2027, 0, 10, 12)) => { await page.clock.setFixedTime(day); await page.goto('./'); };

test('from a domain to a sheet, a message and four files', async ({ page, context, browserName }) => {
  const asked = await internet(page);
  await open(page);
  await look(page, `https://www.${SITE.toUpperCase()}/menu`);
  await expect(row(page, 'domain')).toContainText('public record Registered with Example Registrar. Ends 14 September 2027.');
  await expect(row(page, 'domain')).toContainText('not who owns it');
  await expect(row(page, 'email')).toContainText('likely Google Workspace.');
  await expect(row(page, 'hosting')).toContainText('unknown Hidden behind Cloudflare. Ask who the real host is.');
  await expect(page.locator('#site')).toHaveValue(SITE);
  await expect(page.locator('#known')).toHaveText('0 of 12 known');
  for (const u of asked) expect(new URL(u).hostname).toMatch(/^(data\.iana\.org|registry\.example|dns\.google|stat\.ripe\.net)$/);

  await choose(page, 'domain', 'We hold it');
  await expect(row(page, 'domain').getByLabel('Access or payment ends')).toHaveValue('2027-09-14');
  await expect(row(page, 'domain').getByLabel('Last checked')).toHaveValue('2027-01-10');
  await row(page, 'domain').getByLabel('Who holds it', { exact: true }).fill('Sara, owner');
  await choose(page, 'automations', 'We do not have this');
  await expect(page.locator('#known')).toHaveText('2 of 12 known');
  await expect(message(page)).toHaveValue(/^Hi, .*\n1\. Who can change the DNS settings \(they are at ns1[\s\S]*10\. Where are the backups[\s\S]*Please do not send passwords/);
  const said = await message(page).inputValue();
  expect(said).not.toMatch(/registered with|automations/);

  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy the message' }).click();
    await expect(page.getByText('Copied.')).toBeVisible();
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '')).toBe(said);
  }
  const before = asked.length;
  const saved = await press(page, 'Save the sheet');
  expect(saved.suggestedFilename()).toBe(`site-keys-${SITE}-2027-01-10.json`);
  const csv = await press(page, 'Spreadsheet (CSV)');
  expect(await read(csv)).toContain('Domain name,We hold it,"Sara, owner"');
  const ics = await read(await press(page, 'Dates for your calendar'));
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  await expect(page.getByText('to add 3 entries')).toBeVisible();

  const text = await read(saved);
  await page.reload();
  await expect(page.locator('#known')).toHaveText('0 of 12 known');
  await load(page, text);
  await expect(page.locator('#known')).toHaveText('2 of 12 known');
  await expect(row(page, 'domain').getByLabel('Who holds it', { exact: true })).toHaveValue('Sara, owner');
  await expect(message(page)).toHaveValue(said);
  expect(JSON.parse(await read(await press(page, 'Save the sheet')))).toEqual(JSON.parse(text));
  expect(asked).toHaveLength(before);
});

test('every service switched off: four sentences and a working sheet', async ({ page }) => {
  await page.route((u) => u.hostname !== 'localhost', (r) => r.abort());
  await open(page);
  await look(page);
  await expect(row(page, 'domain')).toContainText('Asking the registry...');
  await expect(row(page, 'domain')).toContainText('The registry did not answer. Your sheet still works.', { timeout: 12_000 });
  for (const id of ['dns', 'hosting', 'email']) await expect(row(page, id)).toContainText('did not answer. Your sheet still works.');
  await choose(page, 'dns', 'Someone else holds it');
  await expect(page.locator('#known')).toHaveText('1 of 12 known');
});

test('what cannot be looked up says so in words', async ({ page }) => {
  await internet(page);
  await open(page);
  const box = page.getByLabel('Type your website address');
  for (const [typed, words] of [['', 'Type your website address, such as'], ['localhost', 'Add the ending'], ['10.0.0.1', 'number address'], ['sunny.myshopify.com', 'lent out by Shopify']] as const) {
    await look(page, typed);
    await expect(page.locator('#problem')).toContainText(words);
    await expect(box).toBeFocused();
  }
  await look(page, 'sunny-bakery.io');
  await expect(row(page, 'domain')).toContainText('This ending has no public lookup. Look at your last domain invoice.');
  await expect(page.locator('#problem')).toBeEmpty();
});

test('the newest lookup wins', async ({ page }) => {
  await internet(page, { 'https://registry.example/domain/slow.com': record({ events: [{ eventAction: 'expiration', eventDate: '2030-01-01T00:00:00Z' }] }) }, (u) => (u.includes('slow.com') ? 900 : 0));
  await open(page);
  await look(page, 'slow.com');
  await look(page);
  await expect(row(page, 'domain')).toContainText('14 September 2027');
  await page.waitForTimeout(1500);
  await expect(row(page, 'domain')).not.toContainText('2030');
  await expect(page.locator('#site')).toHaveValue(SITE);
  await choose(page, 'domain', 'We hold it');
  await expect(row(page, 'domain').getByLabel('Access or payment ends')).toHaveValue('2027-09-14');
});

test('a mistyped address does not stop a running lookup, and skipping first loses nothing', async ({ page }) => {
  await internet(page, {}, (u) => (u.includes('registry.example') ? 1200 : 0));
  await open(page);
  await page.getByRole('button', { name: 'Skip, I will fill it in myself' }).click();
  await page.locator('#site').fill('Our bakery');
  await choose(page, 'backups', 'We hold it');
  await look(page);
  await expect(row(page, 'domain')).toContainText('Asking the registry...');
  await look(page, 'oops');
  await expect(page.locator('#problem')).toContainText('Add the ending');
  await expect(row(page, 'domain')).toContainText('Example Registrar');
  await expect(page.locator('#site')).toHaveValue('Our bakery');
  await expect(page.locator('#known')).toHaveText('1 of 12 known');
});

test('a password is noticed and cleared', async ({ page }) => {
  await internet(page);
  await open(page);
  await choose(page, 'admin', 'We hold it');
  const [holder, note] = [row(page, 'admin').getByLabel('Who holds it', { exact: true }), row(page, 'admin').getByLabel('Note')];
  await holder.fill('Ask Sara');
  await expect(row(page, 'admin').locator('.warn')).toBeEmpty();
  await note.pressSequentially('Password: crumble');
  await expect(row(page, 'admin').locator('.warn')).toContainText('looks like a password');
  await row(page, 'admin').getByRole('button', { name: 'Clear it' }).click();
  await expect(note).toHaveValue('');
  await expect(note).toBeFocused();
  await expect(holder).toHaveValue('Ask Sara');
  await expect(row(page, 'admin').locator('.warn')).toBeEmpty();
  expect(await page.locator('input[type=password]').count()).toBe(0);
});

test('typed answers are not lost by accident', async ({ page }) => {
  await internet(page, { 'https://registry.example/domain/other.com': record(), 'https://dns.google/resolve?name=other.com&type=NS': answer(['NS', 'ns.other.example.']) });
  await open(page);
  await look(page);
  await choose(page, 'domain', 'We hold it');
  await row(page, 'domain').getByLabel('Access or payment ends').fill('2028-02-02');
  await row(page, 'domain').getByLabel('Note').fill('Mine');
  await look(page);
  await expect(row(page, 'domain')).toContainText('Ends 14 September 2027.');
  await expect(row(page, 'domain').getByLabel('Access or payment ends')).toHaveValue('2028-02-02');

  await look(page, 'other.com');
  await page.getByRole('button', { name: 'Keep my answers' }).click();
  await expect(page.locator('#site')).toHaveValue(SITE);
  await look(page, 'other.com');
  await page.keyboard.press('Escape');
  await expect(page.locator('#site')).toHaveValue(SITE);
  await look(page, 'other.com');
  await page.getByRole('button', { name: 'Start a new sheet' }).click();
  await expect(page.locator('#site')).toHaveValue('other.com');
  await expect(page.locator('#known')).toHaveText('0 of 12 known');

  await load(page, '{"hello": 1}');
  await expect(page.locator('#problem')).toHaveText('This file is not a Site Keys Sheet.');
  await choose(page, 'domain', 'We hold it');
  await row(page, 'domain').getByLabel('Note').fill('Still in this box');
  await load(page, bakery());
  await page.getByRole('button', { name: 'Load the file' }).click();
  await expect(page.locator('#known')).toHaveText('9 of 12 known');
  await expect(row(page, 'domain').getByLabel('Note')).toHaveValue('');
});

test('dates: a passed one is left out, and none says so', async ({ page }) => {
  await open(page, new Date(2027, 5, 1, 12));
  await page.getByRole('button', { name: 'Dates for your calendar' }).click();
  await expect(page.getByText('No end date on the sheet yet.')).toBeVisible();
  await load(page, bakery());
  const text = await read(await press(page, 'Dates for your calendar'));
  await expect(page.getByText('Left out, because the date has passed: Site admin.')).toBeVisible();
  expect(text.replace(/\r\n /g, '')).toContain('SUMMARY:Paid plugins\\, themes and fonts ends today');
});

test('nothing to ask', async ({ page }) => {
  await open(page);
  for (const k of KEYS) await choose(page, k.id, 'We hold it');
  await expect(message(page)).toHaveValue('Nothing to ask. Every row has an answer.');
  await expect(page.getByRole('button', { name: 'Copy the message' })).toBeHidden();
  await expect(page.locator('#known')).toHaveText('12 of 12 known');
});

test('a browser that forbids copying selects the text', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }));
  await open(page);
  await page.getByRole('button', { name: 'Copy the message' }).click();
  await expect(page.getByText('The text is selected')).toBeVisible();
  expect(await message(page).evaluate((t: HTMLTextAreaElement) => t.selectionEnd - t.selectionStart)).toBeGreaterThan(500);
});

test('one printed page, A4 and Letter, even with every box full', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can write a PDF');
  const fill = (n: number, words: string) => words.repeat(20).slice(0, n);
  const sheet = (part: number) => {
    const full = JSON.parse(bakery());
    full.site = fill(LIMITS.site * part, 'the-longest-bakery-name-in-town.');
    for (const k of KEYS) {
      full.rows[k.id] = { state: 'theirs', holder: fill(LIMITS.holder * part, 'Wilhelmina Montgomery, web manager '), recovery: fill(LIMITS.recovery * part, 'wilhelmina.montgomery@long-name.'), ends: '2027-09-30', checked: '2027-11-30', note: fill(LIMITS.note * part, 'Wednesday mornings by phone, moved from home. ') };
      if (full.facts[k.id]) full.facts[k.id].text = fill(330 * part, 'Registered with a company that has a very long name and a date. ');
    }
    return JSON.stringify(full);
  };
  await open(page);
  for (const [text, small] of [[sheet(1), true], [sheet(0.38), false], [sheet(0.6), true], [bakery(), false]] as const) {
    await load(page, text);
    await expect(page.locator('#sheet-print')).toHaveClass(small ? 'dense' : '');
    if (process.env.SHOW) { await page.emulateMedia({ media: 'print' }); await page.setViewportSize({ width: 725, height: 971 }); console.log('height', await page.locator('#sheet-print').evaluate((e) => e.scrollHeight), 'of 971'); if (small) await page.screenshot({ path: process.env.SHOW, fullPage: true }); await page.emulateMedia({ media: null }); }
    for (const format of ['A4', 'Letter'] as const) {
      const pdf = await page.pdf({ format });
      expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g), format).toHaveLength(1);
    }
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#sheet-print')).toBeVisible();
  await expect(page.locator('main')).toBeHidden();
  await expect(page.locator('#sheet-print tbody')).toHaveCount(12);
});

test('phone width, keyboard and accessibility', async ({ page }) => {
  await internet(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  await page.getByLabel('Type your website address').focus();
  await page.keyboard.type(SITE);
  await page.keyboard.press('Enter');
  await expect(row(page, 'domain')).toContainText('Example Registrar');
  await expect(page.locator('#paper')).toBeFocused();
  await row(page, 'domain').getByRole('radio', { name: 'Unknown' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(row(page, 'domain').getByRole('radio', { name: 'We do not have this' })).toBeChecked();
  await choose(page, 'admin', 'We hold it');
  await row(page, 'admin').getByLabel('Note').fill('Password: crumble');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const width of [360, 1300]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(350);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  }
});

test('nothing on the page calls anybody the owner of a public record', async ({ page }) => {
  await internet(page);
  await open(page);
  await look(page);
  await expect(row(page, 'hosting')).toContainText('Hidden behind');
  for (const t of await page.locator('.fact').allInnerTexts()) expect(t).not.toMatch(/\bowner\b/i);
});
