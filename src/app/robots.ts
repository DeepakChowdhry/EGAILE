import type { MetadataRoute } from 'next';
import { origin } from '@/lib/search';
export default function robots(): MetadataRoute.Robots {
  return {
    rules: ['*', 'Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot'].map(
      (userAgent) => ({
        userAgent,
        allow: '/',
        disallow: ['/admin', '/preview', '/api/'],
      }),
    ),
    sitemap: origin + '/sitemap.xml',
  };
}
