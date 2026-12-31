// The twelve rows as people fill them in: a choice, five boxes, the public record and the password warning.
import { today } from './dates.ts';
import { el, keyIcon } from './dom.ts';
import type { Fact, LookedUp } from './lookup.ts';
import { type Key, KEYS, LIMITS, looksSecret, type Row, type RowId, type Sheet, type State, STATE_WORDS } from './sheet.ts';

const FIELDS = [
  { id: 'holder', name: 'Who holds it', type: 'text', hint: 'A name, never a password' },
  { id: 'recovery', name: 'Recovery contact', type: 'text', hint: 'The email or phone that gets the reset code' },
  { id: 'ends', name: 'Access or payment ends', type: 'date', hint: '' },
  { id: 'checked', name: 'Last checked', type: 'date', hint: '' },
  { id: 'note', name: 'Note', type: 'text', hint: '' },
] as const;
const ORDER: State[] = ['ours', 'theirs', 'none', 'unknown'];
const SECRET = ['holder', 'recovery', 'note'] as const;
const LABEL_CLASS: Record<Fact['label'], string> = { 'public record': 'sure', likely: 'likely', unknown: 'dunno' };
const WAITING: Record<LookedUp, string> = { domain: 'Asking the registry...', dns: 'Asking DNS...', email: 'Asking DNS...', hosting: 'Asking where the site answers...' };
interface Parts { li: HTMLLIElement; icon: HTMLElement; fact: HTMLElement; fields: HTMLElement; warn: HTMLElement; inputs: Record<(typeof FIELDS)[number]['id'], HTMLInputElement>; radios: Record<State, HTMLInputElement> }

export interface RowsNeed {
  /** The sheet on the screen now. */
  sheet: () => Sheet;
  /** Called after an answer has changed. */
  changed: () => void;
  /** Rows that a lookup has not answered yet. */
  waiting?: ReadonlySet<RowId>;
  /** What the label says, when "public record" would not be true. */
  label?: (f: Fact) => string;
}

export function makeRows({ sheet, changed, waiting = new Set(), label = (f) => f.label }: RowsNeed) {
  const parts = {} as Record<RowId, Parts>;

  function change(id: RowId, to: Partial<Row>) {
    Object.assign(sheet().rows[id], to);
    paintRow(id);
    changed();
  }

  function buildRow(k: Key): HTMLLIElement {
    const icon = el('span', { class: 'icon' });
    const fact = el('div', { class: 'fact' });
    const warn = el('div', { class: 'warn', role: 'alert' });
    const radios = {} as Parts['radios'];
    const choices = el('fieldset', { class: 'choices' }, el('legend', { class: 'sr' }, `${k.name}: who holds it?`), ...ORDER.map((s) => {
      const radio = (radios[s] = el('input', { type: 'radio', name: `state-${k.id}`, value: s, onchange: () => change(k.id, { state: s, checked: s === 'unknown' ? '' : today() }) }));
      return el('label', {}, radio, el('span', {}, STATE_WORDS[s]));
    }));
    const inputs = {} as Parts['inputs'];
    const fields = el('div', { class: 'fields' }, ...FIELDS.map((f) => {
      const id = `${k.id}-${f.id}`;
      const input = (inputs[f.id] = el('input', {
        id, type: f.type, autocomplete: 'off', placeholder: f.hint || undefined, maxlength: f.type === 'text' ? LIMITS[f.id as 'note'] : undefined, min: f.type === 'date' ? '1990-01-01' : undefined, max: f.type === 'date' ? '2199-12-31' : undefined,
        // A half-typed year gives no value yet, so an empty date only counts once the box is left.
        oninput: () => { if (f.type === 'text' || input.value) change(k.id, { [f.id]: input.value }); },
        onchange: () => change(k.id, { [f.id]: input.value }),
      }));
      return el('div', { class: `f-${f.id}` }, el('label', { for: id }, f.name), input);
    }));
    const li = el('li', { id: `row-${k.id}` }, icon, el('div', { class: 'what' }, el('h3', {}, k.name), el('p', {}, k.question), fact), choices, fields, warn);
    parts[k.id] = { li, icon, fact, fields, warn, inputs, radios };
    return li;
  }

  function paintFact(id: RowId) {
    const f = sheet().facts[id];
    const box = parts[id].fact;
    if (waiting.has(id)) return box.replaceChildren(el('p', { class: 'wait' }, WAITING[id as LookedUp]));
    if (!f) return box.replaceChildren();
    box.replaceChildren(
      el('p', {}, el('span', { class: `tag ${LABEL_CLASS[f.label]}` }, label(f)), ' ', f.text),
      ...(id === 'domain' && f.label === 'public record' ? [el('p', { class: 'small' }, 'This shows the company it is registered with, not who owns it.')] : []),
      ...(f.detail || f.source ? [el('p', { class: 'small' }, f.detail && el('span', { class: 'mono' }, f.detail), f.detail && f.source && ' ', f.source && el('a', { href: f.source, target: '_blank', rel: 'noopener' }, 'Why we say this', el('span', { class: 'sr' }, ` about ${KEYS.find((k) => k.id === id)!.name}`)))] : []),
    );
  }

  function paintRow(id: RowId) {
    const r = sheet().rows[id];
    const p = parts[id];
    p.li.className = r.state;
    p.icon.replaceChildren(keyIcon(r.state));
    p.radios[r.state].checked = true;
    p.fields.hidden = !(r.state === 'ours' || r.state === 'theirs' || r.holder || r.recovery || r.note);
    for (const f of FIELDS) if (p.inputs[f.id].value !== r[f.id]) p.inputs[f.id].value = r[f.id];
    const bad = SECRET.filter((f) => looksSecret(r[f]));
    if (!bad.length) p.warn.replaceChildren();
    else if (!p.warn.childElementCount) {
      p.warn.append(el('p', {}, 'This looks like a password or a key. Keep those in a password manager. Write down who holds it instead.'), el('button', {
        type: 'button', class: 'plain', onclick: () => {
          const now = SECRET.filter((f) => looksSecret(sheet().rows[id][f]));
          change(id, Object.fromEntries(now.map((f) => [f, ''])));
          p.inputs[now[0] ?? 'note'].focus();
        },
      }, 'Clear it'));
    }
  }

  return { items: KEYS.map(buildRow), paintRow, paintFact };
}
