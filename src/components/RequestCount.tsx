import { headers } from 'next/headers';
import { after } from 'next/server';
import { enabled, increment, requestCounts } from '@/server/audience';
import { dayNumber } from '@/lib/audience';

export async function RequestCount({ path }: { path: string }) {
  const h = await headers();
  if (!enabled(h.get('host') || '')) return null;
  const counts = requestCounts(path, h);
  const today = dayNumber();
  if (counts.length)
    after(async () => {
      try {
        await increment(counts, today);
      } catch {
        console.error('EGAILE traffic counter write failed');
      }
    });
  return null;
}
