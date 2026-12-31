import { describe, expect, it } from 'vitest';
import { readable } from '../src/dates.ts';
import { afterwards, bakery, DAYS_LEFT, FINE, isTrouble, mark, RECORD_LABEL, TROUBLE } from '../src/example.ts';
import { message } from '../src/message.ts';
import { emptySheet, KEYS, known, LIMITS, looksSecret, type RowId } from '../src/sheet.ts';
import { toText } from '../src/text.ts';

const NOW = '2026-12-31';
const all = KEYS.map((k) => k.id);

describe('the invented bakery', () => {
  it('has exactly three rows in trouble, and a reason for every row', () => {
    expect(Object.keys(TROUBLE).sort()).toEqual(['admin', 'dns', 'domain']);
    expect([...Object.keys(TROUBLE), ...Object.keys(FINE)].sort()).toEqual([...all].sort());
  });
  it('the sheet shows what the reasons say', () => {
    const s = bakery(NOW);
    expect(s.rows.domain).toMatchObject({ state: 'ours', holder: 'Sara, owner', ends: '2027-01-20' });
    expect(s.facts.domain!.text).toContain(readable(s.rows.domain.ends));
    expect((Date.parse(s.rows.domain.ends) - Date.parse(NOW)) / 86_400_000).toBe(DAYS_LEFT);
    expect(TROUBLE.domain).toContain(`${DAYS_LEFT} days`);
    expect(s.rows.dns).toEqual(emptySheet().rows.dns);
    expect(s.rows.admin.recovery).toMatch(/^tom@/);
    // Nothing else may look like trouble: nobody else is unknown, points to Tom, or ends soon.
    for (const id of all.filter((x) => !isTrouble(x))) {
      const r = s.rows[id];
      expect(r.state, id).not.toBe('unknown');
      expect(`${r.holder} ${r.recovery} ${r.note}`, id).not.toMatch(/tom/i);
      if (r.ends) expect(r.ends > '2027-06-01', id).toBe(true);
      if (r.state !== 'none') expect(r.recovery, id).toMatch(/@.*\.example$/);
    }
    // The reset for the domain and the mailboxes must not depend on the domain itself.
    for (const id of ['domain', 'email', 'hosting'] as const) expect(s.rows[id].recovery).not.toContain(s.site);
    expect(known(s)).toBe(11);
  });
  it('fits the boxes and sets off no password warning', () => {
    for (const r of Object.values(afterwards(NOW).rows)) for (const f of ['holder', 'recovery', 'note'] as const) { expect(r[f].length).toBeLessThanOrEqual(LIMITS[f]); expect(looksSecret(r[f])).toBe(false); }
  });
  it('marks any three picks', () => {
    for (const a of all) for (const b of all) for (const c of all) {
      const picked = new Set<RowId>([a, b, c]);
      const m = mark(picked);
      expect(m.found.length + m.missed.length).toBe(3);
      expect([...m.found, ...m.fine].sort()).toEqual([...picked].sort());
    }
  });
  it('then asks about the two rows that somebody else has to answer', () => {
    const s = afterwards(NOW);
    expect(known(s)).toBe(10);
    expect(message(s)).toBe(`Hi, I am putting our website records in order for sunny-bakery.example. Could you tell me:
1. Who can change the DNS settings (they are at ns1.dns-host.example), and can you give me access?
2. Who has an admin login to the site, and can you make one for me with my own email?
Please do not send passwords. An invitation to my own email is best. Thank you.`);
    expect(bakery(NOW).rows.admin.state).toBe('ours');
  });
});

describe('the sheet as text', () => {
  it('has every row, and only the lines that say something', () => {
    const t = toText(afterwards(NOW), () => RECORD_LABEL, NOW);
    expect(t).toMatch(/^Who holds the keys to sunny-bakery\.example\?\n10 of 12 known on 31 December 2026\. No passwords/);
    expect(t.match(/^\d+\. /gm)).toHaveLength(12);
    expect(t).toContain(`1. Domain name: We hold it
   Who holds it: Sara, owner
   Recovery contact: sara@home-mail.example
   Ends: 20 January 2027
   Last checked: 19 December 2026
   Lookup: Registered with Example Registrar. Ends 20 January 2027. (Example record, not a real lookup)
2. DNS settings: Unknown
   Lookup: Name servers`);
    expect(t.endsWith('12. Automations and AI tools: We do not have this')).toBe(true);
    expect(t).not.toMatch(/: *$/m);
  });
  it('an empty sheet is twelve short lines, and "we do not have this" names nobody', () => {
    const s = emptySheet();
    expect(toText(s, undefined, NOW).split('\n')).toHaveLength(15);
    expect(toText(s, undefined, NOW)).toContain('the keys to our website?');
    Object.assign(s.rows.payments, { state: 'none', holder: 'Sara', note: 'We send invoices' });
    expect(toText(s, undefined, NOW)).toContain('9. Payments: We do not have this\n   Note: We send invoices');
    expect(toText(s, undefined, NOW)).not.toContain('Sara');
  });
});
