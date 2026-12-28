import { redirect } from 'next/navigation';
import { isOwner, localOwnerAllowed } from '@/server/auth';
import { Login } from '@/components/Login';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Owner sign in', robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const analytics = (await searchParams).tab === 'analytics';
  if (await isOwner()) redirect(analytics ? '/admin?tab=analytics' : '/admin');
  return <Login analytics={analytics} local={localOwnerAllowed()} />;
}
