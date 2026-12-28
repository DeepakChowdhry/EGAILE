import { requirePermission, safeError } from '@/server/auth';
import { readAudience } from '@/server/audience';
export async function GET() {
  try {
    await requirePermission('analytics.read');
    return Response.json(
      { days: await readAudience() },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return safeError(error);
  }
}
