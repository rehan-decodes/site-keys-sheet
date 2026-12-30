import * as fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';
import { domainFact } from '../src/lookup.ts';
import { forget, register } from '../src/rdap.ts';
import { company, fast, LIST, list, pretend, record } from './helpers.ts';

const AT = 'https://registry.example/rdap/domain/sunny-bakery.com';
const own = 'https://registrar.example/rdap/domain/SUNNY-BAKERY.COM';
const link = { links: [{ rel: 'self', href: AT }, { rel: 'related', type: 'application/rdap+json', href: own }] };
const ask = (pages: Record<string, unknown>, name = 'sunny-bakery.com') => { const net = pretend({ [LIST]: list, ...pages }); return register(name, fast(net)).then((r) => ({ r, asked: net.asked, text: domainFact(r, '2026-12-30') })); };
beforeEach(forget);

describe('the public register', () => {
  it('found', async () => {
    const { r, text, asked } = await ask({ [AT]: record() });
    expect(r).toEqual({ state: 'found', registrars: ['Example Registrar'], expires: '2031-09-14' });
    expect(text).toMatchObject({ label: 'public record', text: 'Registered with Example Registrar. Ends 14 September 2031.' });
    expect(asked).toEqual([LIST, AT]);
  });
  it('an ending with no public lookup is not even asked', async () => {
    const { r, text, asked } = await ask({}, 'sunny-bakery.io');
    expect(r).toEqual({ state: 'no lookup' });
    expect(text).toEqual({ label: 'unknown', text: 'This ending has no public lookup. Look at your last domain invoice.' });
    expect(asked).toEqual([LIST]);
  });
  it.each([[404, 'not found', 'Check the spelling'], [429, 'busy', 'registry is busy'], [500, 'no answer', 'did not answer. Your sheet still works'], ['down', 'no answer', 'did not answer'], ['nonsense', 'broken', 'cannot read'], [[], 'broken', 'cannot read'], [{ errorCode: 1 }, 'broken', 'cannot read'], [null, 'broken', 'cannot read']])('%s gives a clear state', async (reply, state, words) => {
    const { r, text } = await ask({ [AT]: Array.isArray(reply) ? [reply] : reply });
    expect(r).toEqual({ state });
    expect(text.label).toBe('unknown');
    expect(text.text).toContain(words);
  });
  it('tries a busy registry once more', async () => {
    const { r, asked } = await ask({ [AT]: [429, record()] });
    expect(r.state).toBe('found');
    expect(asked.filter((u) => u === AT)).toHaveLength(2);
  });
  it('gives up on a registry that hangs', async () => {
    const hang = ((_: string, i: RequestInit) => new Promise((_ok, no) => i.signal!.addEventListener('abort', () => no(i.signal!.reason)))) as never;
    expect(await register('sunny-bakery.com', { get: hang, pause: 0, limit: 30 })).toEqual({ state: 'no answer' });
  });
  it('goes through rdap.org only when the list is out of reach, and asks for the list again next time', async () => {
    const net = pretend({ [LIST]: 'down', 'https://rdap.org/domain/sunny-bakery.com': record() });
    expect((await register('sunny-bakery.com', fast(net))).state).toBe('found');
    await register('sunny-bakery.com', fast(net));
    expect(net.asked.filter((u) => u === LIST)).toHaveLength(4);
  });
  it('names two registrars when the answer has two', async () => {
    const { text } = await ask({ [AT]: record({ entities: [company('registrar', 'One Ltd.'), company('registrar', 'Two Inc'), company('registrar', 'One Ltd.')] }) });
    expect(text.text).toContain('Registered with One Ltd. and Two Inc. Ends');
  });
  it('says so when no company or no date is in the record', async () => {
    const { text } = await ask({ 'https://br.example/domain/padaria.com.br': record({ entities: [company('registrant', 'Somebody')], events: [] }) }, 'padaria.com.br');
    expect(text.text).toBe('The public record does not name the company it is registered with. The record shows no end date. Look at your last domain invoice.');
  });
  it('an end date in the past', async () => {
    const { text } = await ask({ [AT]: record({ events: [{ eventAction: 'expiration', eventDate: '2026-12-01T00:00:00Z' }], status: ['redemption period'] }) });
    expect(text.text).toContain('Ended on 1 December 2026. Check today that it was renewed.');
    expect(text.text).toContain('about to be lost');
  });
  it('trusts the date of the company you pay, when the registry added a year by itself', async () => {
    const { r, text } = await ask({ [AT]: record(link), [own]: record({ entities: [company('reseller', 'Corner Web Shop')], events: [{ eventAction: 'registrar expiration', eventDate: '2030-09-14T10:00:00Z' }] }) });
    expect(r).toMatchObject({ expires: '2030-09-14', otherDate: '2031-09-14', reseller: 'Corner Web Shop' });
    expect(text.text).toContain('Sold through Corner Web Shop. Ends 14 September 2030. The registry shows 14 September 2031');
  });
  it('a registrar that does not answer changes nothing', async () => {
    for (const bad of ['down', 429, 'nonsense']) { forget(); expect((await ask({ [AT]: record(link), [own]: bad })).r).toEqual({ state: 'found', registrars: ['Example Registrar'], expires: '2031-09-14' }); }
  });
  it('a one-day difference from time zones is not a difference', async () => {
    const { r } = await ask({ [AT]: record(link), [own]: record({ events: [{ eventAction: 'registrar expiration', eventDate: '2031-09-15T02:00:00Z' }] }) });
    expect(r).toMatchObject({ expires: '2031-09-14' });
    expect(r).not.toHaveProperty('otherDate');
  });
  it('never throws on a strange record, and never says owner', async () => {
    await fc.assert(fc.asyncProperty(fc.record({ entities: fc.jsonValue(), events: fc.jsonValue(), links: fc.jsonValue(), status: fc.jsonValue() }), async (odd) => {
      const { r, text } = await ask({ [AT]: { objectClassName: 'domain', ...odd } });
      expect(r.state).toBe('found');
      expect(text.text).not.toMatch(/owner|undefined|NaN/i);
    }), { numRuns: 300 });
  });
});
