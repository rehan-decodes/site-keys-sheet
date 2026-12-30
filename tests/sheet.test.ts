import { readFileSync } from 'node:fs';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, isDay, readable, today } from '../src/dates.ts';
import { fileName, fromJson, NOT_OURS, toCsv, toJson, TOO_NEW } from '../src/files.ts';
import { calendar, fold } from '../src/ics.ts';
import { message, NO_PASSWORDS, NOTHING } from '../src/message.ts';
import { emptySheet, known, KEYS, LIMITS, looksSecret, type Row, type Sheet, STATES, touched } from '../src/sheet.ts';

const NOW = new Date(2026, 11, 30, 12);
const with_ = (rows: Partial<Record<string, Partial<Row>>>, site = 'sunny-bakery.com'): Sheet => { const s = emptySheet(site); for (const [id, r] of Object.entries(rows)) Object.assign(s.rows[id as 'dns'], r); return s; };
const everything = (state: Row['state']) => with_(Object.fromEntries(KEYS.map((k) => [k.id, { state }])));

describe('the sheet', () => {
  it('has twelve rows, each with a question', () => { expect(KEYS).toHaveLength(12); expect(new Set(KEYS.map((k) => k.id)).size).toBe(12); for (const k of KEYS) expect(k.question).toMatch(/\?$/); });
  it('counts answers', () => {
    expect(known(emptySheet())).toBe(0);
    expect(known(everything('none'))).toBe(12);
    expect(known(with_({ dns: { state: 'ours' }, email: { holder: 'Sara' } }))).toBe(1);
  });
  it('knows when there is something to lose', () => {
    expect(touched(with_({ domain: { ends: '2031-09-14' } }))).toBe(false);
    expect(touched(with_({ domain: { holder: 'Sara' } }))).toBe(true);
  });
});

describe('the password warning', () => {
  // Built from parts, so no scanner takes this file for a leak. None of these was ever a real key.
  it.each([
    `sk-${'proj'}-Zz9Yy8Xx7Ww6Vv5Uu4`, `${'sk'}_live_51Hxyz0000000000`, `gh${'p'}_000011112222333344445555666677778888`, `github_${'pat'}_11AAAAAAA0000000`, `glp${'at'}-abcdefabcdef12345678`, `AK${'IA'}IOSFODNN7EXAMPLE`, `AI${'za'}SyA0000000000000000000000000000000`, `xox${'b'}-000000000000-abcdef`, `shp${'at'}_00000000000000000000000000000000`,
    '-----BEGIN OPENSSH PRIVATE KEY-----', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abc', '5f4dcc3b5aa765d61d8327deb882cf99',
    'Password: crumble', 'the password is Crumble', 'pw=croissant', 'PIN: 4821', 'Passwort: brezel', 'api key: abcdef', 'login sara / Br3ad!2027', 'P@ssw0rd', 'Sunny-Bakery#2027', 'croissant99!', 'aB3dE5fG7hJ9kL', 'AbCd 1234 EfGh 5678 IjKl 9012', '4111 1111 1111 1111', 'ftp://sara:crumble@example.com', 'Bread$and$Butter',
  ])('warns: %s', (t) => expect(looksSecret(t)).toBe(true));
  it.each([
    '', 'Ask Sara', 'Sara', 'Sara Example, 555 0100', '+1 (555) 010-0199', 'sara@sunny-bakery.com', 'sara.b+site2027@sunny-bakery.co.uk', 'Office365', 'Microsoft 365', '2027-09-14', '14/09/2027', 'Ends 14 September 2027, card ending 4242', 'Password: ask Sara', 'The password is with Sara', 'password is in the safe', 'Password was reset in May', 'Token holder: Sara', 'https://dash.cloudflare.com/login', 'https://example.com/a?id=AbC123dEf456GhI789', 'G-1A2B3C4D5E', 'GTM-ABC123', 'UA-12345678-1', 'Invoice INV-2027-000123', 'WordPress 6.9 + WooCommerce 10', 'Route53/Sara (2027)', 'R&D team', 'Developer #2', 'Bäckerei Müller GmbH & Co. KG', 'Nightly at 02:30, kept 14 days', 'sunny-bakery.com', 'Elementor Pro, 3 sites, $199/yr', 'Same email, some long text here that goes on', 'Sara (ex-developer), 2FA on her phone', '100% ours!', 'Pin the note on the wall', 'VAT GB123456789',
  ])('stays quiet: %s', (t) => expect(looksSecret(t)).toBe(false));
});

describe('the message', () => {
  it('asks about unknown rows only', () => {
    const s = everything('ours');
    s.rows.hosting.state = 'unknown'; s.rows.dns.state = 'unknown'; s.rows.dns.holder = 'maybe Sara';
    s.facts.dns = { text: 'Cloudflare.', label: 'public record', short: 'Cloudflare' };
    s.facts.hosting = { text: 'Hidden behind Cloudflare. Ask who the real host is.', label: 'unknown' };
    expect(message(s)).toBe(`Hi, I am putting our website records in order for sunny-bakery.com. Could you tell me:
1. Who can change the DNS settings (they are at Cloudflare), and can you give me access?
2. Which company hosts the site, and can you add me to the account?
${NO_PASSWORDS}`);
  });
  it('nothing to ask', () => { expect(message(everything('none'))).toBe(NOTHING); });
  it('never asks for a password, whatever is on the sheet', () => {
    fc.assert(fc.property(fc.array(fc.constantFrom(...STATES), { minLength: 12, maxLength: 12 }), (states) => {
      const s = emptySheet(); KEYS.forEach((k, i) => { s.rows[k.id].state = states[i]!; });
      const m = message(s); const open = states.filter((x) => x === 'unknown').length;
      expect((m.match(/^\d+\. .*\?$/gm) ?? []).length).toBe(open);
      if (open) { expect(m).toContain('Please do not send passwords'); expect(m.replace(NO_PASSWORDS, '')).not.toMatch(/password/i); }
    }));
  });
});

it('the message in the README is the one the page writes', async () => {
  const { bakery } = await import('../e2e/pretend.ts');
  const r = fromJson(bakery());
  expect(readFileSync(new URL('../README.md', import.meta.url), 'utf8').replace(/\r/g, '')).toContain(`\`\`\`text\n${r.ok && message(r.sheet)}\n\`\`\``);
});

describe('the calendar', () => {
  const unfold = (t: string) => t.replace(/\r\n /g, '');
  const pick = (t: string, k: string) => unfold(t).split('\r\n').filter((l) => l.startsWith(k)).map((l) => l.slice(l.indexOf(':') + 1));
  it('one entry on the day and one for each reminder', () => {
    const c = calendar(with_({ domain: { ends: '2027-03-31' } }), NOW);
    expect(c).toMatchObject({ entries: 3, past: [] });
    expect(pick(c.text, 'DTSTART')).toEqual(['20270331', '20270301T090000', '20270324T090000']);
    expect(pick(c.text, 'DTEND')).toEqual(['20270401', '20270301T091500', '20270324T091500']);
    expect(pick(c.text, 'SUMMARY')).toEqual(['Domain name ends today: sunny-bakery.com', 'Domain name ends in 30 days: sunny-bakery.com', 'Domain name ends in 7 days: sunny-bakery.com']);
    for (const e of c.text.split('BEGIN:VEVENT').slice(1)) expect(e.match(/BEGIN:VALARM/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
  it('month ends, leap days and new year', () => {
    expect(addDays('2028-03-30', -30)).toBe('2028-02-29'); expect(addDays('2027-01-05', -7)).toBe('2026-12-29'); expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(isDay('2027-02-29')).toBe(false); expect(isDay('2028-02-29')).toBe(true); expect(readable('2027-09-04')).toBe('4 September 2027'); expect(today(NOW)).toBe('2026-12-30');
  });
  it('skips a date in the past and says so', () => {
    const c = calendar(with_({ domain: { ends: '2026-12-29' }, dns: { ends: '2026-12-30' }, hosting: { ends: '2027-01-10' }, email: { ends: '2027-05-01', state: 'none' } }), NOW);
    expect(c.past).toEqual(['Domain name']);
    expect(pick(c.text, 'DTSTART')).toEqual(['20261230', '20270110', '20270103T090000']);
  });
  it('commas, semicolons, backslashes and line breaks', () => {
    const c = calendar(with_({ domain: { ends: '2027-09-14', holder: 'Sara, the baker; C:\\keys', note: 'one\r\ntwo\nthree' } }), NOW);
    expect(pick(c.text, 'DESCRIPTION')[0]).toBe('Domain name for sunny-bakery.com ends on 14 September 2027.\\nWho holds it: Sara\\, the baker\\; C:\\\\keys\\nNote: one\\ntwo\\nthree');
  });
  it('no line is over 75 bytes, and folding loses nothing', () => {
    fc.assert(fc.property(fc.string({ unit: 'grapheme', maxLength: 300 }), (t) => {
      const f = fold(t.replace(/[\r\n]/g, '')); for (const l of f.split('\r\n')) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
      expect(unfold(f)).toBe(t.replace(/[\r\n]/g, ''));
    }));
  });
});

const row = fc.record({ state: fc.constantFrom(...STATES), holder: fc.string({ maxLength: LIMITS.holder }), recovery: fc.string({ maxLength: LIMITS.recovery }), ends: fc.constantFrom('', '2027-09-14', '2026-01-31'), checked: fc.constantFrom('', '2026-12-30'), note: fc.string({ maxLength: LIMITS.note }) });
describe('files', () => {
  it('save then load gives the same sheet', () => {
    fc.assert(fc.property(fc.array(row, { minLength: 12, maxLength: 12 }), (rows) => {
      const s = emptySheet('sunny-bakery.com'); s.lookedUp = '2026-12-30'; KEYS.forEach((k, i) => { s.rows[k.id] = rows[i]!; });
      s.facts.dns = { text: 'Cloudflare.', label: 'public record', detail: 'a, b', short: 'Cloudflare', source: 'https://example.com' };
      expect(fromJson(toJson(s))).toEqual({ ok: true, sheet: s });
    }));
  });
  it('anything else is refused, and nothing throws', () => {
    for (const t of ['', '[]', 'null', '{}', '<html>', '{"format":"site-keys-sheet"}', `{"a":"${'x'.repeat(210_000)}"}`]) expect(fromJson(t)).toEqual({ ok: false, why: NOT_OURS });
    expect(fromJson('{"format":"site-keys-sheet","version":2,"rows":{}}')).toEqual({ ok: false, why: TOO_NEW });
    fc.assert(fc.property(fc.jsonValue(), fc.jsonValue(), (rows, facts) => { const r = fromJson(JSON.stringify({ format: 'site-keys-sheet', version: 1, rows, facts })); if (r.ok) expect(Object.keys(r.sheet.rows)).toHaveLength(12); }));
  });
  it('takes only what it knows from a file somebody edited', () => {
    const r = fromJson(JSON.stringify({ format: 'site-keys-sheet', version: 1, site: 5, rows: { dns: { state: 'boss', holder: 'x'.repeat(5000), ends: '2027-02-31', password: 'no' }, extra: {}, __proto__: { state: 'ours' } }, facts: { dns: { text: 'Hi', label: 'certain' }, email: { text: 'Hi', label: 'likely', source: 'javascript:alert(1)' } } }));
    expect(r.ok && r.sheet.rows.dns).toEqual({ state: 'unknown', holder: 'x'.repeat(LIMITS.holder), recovery: '', ends: '', checked: '', note: '' });
    expect(r.ok && r.sheet.facts).toEqual({ email: { text: 'Hi', label: 'likely' } });
  });
  it('a spreadsheet does not run a cell', () => {
    const csv = toCsv(with_({ dns: { holder: '=HYPERLINK("x")', recovery: '+1 555 0100', note: 'a "b", c' } }));
    expect(csv.startsWith('\uFEFFKey,Status')).toBe(true);
    expect(csv).toContain(`DNS settings,Unknown,"'=HYPERLINK(""x"")",'+1 555 0100,,,"a ""b"", c",,`);
    expect(csv.trimEnd().split('\r\n')).toHaveLength(13);
  });
  it('file names carry the site and the day', () => {
    expect(fileName(with_({}), 'json', '2026-12-30')).toBe('site-keys-sunny-bakery.com-2026-12-30.json');
    expect(fileName(with_({}, 'bäckerei-müller.de'), 'csv', '2026-12-30')).toBe('site-keys-bäckerei-müller.de-2026-12-30.csv');
    expect(fileName(with_({}, '../../etc'), 'ics', '2026-12-30')).toBe('site-keys-etc-2026-12-30.ics');
    expect(fileName(with_({}, ''), 'json', '2026-12-30')).toBe('site-keys-2026-12-30.json');
  });
});
