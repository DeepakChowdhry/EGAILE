import type { MetadataRoute } from 'next';
import { readContent } from '@/server/content-repository';
import { origin } from '@/lib/search';
import { snapshots, rollout } from '@/lib/last-modified';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { site, modified } = await readContent();
  return Object.keys(snapshots(site)).map((path) => ({
    url: origin + path,
    lastModified: modified?.[path] || rollout,
  }));
}
