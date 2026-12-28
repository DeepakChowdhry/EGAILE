import { redirect } from 'next/navigation';
import { isOwner, localOwnerAllowed } from '@/server/auth';
import { Login } from '@/components/Login';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Owner sign in', robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const destination =
    tab === 'talks' || tab === 'analytics' || tab === 'documents' ? '/admin?tab=' + tab : '/admin';
  if (await isOwner()) redirect(destination);
  return <Login destination={destination} local={localOwnerAllowed()} />;
}
