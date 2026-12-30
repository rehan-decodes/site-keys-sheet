import { readFileSync } from 'node:fs';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clean, readEndings } from '../src/normalise.ts';

const endings = readEndings(readFileSync(new URL('../src/data/endings.txt', import.meta.url), 'utf8'));
const domain = (t: string) => { const c = clean(t, endings); return c.ok ? c.domain : `no: ${c.why}`; };

describe('from what was typed to the domain', () => {
  it.each([
    ['https://www.a.co.uk/page', 'a.co.uk'],
    ['WWW.Sunny-Bakery.COM', 'sunny-bakery.com'],
    ['  sunny-bakery.com  ', 'sunny-bakery.com'],
    ['sara@sunny-bakery.com', 'sunny-bakery.com'],
    ['mailto:sara@sunny-bakery.com', 'sunny-bakery.com'],
    ['http://user@shop.sunny-bakery.com:8080/a?b=c#d', 'sunny-bakery.com'],
    ['sunny-bakery.com.', 'sunny-bakery.com'],
    ['sunny-bakery.com, ', 'sunny-bakery.com'],
    ['blog.shop.sunny-bakery.com.au', 'sunny-bakery.com.au'],
    ['bäckerei-müller.de', 'xn--bckerei-mller-bfb28a.de'],
    ['BÄCKEREI-MÜLLER.DE', 'xn--bckerei-mller-bfb28a.de'],
    ['www.ck', 'www.ck'],
    ['shop.example.ck', 'shop.example.ck'],
    [`${'a'.repeat(63)}.com`, `${'a'.repeat(63)}.com`],
    ['github.io', 'github.io'],
    ['www.wordpress.com', 'wordpress.com'],
  ])('%s', (typed, want) => expect(domain(typed)).toBe(want));

  it('keeps the subdomain that was typed', () => expect(clean('https://shop.a.co.uk/x', endings)).toEqual({ ok: true, host: 'shop.a.co.uk', domain: 'a.co.uk', shown: 'a.co.uk' }));

  it('shows accents to people', () => {
    expect(clean('https://www.BÄCKEREI-Müller.de/über', endings)).toMatchObject({ domain: 'xn--bckerei-mller-bfb28a.de', shown: 'bäckerei-müller.de' });
    expect(clean('sara@bäckerei.co.uk', endings)).toMatchObject({ shown: 'bäckerei.co.uk' });
  });

  it.each([
    ['', 'Type your website address'],
    ['   ', 'Type your website address'],
    ['localhost', 'Add the ending, such as example.com'],
    ['bakery', 'Add the ending, such as bakery.com'],
    ['192.168.1.1', 'number address'],
    ['[::1]', 'number address'],
    ['http://3232235777/', 'number address'],
    [`${'a'.repeat(64)}.com`, 'not a name a domain can have'],
    ['co.uk', 'is an ending'],
    ['-bad-.com', 'not a name'],
    ['two words.com', 'does not look like'],
    ['https://', 'does not look like'],
    ['sunny.myshopify.com', 'lent out by Shopify'],
    ['me.github.io', 'lent out by GitHub Pages'],
  ])('says why not: %s', (typed, why) => expect(domain(typed)).toContain(why));

  it('never throws, and an answer cleans to itself', async () => {
    await fc.assert(fc.property(fc.oneof(fc.string(), fc.webUrl(), fc.domain(), fc.emailAddress()), (t) => {
      const c = clean(t, endings);
      if (c.ok) { expect(c.host === c.domain || c.host.endsWith(`.${c.domain}`)).toBe(true); expect(clean(c.domain, endings)).toEqual({ ok: true, host: c.domain, domain: c.domain, shown: c.domain }); }
      else expect(c.why.length).toBeGreaterThan(10);
    }), { numRuns: 3000 });
  });
});
