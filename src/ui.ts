import './style.css';
import './print.css';
import suffixes from './data/endings.txt?url';
import { readable, short, today } from './dates.ts';
import { $, copyBox, el, grow, keyIcon } from './dom.ts';
import { fileName, fromJson, MAX_BYTES, NOT_OURS, toCsv, toJson } from './files.ts';
import { calendar } from './ics.ts';
import { type LookedUp, lookUp } from './lookup.ts';
import { message, NOTHING } from './message.ts';
import { clean, type Endings, readEndings } from './normalise.ts';
import { makeRows } from './rows.ts';
import { emptySheet, KEYS, known, type RowId, type Sheet, STATE_WORDS, touched } from './sheet.ts';

let sheet: Sheet = emptySheet();
let dirty = false;
let turn = 0;
/** The end date that the lookup filled in, so a second lookup does not write over one you typed. */
let filled = '';
/** The domain that the facts on the sheet are about. Its title can be anything you type. */
let about = '';

// ---- the rows

const waiting = new Set<RowId>();
const rows = makeRows({ sheet: () => sheet, changed: () => { dirty = true; paintAll(); }, waiting });
const { paintRow, paintFact } = rows;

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
  grow(box);
  paintPrint();
}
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
  const asked: LookedUp[] = ['domain', 'dns', 'hosting', 'email'];
  for (const id of asked) { delete sheet.facts[id]; waiting.add(id); }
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
  if (mine === turn) $('live').textContent = `Lookup finished for ${c.shown}. ${asked.filter((r) => sheet.facts[r]?.label !== 'unknown').length} of 4 rows have a public record.`;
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
$('rows').append(...rows.items);
$('ask').addEventListener('submit', look);
$('domain').addEventListener('focus', () => { getEndings().catch(() => {}); }, { once: true });
$('skip').addEventListener('click', () => { problem(''); toPaper(); });
$('file').addEventListener('change', (e) => load(e.target as HTMLInputElement));
$('load').addEventListener('click', () => $('file').click());
$('site').addEventListener('input', (e) => { sheet.site = (e.target as HTMLInputElement).value; dirty = true; paintAll(); });
$('copy').addEventListener('click', () => copyBox($<HTMLTextAreaElement>('message'), $('copied')));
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
const fit = () => grow($<HTMLTextAreaElement>('message'));
addEventListener('resize', fit);
document.fonts.ready.then(fit);
paintEverything();
