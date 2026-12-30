// Names for mail servers, name servers, site builders and networks. Every line has a source.
// Checked on 2026-12-30. When a name is not in here, the page shows the raw record and does not guess.

export interface Named { name: string; source: string }
interface Rule extends Named { /** The host name ends with this. */ ends: string }

export const MAIL: Array<Rule & { /** Stands in front of the real mailbox. */ filter?: true }> = [
  { ends: 'google.com', name: 'Google Workspace', source: 'https://support.google.com/a/answer/174125' },
  { ends: 'mail.protection.outlook.com', name: 'Microsoft 365', source: 'https://learn.microsoft.com/en-us/microsoft-365/enterprise/external-domain-name-system-records' },
  { ends: 'mx.microsoft', name: 'Microsoft 365', source: 'https://learn.microsoft.com/en-us/purview/how-smtp-dane-works' },
  { ends: 'zoho.com', name: 'Zoho Mail', source: 'https://www.zoho.com/mail/help/adminconsole/configure-email-delivery.html' },
  { ends: 'hostinger.com', name: 'Hostinger', source: 'https://www.hostinger.com/support/4407237-hostinger-email-mx-records/' },
  { ends: 'secureserver.net', name: 'GoDaddy', source: 'https://www.godaddy.com/en/help/add-an-mx-record-19234' },
  { ends: 'privateemail.com', name: 'Namecheap Private Email', source: 'https://www.namecheap.com/support/knowledgebase/article.aspx/1340/2176/namecheap-private-email-records-for-domains-with-thirdparty-dns/' },
  { ends: 'protonmail.ch', name: 'Proton Mail', source: 'https://proton.me/support/custom-domain-cloudflare' },
  { ends: 'messagingengine.com', name: 'Fastmail', source: 'https://www.fastmail.help/hc/en-us/articles/360060591153' },
  { ends: 'mail.icloud.com', name: 'iCloud Mail', source: 'https://support.apple.com/en-us/102374' },
  { ends: 'ovh.net', name: 'OVHcloud', source: 'https://github.com/ovh/docs/raw/develop/pages/web_cloud/domains/dns_zone_mx/guide.en-gb.md' },
  { ends: 'mx.cloudflare.net', name: 'Cloudflare email forwarding', filter: true, source: 'https://developers.cloudflare.com/email-routing/setup/email-routing-dns-records/' },
  { ends: 'improvmx.com', name: 'ImprovMX email forwarding', filter: true, source: 'https://improvmx.com' },
];

export const DNS: Rule[] = [
  { ends: 'ns.cloudflare.com', name: 'Cloudflare', source: 'https://developers.cloudflare.com/dns/nameservers/' },
  { ends: 'dns-parking.com', name: 'Hostinger', source: 'https://www.hostinger.com/support/8671230-how-to-look-up-domain-nameservers-at-hostinger/' },
  { ends: 'digitalocean.com', name: 'DigitalOcean', source: 'https://docs.digitalocean.com/products/networking/dns/getting-started/dns-registrars/' },
  { ends: 'registrar-servers.com', name: 'Namecheap', source: 'https://www.namecheap.com/support/knowledgebase/article.aspx/536/10/what-are-namecheaps-nameservers/' },
  { ends: 'googledomains.com', name: 'Google Cloud DNS', source: 'https://cloud.google.com/dns/docs/update-name-servers' },
  { ends: 'vercel-dns.com', name: 'Vercel', source: 'https://vercel.com/docs/domains/working-with-nameservers' },
  { ends: 'wordpress.com', name: 'WordPress.com', source: 'https://wordpress.com/support/domains/change-name-servers/' },
];
/** These two number their name servers: ns-1234.awsdns-56.org and ns1-01.azure-dns.com. */
export const DNS_SHAPES: Array<Named & { shape: RegExp }> = [
  { shape: /\.awsdns-\d+\.(com|net|org|co\.uk)$/, name: 'Amazon Route 53', source: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/SOA-NSrecords.html' },
  { shape: /\.azure-dns\.(com|net|org|info)$/, name: 'Microsoft Azure', source: 'https://learn.microsoft.com/en-us/azure/dns/dns-delegate-domain-azure-dns' },
];

/** Site builders that say in their own guides where a domain has to point. */
export const BUILDERS: Array<Named & { ips?: string[]; ends?: string[] }> = [
  { name: 'Shopify', ips: ['23.227.38.65'], ends: ['shops.myshopify.com'], source: 'https://help.shopify.com/en/manual/domains/add-a-domain/connecting-domains/connect-domain-manual' },
  { name: 'Squarespace', ips: ['198.185.159.144', '198.185.159.145', '198.49.23.144', '198.49.23.145'], ends: ['ext-cust.squarespace.com'], source: 'https://support.squarespace.com/hc/en-us/articles/205812378' },
  { name: 'Wix', ends: ['wixdns.net'], source: 'https://support.wix.com/en/article/connecting-a-domain-to-wix-using-the-pointing-method' },
  { name: 'GitHub Pages', ips: ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'], ends: ['github.io'], source: 'https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site' },
  { name: 'Vercel', ips: ['76.76.21.21'], source: 'https://vercel.com/kb/guide/a-record-and-caa-with-vercel' },
  { name: 'Netlify', ips: ['75.2.60.5'], ends: ['netlify.app', 'netlify.com'], source: 'https://docs.netlify.com/manage/domains/configure-domains/configure-external-dns/' },
];

/** front: a network that hides the real host. rented: hosts rent machines here, so it may not be the company to call. */
export interface Net extends Named { as: number[]; kind: 'front' | 'rented' | 'host' }
const ripe = (as: number) => `https://stat.ripe.net/AS${as}`;
const net = (kind: Net['kind'], name: string, ...as: number[]): Net => ({ kind, name, as, source: ripe(as[0]!) });
export const NETWORKS: Net[] = [
  net('front', 'Cloudflare', 13335, 209242),
  net('front', 'Fastly', 54113),
  net('front', 'Akamai', 20940, 16625),
  net('front', 'Imperva', 19551),
  net('front', 'Sucuri', 30148),
  net('front', 'CDN77', 60068),
  net('front', 'bunny.net', 200325),
  net('front', 'Gcore', 199524),
  net('rented', 'Amazon Web Services', 16509, 14618),
  net('rented', 'Google Cloud', 396982, 15169),
  net('rented', 'Microsoft Azure', 8075),
  net('rented', 'DigitalOcean', 14061),
  net('rented', 'Akamai Linode', 63949),
  net('rented', 'Vultr', 20473),
  net('rented', 'Hetzner', 24940, 213230),
  net('rented', 'OVHcloud', 16276),
  net('rented', 'Oracle Cloud', 31898),
  net('rented', 'Scaleway', 12876),
  net('rented', 'Contabo', 51167),
  net('rented', 'Leaseweb', 60781),
  net('host', 'Hostinger', 47583),
  net('host', 'GoDaddy', 26496, 398101),
  net('host', 'Namecheap', 22612),
  net('host', 'IONOS', 8560),
  { kind: 'host', name: 'Bluehost, HostGator or a sister company', as: [46606], source: 'https://radar.cloudflare.com/as46606' },
  net('host', 'DreamHost', 26347),
  net('host', 'A2 Hosting', 55293),
  net('host', 'Liquid Web', 32244),
  net('host', 'Squarespace', 53831),
  net('host', 'Wix', 58182),
  net('host', 'Weebly', 27647),
  net('host', 'Automattic (WordPress.com and others)', 2635),
  net('host', 'TransIP', 20857),
  net('host', 'Infomaniak', 29222),
];

const under = (host: string, end: string) => host === end || host.endsWith(`.${end}`);
export const mailName = (server: string) => MAIL.find((r) => under(server, r.ends));
export const dnsName = (server: string): Named | undefined => DNS.find((r) => under(server, r.ends)) ?? DNS_SHAPES.find((r) => r.shape.test(server));
export const builderName = (ip: string | undefined, via: string[]) => BUILDERS.find((b) => (ip && b.ips?.includes(ip)) || via.some((v) => b.ends?.some((e) => under(v, e))));
export const networkName = (as: number) => NETWORKS.find((n) => n.as.includes(as));
/** Amazon's content network has no network number of its own, only its own host names. */
export const isCloudFront = (via: string[]) => via.some((v) => under(v, 'cloudfront.net'));
export const CLOUDFRONT_SOURCE = 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/CNAMEs.html';
