// The message to send to whoever knows. Only the empty rows, and never a request for a password.
import { type RowId, type Sheet, KEYS } from './sheet.ts';

const ASK: Record<RowId, (at?: string) => string> = {
  domain: (at) => (at ? `The domain is registered with ${at}. Whose account is it in, and can it be moved to an account of ours?` : 'Which company is the domain registered with, and can it be moved to an account of ours?'),
  dns: (at) => `Who can change the DNS settings${at ? ` (they are at ${at})` : ''}, and can you give me access?`,
  hosting: (at) => (at ? `Is the site hosted with ${at}? If not, with whom? And can you add me to the account?` : 'Which company hosts the site, and can you add me to the account?'),
  admin: () => 'Who has an admin login to the site, and can you make one for me with my own email?',
  email: (at) => (at ? `Our email seems to run on ${at}. Who can add and remove mailboxes, and can you add me as an admin?` : 'Which company runs our email, and who can add and remove mailboxes?'),
  analytics: () => 'Do we have Google Analytics or something like it, and can you add me as an administrator?',
  search: () => 'Is the site in Google Search Console, and can you add me as an owner?',
  profile: () => 'Who manages our Google Business Profile, and can you add me as an owner?',
  payments: () => 'Which payment service does the site use, and in whose name is the account?',
  licences: () => 'Which plugins, themes or fonts are paid for, on whose account, and when do they renew?',
  backups: () => 'Where are the backups kept, how old is the newest one, and how do I get a copy?',
  automations: () => 'Which automations or AI tools are connected to the site or its accounts, and who set them up?',
};
export const NOTHING = 'Nothing to ask. Every row has an answer.';
export const NO_PASSWORDS = 'Please do not send passwords. An invitation to my own email is best. Thank you.';

export function message(s: Sheet): string {
  const open = KEYS.filter((k) => s.rows[k.id].state === 'unknown');
  if (!open.length) return NOTHING;
  const site = s.site.trim();
  return [`Hi, I am putting our website records in order${site ? ` for ${site}` : ''}. Could you tell me:`, ...open.map((k, i) => `${i + 1}. ${ASK[k.id](s.facts[k.id]?.short)}`), NO_PASSWORDS].join('\n');
}
