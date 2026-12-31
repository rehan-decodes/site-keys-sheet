// The invented bakery in the Claude artifact: a filled sheet with three rows in trouble. Every name and record is made up.
import { addDays, readable, today } from './dates.ts';
import { emptySheet, KEYS, type Row, type RowId, type Sheet } from './sheet.ts';

export const SITE = 'sunny-bakery.example';
export const RECORD_LABEL = 'Example record, not a real lookup';
export const DAYS_LEFT = 20;

/** Dates are counted from the day the page is opened, so the example never goes stale. */
export function bakery(now = today()): Sheet {
  const home = 'sara@home-mail.example';
  const shop = `sara@${SITE}`;
  const ends = addDays(now, DAYS_LEFT);
  const rows: Partial<Record<RowId, Partial<Row>>> = {
    domain: { state: 'ours', holder: 'Sara, owner', recovery: home, ends },
    hosting: { state: 'ours', holder: 'Sara, owner', recovery: home, ends: addDays(now, 244), note: 'Example Host. The bill comes to Sara.' },
    admin: { state: 'ours', holder: 'Sara, owner', recovery: 'tom@old-mail.example' },
    email: { state: 'ours', holder: 'Sara, owner', recovery: home },
    analytics: { state: 'ours', holder: 'Lena, shop manager', recovery: `lena@${SITE}` },
    search: { state: 'ours', holder: 'Sara, owner', recovery: shop },
    profile: { state: 'ours', holder: 'Lena, shop manager', recovery: `lena@${SITE}` },
    payments: { state: 'theirs', holder: 'Nadia, bookkeeper', recovery: 'nadia@books.example', note: 'Nadia works with us every month.' },
    licences: { state: 'ours', holder: 'Sara, owner', recovery: shop, ends: addDays(now, 187) },
    backups: { state: 'ours', holder: 'Sara, owner', recovery: shop, note: 'Every night at the host. A copy on her laptop each month.' },
    automations: { state: 'none' },
  };
  const s = emptySheet(SITE);
  s.lookedUp = now;
  s.facts = {
    domain: { text: `Registered with Example Registrar. Ends ${readable(ends)}.`, label: 'public record', short: 'Example Registrar' },
    dns: { text: 'Name servers: ns1.dns-host.example, ns2.dns-host.example', label: 'public record', short: 'ns1.dns-host.example' },
    hosting: { text: 'Hidden behind Cloudflare. Ask who the real host is.', label: 'unknown' },
    email: { text: 'Google Workspace.', label: 'likely', short: 'Google Workspace' },
  };
  const checked = addDays(now, -12);
  for (const { id } of KEYS) if (rows[id]) Object.assign(s.rows[id], { checked }, rows[id]);
  return s;
}

/** The three rows to find, and what each one means. */
export const TROUBLE = {
  domain: `The sheet looks fine until you read the date: it ends in ${DAYS_LEFT} days. Sara can log in, so she renews it today and turns on automatic renewal. If a domain runs out, the website and its email can stop.`,
  dns: 'Nobody has said who can log in here. Without this login nobody can move the site to another host or repair the email settings.',
  admin: 'Sara has the login, but the reset email goes to Tom, who left. The day she forgets her password, she is locked out of her own site.',
} as const satisfies Partial<Record<RowId, string>>;
export type TroubleId = keyof typeof TROUBLE;
export const isTrouble = (id: RowId): id is TroubleId => id in TROUBLE;

/** What to say when somebody marks a row that is in order. */
export const FINE: Record<Exclude<RowId, TroubleId>, string> = {
  hosting: 'The lookup could not name the host, but Sara can: she has the login and pays the bill.',
  email: 'Sara can add and remove mailboxes, and the reset goes to an address outside the bakery’s own domain. If the domain fails, she still gets it.',
  analytics: 'Lena still works there, and the reset goes to her.',
  search: 'Sara is set as an owner herself.',
  profile: 'Lena still works there, and the reset goes to her.',
  payments: 'Someone else may hold a key, as long as they still work with you and the sheet says who it is.',
  licences: 'The date is months away, and it’s Sara’s own account.',
  backups: 'There are two copies in two places, and Sara can get at both.',
  automations: 'They have none, and the sheet says so.',
};

export interface Marks { found: TroubleId[]; missed: TroubleId[]; fine: RowId[] }
export function mark(picked: ReadonlySet<RowId>): Marks {
  const all = KEYS.map((k) => k.id);
  return {
    found: all.filter(isTrouble).filter((id) => picked.has(id)),
    missed: all.filter(isTrouble).filter((id) => !picked.has(id)),
    fine: all.filter((id) => picked.has(id) && !isTrouble(id)),
  };
}

/** The bakery once the trouble is known. A login whose reset goes to somebody who left is not a key you hold, so it has to be asked about. */
export function afterwards(now = today()): Sheet {
  const s = bakery(now);
  Object.assign(s.rows.admin, { state: 'unknown', checked: '', note: 'The reset email still goes to Tom.' } satisfies Partial<Row>);
  return s;
}
