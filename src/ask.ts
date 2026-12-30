// One careful request: a time limit, one more try, and an answer that is never an exception.
export type Get = typeof fetch;
export interface Tools { get?: Get; /** Milliseconds before the second try. */ pause?: number; /** Milliseconds for one try. */ limit?: number; tries?: number }
export type Answer = { ok: true; data: unknown } | { ok: false; why: 'not found' | 'busy' | 'no answer' | 'broken' };

export async function ask(url: string, { get = fetch, pause = 1500, limit = 6000, tries = 2 }: Tools = {}, headers: Record<string, string> = {}): Promise<Answer> {
  let last: Answer = { ok: false, why: 'no answer' };
  for (let turn = 0; turn < tries; turn++) {
    if (turn) await new Promise((r) => setTimeout(r, pause));
    try {
      const r = await get(url, { headers, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(limit) });
      if (r.status === 404) return { ok: false, why: 'not found' };
      if (r.ok) {
        try {
          return { ok: true, data: JSON.parse(await r.text()) };
        } catch {
          last = { ok: false, why: 'broken' };
          continue;
        }
      }
      last = { ok: false, why: r.status === 429 ? 'busy' : 'no answer' };
    } catch {
      // A registry that is too busy often looks like a network error in a browser.
      last = { ok: false, why: 'no answer' };
    }
  }
  return last;
}
