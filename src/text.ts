// The whole sheet as plain text, for a note or an email.
import { readable, today } from './dates.ts';
import type { Fact } from './lookup.ts';
import { KEYS, known, type Sheet, STATE_WORDS } from './sheet.ts';

export function toText(s: Sheet, label: (f: Fact) => string = (f) => f.label, now = today()): string {
  const rows = KEYS.map((k, i) => {
    const r = s.rows[k.id];
    const f = s.facts[k.id];
    const bits: Array<[string, string]> = [
      ['Who holds it', r.holder.trim()], ['Recovery contact', r.recovery.trim()], ['Ends', r.ends && readable(r.ends)],
      ['Last checked', r.checked && readable(r.checked)], ['Note', r.note.trim()], ['Lookup', f ? `${f.text} (${label(f)})` : ''],
    ];
    // "We do not have this" has nobody behind it. What was typed before stays on the sheet and out of the text.
    const shown = r.state === 'none' ? bits.slice(4) : bits;
    return [`${i + 1}. ${k.name}: ${STATE_WORDS[r.state]}`, ...shown.filter(([, v]) => v).map(([name, v]) => `   ${name}: ${v}`)].join('\n');
  });
  const site = s.site.trim();
  return [`Who holds the keys to ${site || 'our website'}?`, `${known(s)} of ${KEYS.length} known on ${readable(now)}. No passwords in this list, please.`, '', ...rows].join('\n');
}
