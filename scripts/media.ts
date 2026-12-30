// Real screenshots, the demo GIF and the social preview, with an invented bakery. Needs ffmpeg.
// npm run media
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { bakery, internet, SITE } from '../e2e/pretend.ts';

const out = 'docs/media';
const url = 'http://localhost:4341/site-keys-sheet/';
const server = await preview({ preview: { port: 4341, strictPort: true } });
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
const tab = async (width: number, height: number) => {
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(new Date(2027, 0, 10, 12));
  return page;
};

const page = await tab(1200, 860);
await internet(page, {}, (u) => (u.includes('registry.example') ? 900 : u.includes('type=NS') ? 1500 : u.includes('type=MX') ? 2700 : u.includes('ripe') ? 1900 : 0));
await page.goto(url, { waitUntil: 'networkidle' });
const tmp = mkdtempSync(join(tmpdir(), 'sks-'));
const frames: string[] = [];
const frame = async (seconds: number) => {
  const file = `f${frames.length / 2}.png`;
  await page.screenshot({ path: join(tmp, file) });
  frames.push(`file '${file}'`, `duration ${seconds}`);
};
await frame(1.2);
for (const part of ['sunny', 'sunny-bakery', SITE]) { await page.fill('#domain', part); await frame(part === SITE ? 0.7 : 0.25); }
await page.click('#look');
await page.locator('#row-domain .wait').waitFor();
await frame(0.8);
for (const [id, s] of [['domain', 1.1], ['dns', 0.6], ['hosting', 1.4]] as const) { await page.locator(`#row-${id} .tag`).waitFor(); await frame(s); }
await page.locator('#row-email .tag').waitFor();
await page.locator('#row-domain').getByRole('radio', { name: 'We hold it' }).check();
await frame(0.8);
await page.fill('#domain-holder', 'Sara, owner');
await page.fill('#domain-recovery', `sara@${SITE}`);
await frame(1.3);
await page.locator('#row-dns').getByRole('radio', { name: 'We hold it' }).check();
await frame(0.9);
await page.click('#copy');
await page.getByText('Copied.').waitFor();
await frame(2.6);
writeFileSync(join(tmp, 'list.txt'), [...frames, frames.at(-2)!].join('\n'));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', 'list.txt', '-vf',
  'fps=10,scale=860:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none', 'demo.gif'], { cwd: tmp });
writeFileSync(`${out}/demo.gif`, readFileSync(join(tmp, 'demo.gif')));

const big = await tab(1280, 900);
await internet(big);
await big.goto(url, { waitUntil: 'networkidle' });
await big.screenshot({ path: `${out}/start.png` });
await big.fill('#domain', SITE);
await big.click('#look');
await big.locator('#row-email .tag').waitFor();
await big.waitForTimeout(300);
await big.evaluate(() => document.querySelector('#paper')!.scrollIntoView({ block: 'start', behavior: 'instant' }));
await big.screenshot({ path: `${out}/lookup.png` });
await big.setInputFiles('#file', { name: 'bakery.json', mimeType: 'application/json', buffer: Buffer.from(bakery()) });
await big.locator('#known', { hasText: '9 of 12' }).waitFor();
await big.locator('section[aria-labelledby=h-ask]').screenshot({ path: `${out}/message.png` });
await big.setViewportSize({ width: 390, height: 844 });
await big.evaluate(() => document.querySelector('#paper')!.scrollIntoView({ block: 'start', behavior: 'instant' }));
await big.screenshot({ path: `${out}/phone.png` });

// The printed page, on a white sheet the shape of A4.
const print = await context.newPage();
await print.setViewportSize({ width: 794, height: 1123 });
await print.clock.setFixedTime(new Date(2027, 0, 10, 12));
await print.goto(url, { waitUntil: 'networkidle' });
await print.setInputFiles('#file', { name: 'bakery.json', mimeType: 'application/json', buffer: Buffer.from(bakery()) });
await print.locator('#known', { hasText: '9 of 12' }).waitFor();
await print.emulateMedia({ media: 'print' });
await print.evaluate(() => { document.body.style.cssText = 'background:#fff;padding:44px 48px'; });
const end = await print.locator('#sheet-print').evaluate((n) => n.getBoundingClientRect().bottom);
await print.screenshot({ path: `${out}/printed.png`, clip: { x: 0, y: 0, width: 794, height: Math.ceil(end) + 44 } });

// The keys come from the page, so the picture cannot show another icon.
const keys = await big.evaluate(() => Object.fromEntries(['ours', 'theirs', 'unknown'].map((s) => [s, document.querySelector(`#legend-${s} svg`)!.innerHTML])));
const font = (f: string) => `data:font/woff2;base64,${readFileSync(`public/fonts/${f}.woff2`, 'base64')}`;
const card = await browser.newPage({ viewport: { width: 1280, height: 640 } });
const rows = [['Domain name', 'Sara, owner', 'ours'], ['Email', 'Sara, owner', 'ours'], ['Payments', 'Sara, owner', 'ours'], ['Hosting', '', 'unknown'], ['Backups', '', 'unknown']] as const;
await card.setContent(`<style>
@font-face{font-family:B;src:url(${font('bricolage-grotesque')});font-weight:200 800}
@font-face{font-family:I;src:url(${font('inter')});font-weight:100 900}
*{box-sizing:border-box}body{margin:0;width:1280px;height:640px;background:#fafaf7;color:#0a0f0d;font-family:I;display:grid;grid-template-columns:560px 1fr;gap:56px;padding:60px 0 0 64px;overflow:hidden}
h1{font:800 57px/1.06 B;letter-spacing:-.025em;margin:44px 0 0;text-wrap:balance}b.n{font:800 32px B;letter-spacing:-.02em}
.p{background:#fff;border:1px solid #dfe4e0;box-shadow:0 30px 60px -30px rgb(10 15 13/35%);height:640px;padding:36px 44px;margin-right:64px}
.r{display:flex;align-items:center;gap:26px;height:100px;border-bottom:1px solid #dfe4e0;font-size:22px;color:#55615c}.r b{display:block;font:700 30px B;color:#0a0f0d;letter-spacing:-.01em}
svg{width:92px;flex:none;overflow:visible}.k{fill:none;fill-rule:evenodd;stroke:#0a0f0d;stroke-width:.8;stroke-linejoin:round}.ours .k{fill:#0a0f0d}.unknown .k{stroke:#55615c;stroke-width:1;stroke-dasharray:1.7 1.3}
</style><div><b class="n">Site Keys Sheet</b><h1>If your web developer vanished tomorrow, what could you still get into?</h1></div>
<div class="p">${rows.map(([n, who, s]) => `<div class="r"><svg class="${s}" viewBox="0 0 32 16">${keys[s]}</svg><span><b>${n}</b>${who || 'Unknown'}</span></div>`).join('')}</div>`);
await card.evaluate(() => document.fonts.ready);
await card.screenshot({ path: `${out}/social-preview.png` });
await browser.close();
await server.close();
process.exit(0);
