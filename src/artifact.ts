// The Claude artifact: find three rows in trouble on an invented sheet, or fill in your own. No lookup, no files.
import './style.css';
import './artifact.css';
import { readable, today } from './dates.ts';
import { $, copyBox, el, grow, keyIcon } from './dom.ts';
import { afterwards, bakery, FINE, isTrouble, mark, RECORD_LABEL, TROUBLE } from './example.ts';
import { message, NOTHING } from './message.ts';
import { makeRows } from './rows.ts';
import { emptySheet, KEYS, known, type RowId, type Sheet, STATE_WORDS } from './sheet.ts';
import { toText } from './text.ts';

const example = bakery();
const own = emptySheet();
let solved: Sheet | undefined;
let sheet: Sheet = own;
const picked = new Set<RowId>();

const VIEWS = ['start', 'find', 'desk'] as const;
function show(view: (typeof VIEWS)[number]) {
  for (const v of VIEWS) $(v).hidden = v !== view;
  scrollTo(0, 0);
  $(view).querySelector('h1')!.focus({ preventScroll: true });
}
const keysOf = (s: Sheet) => KEYS.map((k) => keyIcon(s.rows[k.id].state));

// ---- the example: which three rows?

function details(id: RowId) {
  const r = example.rows[id];
  const f = example.facts[id];
  const bit = (name: string, value: string) => value && el('span', { class: 'bit' }, el('span', { class: 'cap' }, name), el('span', {}, value));
  return [
    f && el('span', { class: 'said' }, el('span', { class: `tag ${f.label === 'unknown' ? 'dunno' : 'likely'}` }, RECORD_LABEL), ' ', f.text),
    el('span', { class: 'bits' }, bit('Who holds it', r.holder), bit('Password reset goes to', r.recovery), bit('Ends', r.ends && readable(r.ends)), bit('Note', r.note)),
  ];
}
function paintMarked() {
  const n = picked.size;
  $('marked').textContent = n > 3 ? `${n} rows marked. Take ${n - 3} off.` : `${n} of 3 rows marked`;
}
$('puzzle').append(...KEYS.map((k) => {
  const { state } = example.rows[k.id];
  const box = el('input', { type: 'checkbox', 'aria-labelledby': `n-${k.id}`, 'aria-describedby': `d-${k.id}`, onchange: () => { box.checked ? picked.add(k.id) : picked.delete(k.id); paintMarked(); } });
  return el('li', { id: `p-${k.id}` }, el('label', {}, box, el('span', { class: 'tick', 'aria-hidden': 'true' }), el('span', { class: 'icon' }, keyIcon(state)),
    el('span', { class: 'body', id: `d-${k.id}` }, el('span', { class: 'name' }, el('b', { id: `n-${k.id}` }, k.name), ' ', el('span', { class: 'state' }, STATE_WORDS[state])), ...details(k.id))));
}));

function check() {
  if (picked.size !== 3) { $('marked').textContent = picked.size > 3 ? `Three rows only. Take ${picked.size - 3} off.` : `Mark three rows first. You have ${picked.size}.`; return; }
  const { found, fine } = mark(picked);
  for (const k of KEYS) {
    const li = $(`p-${k.id}`);
    const bad = isTrouble(k.id);
    li.querySelector('input')!.disabled = true;
    li.className = bad ? 'trouble' : fine.includes(k.id) ? 'fine' : 'quiet';
    if (li.className !== 'quiet') li.append(el('p', { class: 'why' }, el('b', {}, bad ? (picked.has(k.id) ? 'You found it.' : 'You missed this one.') : 'Nothing wrong here.'), ' ', bad ? TROUBLE[k.id as keyof typeof TROUBLE] : FINE[k.id as keyof typeof FINE]));
  }
  $('find-h').textContent = found.length === 3 ? 'You found all three' : `You found ${['none', 'one', 'two'][found.length]} of the three`;
  $('find-lead').textContent = found.length === 3
    ? 'Two of them hide in rows that look finished. That’s why the sheet asks for a date and a reset address, not only for a name.'
    : 'The marked rows below say why. Two of the three hide in rows that look finished, so read the date and the reset address as well as the name.';
  $('bar').hidden = true;
  $('next').hidden = false;
  scrollTo(0, 0);
  $('find-h').focus({ preventScroll: true });
}

// ---- the sheet to fill in

const label = (f: { label: string }) => (sheet === own ? f.label : RECORD_LABEL);
const rows = makeRows({ sheet: () => sheet, changed: paint, label });
function paint() {
  $('known').textContent = `${known(sheet)} of ${KEYS.length} known`;
  $('keys').replaceChildren(...keysOf(sheet));
  const [ask, text] = [$<HTMLTextAreaElement>('message'), $<HTMLTextAreaElement>('text')];
  ask.value = message(sheet);
  text.value = toText(sheet, label);
  $('copy').hidden = ask.value === NOTHING;
  $('copied').textContent = $('copied-text').textContent = '';
  grow(ask);
}
function open(which: Sheet) {
  sheet = which;
  const mine = which === own;
  $('desk-h').textContent = mine ? 'Your own sheet' : 'The message for Sunny Bakery';
  $('desk-lead').textContent = mine
    ? 'Answer what you know and leave the rest on Unknown. This page can’t look anything up, so the first rows start empty too.'
    : 'Site admin is back on Unknown, because Tom gets the reset email. So the message asks about two rows. Change a row and watch the message change with it.';
  $<HTMLInputElement>('site').value = sheet.site;
  for (const k of KEYS) { rows.paintRow(k.id); rows.paintFact(k.id); }
  show('desk');
  paint();
}
const toMessage = () => { $('to-send').scrollIntoView({ block: 'start' }); $('h-ask').focus({ preventScroll: true }); };

for (const s of ['ours', 'theirs', 'unknown'] as const) $(`legend-${s}`).prepend(keyIcon(s));
$('keys-bakery').append(...keysOf(example));
$('keys-empty').append(...keysOf(own));
$('find-day').textContent = `Today is ${readable(today())}.`;
$('rows').append(...rows.items);
paintMarked();
$('see').addEventListener('click', () => show('find'));
for (const id of ['mine', 'to-mine']) $(id).addEventListener('click', () => open(own));
$('check').addEventListener('click', check);
$('to-message').addEventListener('click', () => { open((solved ??= afterwards())); toMessage(); });
$('jump').addEventListener('click', toMessage);
$('home').addEventListener('click', () => show('start'));
$('site').addEventListener('input', (e) => { sheet.site = (e.target as HTMLInputElement).value; paint(); });
$('copy').addEventListener('click', () => copyBox($<HTMLTextAreaElement>('message'), $('copied')));
$('copy-text').addEventListener('click', () => copyBox($<HTMLTextAreaElement>('text'), $('copied-text')));
addEventListener('resize', () => grow($<HTMLTextAreaElement>('message')));
