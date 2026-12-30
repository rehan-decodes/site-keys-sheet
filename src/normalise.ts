// From whatever was typed or pasted to the domain that somebody pays for.

export type Clean =
  | { ok: true; /** What was typed, without the extras. */ host: string; /** The part that is registered. */ domain: string; /** The domain with its accents, for people to read. */ shown: string }
  | { ok: false; why: string };

/** Addresses that a site builder lends out. All but Weebly and WordPress.com are on the Public Suffix List. */
export const PLATFORMS: Record<string, string> = {
  'myshopify.com': 'Shopify', 'wixsite.com': 'Wix', 'wixstudio.com': 'Wix', 'weebly.com': 'Weebly', 'webflow.io': 'Webflow', 'wordpress.com': 'WordPress.com',
  'blogspot.com': 'Blogger', 'github.io': 'GitHub Pages', 'netlify.app': 'Netlify', 'vercel.app': 'Vercel', 'pages.dev': 'Cloudflare Pages', 'web.app': 'Firebase',
};

export type Endings = ReadonlySet<string>;
export const readEndings = (text: string): Endings => new Set(text.split(/\r?\n/).filter((l) => l && !l.startsWith('#')));

/** How many labels the ending has: 1 for com, 2 for co.uk. */
function endingLength(labels: string[], endings: Endings): number {
  let best = 1;
  for (let i = 0; i < labels.length; i++) {
    const rest = labels.slice(i);
    if (endings.has(`!${rest.join('.')}`)) return rest.length - 1;
    if (rest.length > best && (endings.has(rest.join('.')) || endings.has(['*', ...rest.slice(1)].join('.')))) best = rest.length;
  }
  return best;
}

export function clean(typed: string, endings: Endings): Clean {
  const no = (why: string): Clean => ({ ok: false, why });
  const text = typed.trim().replace(/^mailto:/i, '').replace(/[\s,;]+$/, '');
  if (!text) return no('Type your website address, such as example.com.');
  let host: string;
  try {
    // The browser does the hard part: upper case, accents, paths, ports, and the name in an email address.
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`).hostname.replace(/\.$/, '');
  } catch {
    return no('This does not look like a website address. Try something like example.com.');
  }
  if (host.startsWith('[') || /^\d+(\.\d+){3}$/.test(host)) return no('This is a number address, not a domain. Type the name people use for the site.');
  const labels = host.split('.');
  if (labels.length < 2) return no(`Add the ending, such as ${/^[a-z0-9-]+$/.test(host) && host !== 'localhost' ? host : 'example'}.com.`);
  if (host.length > 253 || labels.some((l) => !/^(?!-)[a-z0-9_-]{1,63}(?<!-)$/.test(l)) || /^\d+$/.test(labels.at(-1)!)) return no('This is not a name a domain can have. Check the spelling.');
  for (const [end, name] of Object.entries(PLATFORMS)) {
    if (host.endsWith(`.${end}`) && host !== `www.${end}`) return no(`This address is lent out by ${name}, so there is no domain of your own to look up. Fill in the sheet yourself, and put ${name} under hosting.`);
  }
  const n = endingLength(labels, endings);
  if (labels.length <= n) return no(`${host} is an ending, not a whole domain. Add your own name in front.`);
  const domain = labels.slice(-n - 1).join('.');
  // Registries know "xn--mller-kva.de". People know "müller.de".
  const typedHost = text.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/[/?#].*$/s, '').replace(/^.*@/, '').replace(/:\d*$/, '').replace(/\.$/, '').toLowerCase().normalize('NFC').split('.');
  const shown = domain.includes('xn--') && typedHost.length === labels.length ? typedHost.slice(-n - 1).join('.') : domain;
  return { ok: true, host, domain, shown };
}
