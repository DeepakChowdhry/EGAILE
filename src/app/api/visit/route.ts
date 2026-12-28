import { readJson, safeError } from '@/server/auth';
import { enabled, increment, classify } from '@/server/audience';
import { visitCounters, visitorLocation } from '@/server/visitor-location';

export async function POST(req: Request) {
  try {
    const host = req.headers.get('host') || '';
    if (
      !enabled(host) ||
      req.headers.get('origin') !== 'https://' + host ||
      req.headers.get('sec-fetch-site') !== 'same-origin' ||
      /(?:^|;\s*)egaile_session=/.test(req.headers.get('cookie') || '') ||
      classify(req.headers.get('user-agent') || '').kind !== 'browser'
    )
      throw new Error('FORBIDDEN');
    const gap = await readJson(req, 8);
    if (typeof gap !== 'number' || !Number.isInteger(gap) || gap < 1 || gap > 30)
      throw new Error('INVALID_BODY');
    // Older clients opted into visitor counts only.
    const location =
      process.env.VERCEL === '1' && req.headers.get('x-egaile-location') === '1'
        ? visitorLocation(req.headers)
        : '';
    await increment(visitCounters(gap, location));
    return new Response(null, { status: 204 });
  } catch (error) {
    return safeError(error);
  }
}
