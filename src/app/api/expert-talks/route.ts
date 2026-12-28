import { checkOrigin, readJson, safeError } from '@/server/auth';
import { mailEnabled } from '@/server/talk-mail';
import { backend } from '@/server/db';
import { acceptTalk } from '@/server/talks';
import { submission } from '@/lib/talks';

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const site = req.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') throw new Error('FORBIDDEN');
    const parsed = submission.safeParse(await readJson(req, 8192));
    if (!parsed.success) throw new Error('INVALID_BODY');
    let identity = 'local';
    if (backend() === 'firebase') {
      // Public seats open only on sessions explicitly published by the owner.
      const proxy =
        process.env.VERCEL === '1'
          ? 'x-vercel-forwarded-for'
          : process.env.TRUSTED_CLIENT_IP_HEADER;
      const address = proxy && req.headers.get(proxy)?.split(',')[0].trim();
      if (!address) throw new Error('PROXY_CONFIGURATION_REQUIRED');
      identity = address;
      if (parsed.data.type !== 'seat') {
        if (process.env.PUBLIC_LAUNCH_APPROVED !== 'true')
          throw new Error('PUBLIC_LAUNCH_REVIEW_REQUIRED');
        const token = req.headers.get('x-firebase-appcheck');
        if (!token) throw new Error('FORBIDDEN');
        const { getAppCheck } = await import('firebase-admin/app-check');
        const { firebaseAdmin } = await import('@/server/firebase');
        await getAppCheck(firebaseAdmin().app).verifyToken(token);
      }
    }
    await acceptTalk(parsed.data, identity);
    return Response.json(
      { received: true, email: parsed.data.type === 'seat' && mailEnabled() },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return safeError(e);
  }
}
