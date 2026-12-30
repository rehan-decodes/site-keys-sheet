// Writes src/data/endings.txt: domain endings with more than one part, such as co.uk.
// From the Public Suffix List, ICANN part only. Run it before each release: npm run endings
import { writeFileSync } from 'node:fs';
import { PLATFORMS } from '../src/normalise.ts';

const list = await (await fetch('https://publicsuffix.org/list/public_suffix_list.dat')).text();
const version = /VERSION: (\S+)/.exec(list)?.[1];
const [icann, rest] = list.split('===END ICANN DOMAINS===');
if (!version || !icann || !rest) throw new Error('The list has a new shape. Look at it by hand.');
const rules = (text: string) => text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
const ascii = (rule: string) => {
  const mark = /^(!|\*\.)?/.exec(rule)![0];
  return mark + new URL(`http://${rule.slice(mark.length)}`).hostname;
};
const own = new Set(rules(rest));
for (const p of Object.keys(PLATFORMS)) if (!own.has(p) && !['weebly.com', 'wordpress.com'].includes(p)) console.warn(`${p} is not in the list any more. Check src/normalise.ts.`);
const many = rules(icann).filter((r) => r.includes('.')).map(ascii);
writeFileSync('src/data/endings.txt', `# Endings with more than one part, from https://publicsuffix.org/list/ version ${version}\n# This file is under the Mozilla Public License 2.0, https://mozilla.org/MPL/2.0/\n${many.join('\n')}\n`);
console.log(`${many.length} endings, list version ${version}`);
