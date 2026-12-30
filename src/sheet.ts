// The sheet: twelve keys, and what somebody has answered about each one.
import { isDay } from './dates.ts';
import type { Fact, LookedUp } from './lookup.ts';

export const STATES = ['unknown', 'ours', 'theirs', 'none'] as const;
export type State = (typeof STATES)[number];
export const STATE_WORDS: Record<State, string> = { unknown: 'Unknown', ours: 'We hold it', theirs: 'Someone else holds it', none: 'We do not have this' };

export interface Row { state: State; holder: string; recovery: string; /** A day, or empty. */ ends: string; checked: string; note: string }
export const LIMITS = { holder: 60, recovery: 60, note: 90, site: 90 } as const;

export interface Key { id: RowId; name: string; question: string }
export type RowId = LookedUp | 'admin' | 'analytics' | 'search' | 'profile' | 'payments' | 'licences' | 'backups' | 'automations';
export const KEYS: Key[] = [
  { id: 'domain', name: 'Domain name', question: 'Who can log in where the domain is registered?' },
  { id: 'dns', name: 'DNS settings', question: 'Who can change where the domain points?' },
  { id: 'hosting', name: 'Hosting', question: 'Who can log in to the hosting account?' },
  { id: 'admin', name: 'Site admin', question: 'Who has a full admin login to the site itself?' },
  { id: 'email', name: 'Email', question: 'Who can add and remove mailboxes?' },
  { id: 'analytics', name: 'Visitor statistics', question: 'Who can add people to Google Analytics, or the tool you use?' },
  { id: 'search', name: 'Google Search Console', question: 'Who is set as an owner there?' },
  { id: 'profile', name: 'Google Business Profile', question: 'Who manages the listing on Google Maps?' },
  { id: 'payments', name: 'Payments', question: 'Who controls the account that customers pay into?' },
  { id: 'licences', name: 'Paid plugins, themes and fonts', question: 'Whose account and card are the licences on?' },
  { id: 'backups', name: 'Backups', question: 'Who can get a backup, and where is it kept?' },
  { id: 'automations', name: 'Automations and AI tools', question: 'Which tools can act inside the site or its accounts, and who set them up?' },
];

export interface Sheet { site: string; /** The day of the lookup, or empty. */ lookedUp: string; facts: Partial<Record<RowId, Fact>>; rows: Record<RowId, Row> }
export const emptyRow = (): Row => ({ state: 'unknown', holder: '', recovery: '', ends: '', checked: '', note: '' });
export const emptySheet = (site = ''): Sheet => ({ site, lookedUp: '', facts: {}, rows: Object.fromEntries(KEYS.map((k) => [k.id, emptyRow()])) as Record<RowId, Row> });

/** An answer is an answer, also "we do not have this". A public record alone is not: it names a company, not a person. */
export const known = (s: Sheet) => KEYS.filter((k) => s.rows[k.id].state !== 'unknown').length;
/** Whether a person has typed or chosen anything that would be lost. An end date that came from the lookup does not count. */
export const touched = (s: Sheet) => KEYS.some((k) => { const r = s.rows[k.id]; return r.state !== 'unknown' || !!(r.holder || r.recovery || r.note || r.checked); });
export const endsOf = (s: Sheet) => KEYS.flatMap((k) => { const r = s.rows[k.id]; return r.state !== 'none' && isDay(r.ends) ? [{ key: k, day: r.ends }] : []; });

const SHAPES = [
  /-----BEGIN/,
  /\b(sk|rk|pk)[-_](live|test|proj|ant|or)[-_]\w{6,}/i,
  /\bsk-[\w-]{16,}/,
  /\b(gh[pousr]_|github_pat_|glpat-|xox[abeprs]-|shp(at|ss|ca|pa)_|npm_|hf_|ya29\.|whsec_|dop_v1_)[\w-]{8,}/,
  /\bAKIA[0-9A-Z]{12,}/,
  /\bAIza[\w-]{20,}/,
  /\bSG\.[\w-]{10,}\./,
  /\beyJ[\w-]{8,}\.[\w-]{8,}/,
  /\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}\b/,
  /\/\/[^\s/:@]+:[^\s/@]+@/,
];
// "Password: ask Sara" and "the password is with Sara" are fine. "Password: crumble" is not.
const TOLD = /\b(?:pass(?:word|code|phrase)?|passwort|contraseña|pwd|pw|pin|secret|api[ _-]?key|token)s?\b\s*(?:is\b|=|:)\s*(?!(?:with|in|at|on|by|from|ask|held|kept|stored|saved|known|not|lost|unknown|changed|reset|the|a|an|see|shared|only|sent|written|no|none|yes|to|safe|still|old|new|same|being|up|due)\b)\S{3,}/i;
const APP_PASSWORD = /\b(?:[A-Za-z0-9]{4} ){5}[A-Za-z0-9]{4}\b/;

/** A careful guess, used only to warn. */
export function looksSecret(text: string): boolean {
  if (SHAPES.some((s) => s.test(text)) || TOLD.test(text)) return true;
  const app = APP_PASSWORD.exec(text)?.[0];
  if (app && /\d/.test(app) && /[a-z]/.test(app) && /[A-Z]/.test(app)) return true;
  return text.split(/\s+/).some((raw) => {
    const t = raw.replace(/^[("'[]+|[)"'\],.;:]+$/g, '');
    if (/^https?:\/\//i.test(t) || /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(t)) return false;
    const [low, up, digit, sign] = [/[a-z]/, /[A-Z]/, /\d/, /[!@#$%^&*?~+=_|<>\\]/].map((c) => c.test(t));
    if (sign && digit && ((low && up && t.length >= 6) || ((low || up) && t.length >= 8))) return true;
    if (sign && low && up && t.length >= 10) return true;
    if (/^[0-9a-f]{32,}$/i.test(t) && digit && (low || up)) return true;
    return !!(low && up && digit) && t.length >= 14 && /^[\w-]+$/.test(t);
  });
}
