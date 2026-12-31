import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type FrameLocator, type Page, test } from '@playwright/test';
import { readable, today } from '../src/dates.ts';
import { afterwards, bakery, RECORD_LABEL } from '../src/example.ts';
import { message } from '../src/message.ts';
import { emptySheet, KEYS } from '../src/sheet.ts';
import { toText } from '../src/text.ts';

// npm run test:e2e makes the build for before launch first.
const html = readFileSync('dist-artifact/index.html', 'utf8');

/** A locked frame like the one a Claude artifact runs in: own origin, no other server, no clipboard, no windows. */
async function open(page: Page, theme?: 'light' | 'dark') {
  const asked: string[] = [];
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === 'https://viewer.test/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Viewer</title><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe title="Artifact" sandbox="allow-scripts allow-popups" src="https://page.test/"></iframe>' });
    if (url === 'https://page.test/')
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:" },
        body: theme ? html.replace('<html lang="en">', `<html lang="en" data-theme="${theme}">`) : html,
      });
    asked.push(url);
    return route.abort();
  });
  await page.goto('https://viewer.test/');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('heading', { level: 1 })).toHaveText('Who holds the keys to your website?');
  return { frame, asked, errors };
}
const row = (frame: FrameLocator, name: string) => frame.locator('#puzzle').getByRole('checkbox', { name });

/** Every address in the file. The name of the SVG format looks like one, but nothing opens it. */
const links = (text: string) => [...new Set([...text.matchAll(/https?:\/\/[^"'\s)<]+/g)].map((m) => m[0]))].filter((l) => l !== 'http://www.w3.org/2000/svg').sort();

test('one file: no request, storage, download, print, AI call or link that is not live', () => {
  expect(html).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|window\.claude|createObjectURL)\b|\bprint\(/);
  expect(html).not.toMatch(/<a [^>]*\bdownload\b|<form\b|<link\b|http-equiv/);
  expect(html).not.toMatch(/[\u2013\u2014]/);
  expect(links(html)).toEqual(['https://rehanurrashid.com']);
  expect(html).not.toMatch(/github\.com|github\.io|open-source/);
  expect(html.match(/link added at launch/g)).toHaveLength(2);
});

test('the build for launch day has the page and the repo', () => {
  const file = 'test-results-live/index.html';
  execFileSync(process.execPath, ['scripts/artifact.ts', '--live', `--out=${file}`]);
  const text = readFileSync(file, 'utf8');
  rmSync('test-results-live', { recursive: true });
  expect(links(text)).toEqual(['https://github.com/rehan-decodes/site-keys-sheet', 'https://rehanurrashid.com', 'https://rehanurrashid.com/open-source/website-handover-checklist/']);
  expect(text).not.toContain('link added at launch');
});

for (const [name, size] of [['phone', { width: 360, height: 740 }], ['desktop', { width: 1280, height: 860 }]] as const)
  for (const mode of ['light', 'dark', 'device dark'] as const)
    test(`in a locked frame, ${name}, ${mode}: every screen reads well, copy falls back to a box`, async ({ page }) => {
      await page.setViewportSize(size);
      // Forced themes are tested against the opposite device setting.
      await page.emulateMedia({ colorScheme: mode === 'dark' ? 'light' : 'dark', reducedMotion: 'reduce' });
      const { frame, asked, errors } = await open(page, mode === 'device dark' ? undefined : mode);
      const look = async (screen: string) => {
        const body = frame.locator('body');
        expect(await body.evaluate((b) => getComputedStyle(b).backgroundColor), screen).toBe(mode === 'light' ? 'rgb(250, 250, 247)' : 'rgb(15, 21, 18)');
        expect(await body.evaluate(() => document.documentElement.scrollWidth - innerWidth), screen).toBeLessThanOrEqual(0);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${screen}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
      };
      await look('start');
      await frame.getByRole('button', { name: 'Look at an example' }).click();
      const h1 = frame.getByRole('heading', { level: 1 });
      await expect(h1).toHaveText('Which three rows would worry you?');
      await expect(h1).toBeFocused();
      const ends = bakery().rows.domain.ends;
      await expect(frame.locator('#p-domain')).toContainText(`Ends ${readable(ends)}`);
      await expect(frame.locator('#puzzle').getByText(RECORD_LABEL)).toHaveCount(4);

      await row(frame, 'Domain name').check();
      await row(frame, 'DNS settings').check();
      await frame.getByRole('button', { name: 'Check my three' }).click();
      await expect(frame.getByText('Mark three rows first. You have 2.')).toBeVisible();
      await row(frame, 'Payments').check();
      await row(frame, 'Hosting').check();
      await expect(frame.getByText('4 rows marked. Take 1 off.')).toBeVisible();
      await row(frame, 'Hosting').uncheck();
      await look('example');
      await frame.getByRole('button', { name: 'Check my three' }).click();
      await expect(h1).toHaveText('You found two of the three');
      await expect(frame.locator('#puzzle .trouble')).toHaveCount(3);
      await expect(frame.locator('#p-admin')).toContainText('You missed this one. Sara has the login');
      await expect(frame.locator('#p-payments')).toContainText('Nothing wrong here.');
      await look('answer');

      await frame.getByRole('button', { name: 'Show me the message' }).click();
      const ask = frame.getByRole('textbox', { name: 'Ask for this' });
      await expect(ask).toHaveValue(message(afterwards()));
      await expect(ask).toBeInViewport();
      await expect(frame.locator('#known')).toHaveText('10 of 12 known');
      await frame.getByRole('button', { name: 'Copy the message' }).click();
      await expect(frame.getByText('The text is selected')).toBeVisible();
      await expect(ask).toBeFocused();
      expect(await ask.evaluate((t: HTMLTextAreaElement) => t.value.slice(t.selectionStart, t.selectionEnd))).toBe(message(afterwards()));
      const text = frame.getByRole('textbox', { name: 'Keep the sheet' });
      await expect(text).toHaveValue(toText(afterwards(), () => RECORD_LABEL));
      await frame.locator('#row-dns').getByRole('radio', { name: 'We hold it' }).check();
      await expect(ask).not.toHaveValue(/DNS/);
      await expect(text).toHaveValue(/11 of 12 known[\s\S]*2\. DNS settings: We hold it/);
      await look('message');

      await frame.getByRole('button', { name: 'Back to the start' }).click();
      await frame.getByRole('button', { name: 'Fill in my own' }).click();
      await expect(ask).toHaveValue(message(emptySheet()));
      await frame.getByRole('textbox', { name: 'Website on this sheet' }).fill('Our bakery');
      await frame.locator('#row-backups').getByRole('radio', { name: 'Someone else holds it' }).check();
      await frame.locator('#row-backups').getByLabel('Note').fill('Password: crumble');
      await expect(frame.locator('#row-backups')).toContainText('looks like a password');
      await look('own');
      await frame.getByRole('button', { name: 'Clear it' }).click();
      await expect(frame.getByText(RECORD_LABEL).locator('visible=true')).toHaveCount(0);
      // Going back and forth loses nothing.
      await frame.getByRole('button', { name: 'Back to the start' }).click();
      await frame.getByRole('button', { name: 'Fill in my own' }).click();
      await expect(text).toHaveValue(/^Who holds the keys to Our bakery\?\n1 of 12 known[\s\S]*11\. Backups: Someone else holds it/);
      for (const k of KEYS) await frame.locator(`#row-${k.id}`).getByRole('radio', { name: 'We hold it' }).check();
      await expect(ask).toHaveValue('Nothing to ask. Every row has an answer.');
      await expect(frame.getByRole('button', { name: 'Copy the message' })).toBeHidden();
      expect(asked).toEqual([]);
      expect(errors.filter((e) => !/clipboard|permissions policy/i.test(e))).toEqual([]);
    });

test('keyboard only: find all three and reach the message', async ({ page }) => {
  await page.setContent(html);
  const tab = async (name: string) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => { const a = document.activeElement!; const n = a.getAttribute('aria-labelledby'); return ((n && document.getElementById(n)?.textContent) || a.textContent || '').trim(); });
      if (at.startsWith(name)) return;
    }
    throw new Error(`Never reached ${name}`);
  };
  await tab('Look at an example');
  await page.keyboard.press('Enter');
  for (const name of ['Domain name', 'DNS settings', 'Site admin']) { await tab(name); await page.keyboard.press('Space'); }
  // A focused row must not hide behind the bar at the bottom.
  const [box, bar] = [await page.locator('#p-admin').boundingBox(), await page.locator('#bar').boundingBox()];
  expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y + 1);
  await tab('Check my three');
  await page.keyboard.press('Enter');
  await expect(page.locator('#find-h')).toHaveText('You found all three');
  await expect(page.locator('#find-h')).toBeFocused();
  await tab('Show me the message');
  await page.keyboard.press('Enter');
  await expect(page.locator('#h-ask')).toBeFocused();
  await tab('Copy the message');
});

test('the example follows the clock', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2028, 1, 20, 12));
  await page.setContent(html);
  await page.getByRole('button', { name: 'Look at an example' }).click();
  await expect(page.locator('#find-day')).toHaveText('Today is 20 February 2028.');
  await expect(page.locator('#p-domain')).toContainText('Ends 11 March 2028.');
  expect(today(new Date(2028, 1, 20, 12))).toBe('2028-02-20');
});
