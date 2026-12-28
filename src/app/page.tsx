import { readContent } from '@/server/content-repository';
import { metadataFor } from '@/lib/search';
import { Home } from '@/components/Site';
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  const { site } = await readContent();
  return {
    ...metadataFor('/', site.seo.title, site.seo.description),
    verification: {
      google: '54itBmDsXqaGmttzUCh50tYNyu-t9bL-a0lTKJAgRZQ',
      other: { 'msvalidate.01': '88EB955A4DBE502104F85DF55C0301C2' },
    },
  };
}
export default async function Page() {
  const { site } = await readContent();
  return <Home site={site} />;
}
