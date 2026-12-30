// Saving and loading. A loaded file is read field by field, so nothing unexpected gets in.
import { isDay, today } from './dates.ts';
import type { Fact } from './lookup.ts';
import { emptySheet, KEYS, LIMITS, type Sheet, STATE_WORDS, STATES } from './sheet.ts';

const FORMAT = 'site-keys-sheet';
export const NOT_OURS = 'This file is not a Site Keys Sheet.';
export const TOO_NEW = 'This file was saved by a newer version of this page. Reload the page and try again.';
export const MAX_BYTES = 200_000;
const LABELS = ['public record', 'likely', 'unknown'] as const;

export const toJson = (s: Sheet): string => `${JSON.stringify({ format: FORMAT, version: 1, saved: today(), ...s }, null, 2)}\n`;

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : null);
const words = (v: unknown, max: number) => (typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f]+/g, ' ')].slice(0, max).join('') : '');
const dayOr = (v: unknown) => (isDay(v) ? v : '');

export function fromJson(text: string): { ok: true; sheet: Sheet } | { ok: false; why: string } {
  let all: Bag | null = null;
  try { all = text.length > MAX_BYTES ? null : bag(JSON.parse(text.replace(/^\uFEFF/, ''))); } catch { /* said below */ }
  const rows = bag(all?.rows);
  if (!all || all.format !== FORMAT || !rows) return { ok: false, why: NOT_OURS };
  if (all.version !== 1) return { ok: false, why: TOO_NEW };
  const s = emptySheet(words(all.site, LIMITS.site));
  s.lookedUp = dayOr(all.lookedUp);
  const facts = bag(all.facts) ?? {};
  for (const { id } of KEYS) {
    const r = bag(Object.hasOwn(rows, id) ? rows[id] : null);
    if (r) s.rows[id] = { state: STATES.find((x) => x === r.state) ?? 'unknown', holder: words(r.holder, LIMITS.holder), recovery: words(r.recovery, LIMITS.recovery), ends: dayOr(r.ends), checked: dayOr(r.checked), note: words(r.note, LIMITS.note) };
    const f = bag(Object.hasOwn(facts, id) ? facts[id] : null);
    const label = LABELS.find((l) => l === f?.label);
    if (f && label && words(f.text, 600)) {
      const fact: Fact = { text: words(f.text, 600), label };
      if (words(f.detail, 1000)) fact.detail = words(f.detail, 1000);
      if (words(f.short, 200)) fact.short = words(f.short, 200);
      if (/^https:\/\//.test(words(f.source, 300))) fact.source = words(f.source, 300);
      s.facts[id] = fact;
    }
  }
  return { ok: true, sheet: s };
}

/** A cell that starts with = + - or @ would run as a formula in a spreadsheet. */
const cell = (v: string) => { const t = /^[=+\-@\t]/.test(v) ? `'${v}` : v; return /[",\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
export function toCsv(s: Sheet): string {
  const head = ['Key', 'Status', 'Who holds it', 'Recovery contact', 'Ends', 'Last checked', 'Note', 'Looked up', 'How sure'];
  const body = KEYS.map((k) => { const r = s.rows[k.id]; const f = s.facts[k.id]; return [k.name, STATE_WORDS[r.state], r.holder, r.recovery, r.ends, r.checked, r.note, f?.text ?? '', f?.label ?? '']; });
  return `\uFEFF${[head, ...body].map((l) => l.map(cell).join(',')).join('\r\n')}\r\n`;
}
export function fileName(s: Sheet, end: string, day = today()): string {
  const site = s.site.trim().toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}.-]+/gu, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60);
  return `site-keys-${site ? `${site}-` : ''}${day}.${end}`;
}
