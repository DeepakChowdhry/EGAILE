import { readContent } from '@/server/content-repository';
import { metadataFor } from '@/lib/search';
import { Home } from '@/components/Site';
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  const { site } = await readContent();
  return metadataFor('/', site.seo.title, site.seo.description);
}
export default async function Page() {
  const { site } = await readContent();
  return <Home site={site} />;
}
