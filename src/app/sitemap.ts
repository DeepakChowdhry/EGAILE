import type { MetadataRoute } from 'next';
import { readContent } from '@/server/content-repository';
import { origin } from '@/lib/search';
import { seriesUpdated } from '@/server/talks';
import { snapshots, rollout } from '@/lib/last-modified';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ site, modified }, talksUpdated] = await Promise.all([readContent(), seriesUpdated()]);
  return Object.keys(snapshots(site)).map((path) => ({
    url: origin + path,
    lastModified:
      path === '/expert-talks' && talksUpdated
        ? talksUpdated.slice(0, 10)
        : modified?.[path] || rollout,
  }));
}
