import { redirect } from 'next/navigation';
import { currentUser } from '@/server/auth';
import { can, capabilities } from '@/lib/permissions';
import { readContent, history } from '@/server/content-repository';
import { listEnquiries } from '@/server/enquiries';
import { backend } from '@/server/db';
import { Editor } from '@/components/Editor';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Website workspace', robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await currentUser();
  const analytics = (await searchParams).tab === 'analytics';
  if (!user) redirect(analytics ? '/admin/login?tab=analytics' : '/admin/login');
  const { site, version } = await readContent(can(user, 'content.read'));
  return (
    <Editor
      analytics={can(user, 'analytics.read') && analytics}
      initial={site}
      initialVersion={version}
      initialHistory={can(user, 'content.read') ? await history() : []}
      initialLeads={can(user, 'leads.read') ? await listEnquiries() : []}
      capabilities={capabilities(user)}
      identity={user.email}
      local={backend() === 'local'}
    />
  );
}
