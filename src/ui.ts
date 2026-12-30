import './style.css';
import suffixes from './data/endings.txt?url';
import { readable, short, today } from './dates.ts';
import { fileName, fromJson, MAX_BYTES, NOT_OURS, toCsv, toJson } from './files.ts';
import { calendar } from './ics.ts';
import { type Fact, type LookedUp, lookUp } from './lookup.ts';
import { message, NOTHING } from './message.ts';
import { clean, type Endings, readEndings } from './normalise.ts';
import { emptySheet, type Key, KEYS, known, LIMITS, looksSecret, type Row, type RowId, type Sheet, type State, STATE_WORDS, touched } from './sheet.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type Kid = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v as EventListener);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v !== undefined) n.setAttribute(k, String(v));
  }
  n.append(...kids.filter((x): x is Node | string => !!x));
  return n;
}
const SVG = 'http://www.w3.org/2000/svg';
/** Full: we hold it. Outline: someone else does. Dotted: unknown. Struck out: we do not have this. */
function keyIcon(state: State): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 32 16'); svg.setAttribute('class', `key ${state}`); svg.setAttribute('aria-hidden', 'true');
  const add = (d: string, c: string) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('class', c); svg.append(p); };
  const hole = state === 'unknown' ? '' : 'M5.3 8a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0Z';
  add(`M12.8 6.5H30V13H27V9.5H24.5V12H21.5V9.5H12.8A6 6 0 1 1 12.8 6.5Z${hole}`, 'k');
  if (state === 'none') add('M2 15 30 1', 'x');
  return svg;
}

let sheet: Sheet = emptySheet();
let dirty = false;
let turn = 0;
/** The end date that the lookup filled in, so a second lookup does not write over one you typed. */
let filled = '';
/** The domain that the facts on the sheet are about. Its title can be anything you type. */
let about = '';

// ---- the rows

const FIELDS = [
  { id: 'holder', name: 'Who holds it', type: 'text', hint: 'A name, never a password' },
  { id: 'recovery', name: 'Recovery contact', type: 'text', hint: 'The email or phone that gets the reset code' },
  { id: 'ends', name: 'Access or payment ends', type: 'date', hint: '' },
  { id: 'checked', name: 'Last checked', type: 'date', hint: '' },
  { id: 'note', name: 'Note', type: 'text', hint: '' },
] as const;
const ORDER: State[] = ['ours', 'theirs', 'none', 'unknown'];
interface Parts { li: HTMLLIElement; icon: HTMLElement; fact: HTMLElement; fields: HTMLElement; warn: HTMLElement; inputs: Record<(typeof FIELDS)[number]['id'], HTMLInputElement>; radios: Record<State, HTMLInputElement> }
const parts = {} as Record<RowId, Parts>;

function change(id: RowId, to: Partial<Row>) {
  Object.assign(sheet.rows[id], to);
  dirty = true;
  paintRow(id);
  paintAll();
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

const LABEL_CLASS: Record<Fact['label'], string> = { 'public record': 'sure', likely: 'likely', unknown: 'dunno' };
const WAITING: Record<LookedUp, string> = { domain: 'Asking the registry...', dns: 'Asking DNS...', email: 'Asking DNS...', hosting: 'Asking where the site answers...' };
const waiting = new Set<RowId>();

function paintFact(id: RowId) {
  const f = sheet.facts[id];
  const box = parts[id].fact;
  if (waiting.has(id)) return box.replaceChildren(el('p', { class: 'wait' }, WAITING[id as LookedUp]));
  if (!f) return box.replaceChildren();
  box.replaceChildren(
    el('p', {}, el('span', { class: `tag ${LABEL_CLASS[f.label]}` }, f.label), ' ', f.text),
    ...(id === 'domain' && f.label === 'public record' ? [el('p', { class: 'small' }, 'This shows the company it is registered with, not who owns it.')] : []),
    ...(f.detail || f.source ? [el('p', { class: 'small' }, f.detail && el('span', { class: 'mono' }, f.detail), f.detail && f.source && ' ', f.source && el('a', { href: f.source, target: '_blank', rel: 'noopener' }, 'Why we say this', el('span', { class: 'sr' }, ` about ${KEYS.find((k) => k.id === id)!.name}`)))] : []),
  );
}
const SECRET = ['holder', 'recovery', 'note'] as const;
function paintRow(id: RowId) {
  const r = sheet.rows[id];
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
        const now = SECRET.filter((f) => looksSecret(sheet.rows[id][f]));
        change(id, Object.fromEntries(now.map((f) => [f, ''])));
        p.inputs[now[0] ?? 'note'].focus();
      },
    }, 'Clear it'));
  }
}
function paintAll() {
  const n = known(sheet);
  $('known').textContent = `${n} of 12 known`;
  $('keys').replaceChildren(...KEYS.map((k) => keyIcon(sheet.rows[k.id].state)));
  if ($<HTMLInputElement>('site').value !== sheet.site) $<HTMLInputElement>('site').value = sheet.site;
  const box = $<HTMLTextAreaElement>('message');
  box.value = message(sheet);
  $<HTMLButtonElement>('copy').hidden = box.value === NOTHING;
  $('copied').textContent = '';
  $('kept').textContent = '';
  grow();
  paintPrint();
}
const grow = () => { const b = $<HTMLTextAreaElement>('message'); b.style.height = 'auto'; b.style.height = `${b.scrollHeight + 2}px`; };
function paintEverything() {
  for (const k of KEYS) { paintRow(k.id); paintFact(k.id); }
  paintAll();
}

// ---- the printed page: one sheet of paper, black only, with room to write by hand

const DENSE = 1500;
function paintPrint() {
  const line = () => el('span', { class: 'blank' });
  const day = (d: string) => (d ? short(d) : line());
  // A very full sheet gets smaller letters, so it still fits on one page.
  const letters = KEYS.reduce((n, k) => { const r = sheet.rows[k.id]; return n + r.holder.length + r.recovery.length + r.note.length + (sheet.facts[k.id]?.text.length ?? 0); }, 0);
  $('sheet-print').className = letters > DENSE ? 'dense' : '';
  $('sheet-print').replaceChildren(
    el('h1', {}, 'Who holds the keys to ', sheet.site.trim() || line(), '?'),
    el('p', { class: 'sub' }, `${known(sheet)} of 12 known. Printed ${readable(today())}.${sheet.lookedUp ? ` Public records read on ${readable(sheet.lookedUp)}.` : ''} No passwords on this page, please.`),
    el('table', {},
      el('thead', {}, el('tr', {}, ...['Key', 'Who holds it', 'Recovery contact', 'Ends', 'Last checked'].map((t) => el('th', {}, t)))),
      ...KEYS.map((k) => {
        const r = sheet.rows[k.id];
        const f = sheet.facts[k.id];
        const gone = r.state === 'none';
        const under = [f && `${f.text} (${f.label})`, r.note && `Note: ${r.note}`].filter(Boolean).join(' ');
        return el('tbody', {},
          el('tr', {}, el('td', {}, el('b', {}, k.name), el('span', { class: 'st' }, keyIcon(r.state), STATE_WORDS[r.state])), ...(gone ? [el('td', { colspan: 4 })] : [el('td', {}, r.holder || line()), el('td', {}, r.recovery || line()), el('td', {}, day(r.ends)), el('td', {}, day(r.checked))])),
          under && el('tr', { class: 'under' }, el('td', { colspan: 5 }, under)));
      })),
    el('p', { class: 'sub' }, 'A public record names the company a domain is registered with, not the person behind it. "Likely" is worked out from public records and can be wrong.'),
  );
}

// ---- looking up

let endings: Promise<Endings> | undefined;
const getEndings = () => (endings ??= fetch(suffixes).then((r) => { if (!r.ok) throw new Error(); return r.text(); }).then(readEndings).catch((e) => { endings = undefined; throw e; }));
const problem = (t: string) => { $('problem').textContent = t; $('domain').toggleAttribute('aria-invalid', !!t); };

function sure(text: string, go: string): Promise<boolean> {
  $('sure-text').textContent = text;
  $('sure-go').textContent = go;
  const d = $<HTMLDialogElement>('sure');
  d.returnValue = 'stay';
  d.showModal();
  return new Promise((r) => d.addEventListener('close', () => r(d.returnValue === 'go'), { once: true }));
}
const toPaper = () => { $('paper').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); $('paper').focus({ preventScroll: true }); };

async function look(e: Event) {
  e.preventDefault();
  problem('');
  let all: Endings;
  try { all = await getEndings(); } catch { return problem('The page could not load its list of domain endings. Check your connection and try again.'); }
  const c = clean($<HTMLInputElement>('domain').value, all);
  if (!c.ok) { problem(c.why); $('domain').focus(); return; }
  if (about && about !== c.shown && touched(sheet) && !(await sure(`Your answers are for ${about}. Start an empty sheet for ${c.shown}?`, 'Start a new sheet'))) return;
  // Only now, so that a mistyped address does not stop the lookup that is still running.
  const mine = ++turn;
  if (about && about !== c.shown) { sheet = emptySheet(); filled = ''; dirty = false; }
  about = c.shown;
  sheet.site ||= c.shown;
  sheet.lookedUp = today();
  const rows: LookedUp[] = ['domain', 'dns', 'hosting', 'email'];
  for (const id of rows) { delete sheet.facts[id]; waiting.add(id); }
  paintEverything();
  $('live').textContent = `Looking up ${c.shown}.`;
  toPaper();
  await lookUp(c.host, c.domain, (id, fact, ends) => {
    if (mine !== turn) return;
    waiting.delete(id);
    sheet.facts[id] = fact;
    const r = sheet.rows[id];
    if (ends && (!r.ends || r.ends === filled)) { r.ends = ends; filled = ends; }
    paintFact(id); paintRow(id); paintAll();
  });
  if (mine === turn) $('live').textContent = `Lookup finished for ${c.shown}. ${rows.filter((r) => sheet.facts[r]?.label !== 'unknown').length} of 4 rows have a public record.`;
}

async function load(input: HTMLInputElement) {
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  problem('');
  const r = f.size > MAX_BYTES * 4 ? ({ ok: false, why: NOT_OURS } as const) : fromJson(await f.text());
  if (!r.ok) return problem(r.why);
  if (dirty && touched(sheet) && !(await sure('Loading this file replaces the answers you have typed.', 'Load the file'))) return;
  turn++; waiting.clear();
  sheet = r.sheet; filled = ''; dirty = false; about = sheet.lookedUp ? sheet.site : '';
  $<HTMLInputElement>('domain').value = sheet.site;
  paintEverything();
  $('live').textContent = `Sheet loaded. ${known(sheet)} of 12 known.`;
  toPaper();
}

// ---- keeping it

const kept = (t: string) => { $('kept').textContent = t; };
function download(text: string, end: string, type: string): string {
  const name = fileName(sheet, end);
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

for (const s of ['ours', 'theirs', 'unknown'] as const) $(`legend-${s}`).prepend(keyIcon(s));
$('rows').append(...KEYS.map(buildRow));
$('ask').addEventListener('submit', look);
$('domain').addEventListener('focus', () => { getEndings().catch(() => {}); }, { once: true });
$('skip').addEventListener('click', () => { problem(''); toPaper(); });
$('file').addEventListener('change', (e) => load(e.target as HTMLInputElement));
$('load').addEventListener('click', () => $('file').click());
$('site').addEventListener('input', (e) => { sheet.site = (e.target as HTMLInputElement).value; dirty = true; paintAll(); });
$('copy').addEventListener('click', async () => {
  const box = $<HTMLTextAreaElement>('message');
  try { await navigator.clipboard.writeText(box.value); $('copied').textContent = 'Copied.'; } catch { box.focus(); box.select(); $('copied').textContent = 'Your browser did not allow copying. The text is selected: press Ctrl+C, or Cmd+C on a Mac.'; }
});
$('print').addEventListener('click', () => window.print());
$('save').addEventListener('click', () => { const n = download(toJson(sheet), 'json', 'application/json'); dirty = false; kept(`Saved as ${n}.`); });
$('csv').addEventListener('click', () => kept(`Saved as ${download(toCsv(sheet), 'csv', 'text/csv')}.`));
$('ics').addEventListener('click', () => {
  const c = calendar(sheet);
  const past = c.past.length ? ` Left out, because the date has passed: ${c.past.join(', ')}.` : '';
  if (!c.entries) return kept(past ? `Nothing to add.${past}` : 'No end date on the sheet yet. Add one to a row first.');
  kept(`Saved as ${download(c.text, 'ics', 'text/calendar')}. Open it to add ${c.entries} ${c.entries === 1 ? 'entry' : 'entries'} to your calendar, with reminders 30 and 7 days before.${past}`);
});
addEventListener('beforeunload', (e) => { if (dirty && touched(sheet)) e.preventDefault(); });
addEventListener('resize', grow);
document.fonts.ready.then(grow);
paintEverything();
