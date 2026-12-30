// A calendar file (RFC 5545). Outlook uses only the first alarm in an event
// (https://learn.microsoft.com/en-us/openspecs/exchange_standards/ms-stanoical/908dc008-2a3a-48c1-88d0-633cdc0aaeee) and Google may drop
// alarms from imported files, so every reminder is an entry of its own. It is then seen even without an alarm.
import { addDays, readable, today } from './dates.ts';
import { endsOf, type Sheet } from './sheet.ts';

export const REMIND = [30, 7];
const safe = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
/** Lines may be 75 bytes long. A longer one goes on in the next line, after a space. */
export function fold(line: string): string {
  const out: string[] = [];
  let now = '';
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 75) { out.push(now); now = ' '; size = 1; }
    now += ch; size += n;
  }
  return [...out, now].join('\r\n');
}
export interface Calendar { text: string; entries: number; /** Rows whose end date has passed. */ past: string[] }

export function calendar(s: Sheet, now = new Date()): Calendar {
  const day = today(now);
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const site = s.site.trim() || 'our website';
  const id = (site.toLowerCase().match(/[a-z0-9.-]+/g) ?? ['site']).join('-');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//rehanurrashid.com//Site Keys Sheet 1//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  const past: string[] = [];
  let entries = 0;
  for (const { key, day: end } of endsOf(s)) {
    if (end < day) { past.push(key.name); continue; }
    const r = s.rows[key.id];
    const about = safe([`${key.name} for ${site} ends on ${readable(end)}.`, r.holder && `Who holds it: ${r.holder}`, r.recovery && `Recovery contact: ${r.recovery}`, r.note && `Note: ${r.note}`].filter(Boolean).join('\n'));
    const add = (kind: string, title: string, when: string[], alarm: boolean) => {
      entries++;
      lines.push('BEGIN:VEVENT', `UID:${key.id}-${kind}-${id}@site-keys-sheet`, `DTSTAMP:${stamp}`, ...when, `SUMMARY:${safe(title)}`, `DESCRIPTION:${about}`, 'TRANSP:TRANSPARENT',
        ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe(title)}`, 'TRIGGER:PT0S', 'END:VALARM'] : []), 'END:VEVENT');
    };
    const plain = (d: string) => d.replaceAll('-', '');
    add('end', `${key.name} ends today: ${site}`, [`DTSTART;VALUE=DATE:${plain(end)}`, `DTEND;VALUE=DATE:${plain(addDays(end, 1))}`], false);
    // At nine in the morning, wherever the calendar is.
    for (const n of REMIND) { const d = addDays(end, -n); if (d >= day) add(`${n}-days`, `${key.name} ends in ${n} days: ${site}`, [`DTSTART:${plain(d)}T090000`, `DTEND:${plain(d)}T091500`], true); }
  }
  lines.push('END:VCALENDAR');
  return { text: `${lines.map(fold).join('\r\n')}\r\n`, entries, past };
}
