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
  const { tab } = await searchParams;
  const target = tab === 'talks' || tab === 'analytics' || tab === 'documents' ? tab : undefined;
  if (!user) redirect(target ? '/admin/login?tab=' + target : '/admin/login');
  const { site, version } = await readContent(can(user, 'content.read'));
  return (
    <Editor
      initialTab={
        target === 'talks' && can(user, 'talks.manage')
          ? 'talks'
          : target === 'documents' && can(user, 'documents.manage')
            ? 'documents'
            : target === 'analytics' && can(user, 'analytics.read')
              ? 'analytics'
              : 'overview'
      }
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
