import { z } from 'zod';
import { requirePermission, safeError } from '@/server/auth';
import { getPhoto } from '@/server/talks';
export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get('id');
    if (!id || !z.uuid().safeParse(id).success) throw new Error('NOT_FOUND');
    const data =
      (await getPhoto(id, false)) ||
      ((await requirePermission('talks.manage')) && (await getPhoto(id, true)));
    if (!data) throw new Error('NOT_FOUND');
    return new Response(new Uint8Array(Buffer.from(data, 'base64')), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    return safeError(e);
  }
}
