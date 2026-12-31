// Small helpers for building the page. Text always goes in as text, never as HTML.
import type { State } from './sheet.ts';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export type Kid = Node | string | null | undefined | false;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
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
export function keyIcon(state: State): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 32 16'); svg.setAttribute('class', `key ${state}`); svg.setAttribute('aria-hidden', 'true');
  const add = (d: string, c: string) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('class', c); svg.append(p); };
  const hole = state === 'unknown' ? '' : 'M5.3 8a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0Z';
  add(`M12.8 6.5H30V13H27V9.5H24.5V12H21.5V9.5H12.8A6 6 0 1 1 12.8 6.5Z${hole}`, 'k');
  if (state === 'none') add('M2 15 30 1', 'x');
  return svg;
}
export const grow = (box: HTMLTextAreaElement) => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; };
/** Copies a box. When the browser says no, the text is selected and the note says what to press. */
export async function copyBox(box: HTMLTextAreaElement, note: HTMLElement): Promise<void> {
  try { await navigator.clipboard.writeText(box.value); note.textContent = 'Copied.'; } catch { box.focus(); box.select(); note.textContent = 'Your browser did not allow copying. The text is selected: press Ctrl+C, or Cmd+C on a Mac.'; }
}
