import { Shell } from '@/components/Site';
import Talks from '@/components/Talks';
import { fixedMetadata } from '@/lib/search';
import { readContent } from '@/server/content-repository';
import { publicSessions } from '@/server/talks';
import { backend } from '@/server/db';
export const metadata = fixedMetadata('/expert-talks');
export const dynamic = 'force-dynamic';
export default async function ExpertTalks() {
  const [{ site }, data] = await Promise.all([readContent(), publicSessions()]);
  const online =
    backend() === 'local' ||
    (process.env.PUBLIC_LAUNCH_APPROVED === 'true' &&
      !!process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY);
  return (
    <Shell site={site} path="/expert-talks">
      <Talks {...data} online={online} />
    </Shell>
  );
}
