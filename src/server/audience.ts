import { FieldValue } from '@google-cloud/firestore';
import { backend, readStore, transaction } from './db';
import { blank, dayKey, dayNumber, type Day, type Kind } from '../lib/audience';
import { trafficAllowed } from '../lib/traffic-policy';

const agents = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'Claude-SearchBot',
  'Claude-User',
  'ClaudeBot',
  'Perplexity-User',
  'PerplexityBot',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  'Bytespider',
  'MistralAI-User',
  'MistralAI-Search',
  'Google-CloudVertexBot',
] as const;
const botPatterns = agents.map((name) => ({
  name,
  pattern: new RegExp('\\b' + name + '\\b', 'i'),
}));
export function classify(ua: string): { kind: Kind; agent?: string } {
  const ai = botPatterns.find((entry) => entry.pattern.test(ua));
  if (ai) return { kind: 'ai', agent: ai.name };
  if (
    /googlebot|bingbot|duckduckbot|baiduspider|yandexbot|applebot|slurp|google-inspectiontool/i.test(
      ua,
    )
  )
    return { kind: 'search' };
  if (
    !ua ||
    /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|preview|monitor|curl|wget|python|vercel|axios|uptime|fetcher|httpclient|whatsapp|linkedin|node-fetch/i.test(
      ua,
    )
  )
    return { kind: 'other' };
  return { kind: /Mozilla\/|Chrome\/|Safari\/|Firefox\/|Edg\//i.test(ua) ? 'browser' : 'other' };
}
const sources: Record<string, string> = {
  'chatgpt.com': 'ChatGPT',
  'chat.openai.com': 'ChatGPT',
  'perplexity.ai': 'Perplexity',
  'claude.ai': 'Claude',
  'gemini.google.com': 'Gemini',
  'copilot.microsoft.com': 'Copilot',
  'grok.com': 'Grok',
};
function referral(value: string | null) {
  if (!value) return;
  try {
    const { hostname, protocol } = new URL(value);
    if (protocol === 'https:')
      return Object.entries(sources).find(
        ([domain]) => hostname === domain || hostname.endsWith('.' + domain),
      )?.[1];
  } catch {
    /* A missing or invalid referrer carries no attribution. */
  }
}
export function enabled(host: string) {
  return trafficAllowed(
    host,
    true,
    process.env.NODE_ENV === 'production' &&
      (!process.env.VERCEL || process.env.VERCEL_ENV === 'production'),
  );
}
type Increment = [Exclude<keyof Day, 'date'>, string];
export function requestCounts(path: string, headers: Pick<Headers, 'get'>): Increment[] {
  if (
    headers.get('next-router-prefetch') ||
    headers.get('next-router-segment-prefetch') ||
    /prefetch|prerender/i.test(
      (headers.get('purpose') || '') + (headers.get('sec-purpose') || ''),
    ) ||
    headers.get('next-action') ||
    headers.get('rsc') ||
    headers.get('sec-fetch-dest') === 'iframe' ||
    /(?:^|;\s*)egaile_session=/.test(headers.get('cookie') || '')
  )
    return [];
  const { kind, agent } = classify(headers.get('user-agent') || '');
  const values: Increment[] = [[kind === 'browser' ? 'browsers' : kind, path]];
  if (agent) values.push(['agents', agent]);
  const source = kind === 'browser' && referral(headers.get('referer'));
  if (source) values.push(['referrals', source]);
  return values;
}
const collection = 'audienceDaily';
export async function increment(values: Increment[], today = dayNumber()) {
  if (!values.length) return;
  const date = dayKey(today);
  if (backend() === 'firebase') {
    const { firebaseAdmin } = await import('./firebase');
    // Nested map merge with atomic increments avoids a read for each page.
    const patch: Record<string, Record<string, FieldValue>> = {};
    for (const [field, key] of values) (patch[field] ??= {})[key] = FieldValue.increment(1);
    await firebaseAdmin()
      .db.collection(collection)
      .doc(date)
      .set({ date, ...patch }, { merge: true });
    return;
  }
  await transaction(async (db) => {
    const row = (await db.get<Day>(collection, date)) ?? blank(date);
    for (const [field, key] of values) row[field][key] = (row[field][key] ?? 0) + 1;
    await db.set(collection, date, row);
  });
}
export async function readAudience(today = dayNumber()) {
  const rows = await (await readStore()).list<Day>(collection, 30, 'date');
  return Array.from({ length: 30 }, (_, i) => {
    const date = dayKey(today - 29 + i);
    return { ...blank(date), ...rows.find((row) => row.date === date) };
  });
}
