// Which company runs the network that an address is on. From RIPE, which keeps public routing data.
import { type Tools, ask } from './ask.ts';

export interface Network { as: number; name: string }
export async function networkOf(ip: string, tools: Tools = {}): Promise<Network | null> {
  const a = await ask(`https://stat.ripe.net/data/prefix-overview/data.json?resource=${encodeURIComponent(ip)}`, tools);
  const first = a.ok ? (a.data as { data?: { asns?: Array<{ asn?: unknown; holder?: unknown }> } })?.data?.asns?.[0] : null;
  if (!first || typeof first.asn !== 'number' || typeof first.holder !== 'string') return null;
  // "AS-HOSTINGER Hostinger Operations UAB" and "FASTLY - Fastly, Inc." both start with a code name.
  const name = first.holder.replace(/^\S+\s+(-\s+)?/, '').replace(/\s+/g, ' ').trim() || first.holder;
  return { as: first.asn, name: name.slice(0, 80) };
}
