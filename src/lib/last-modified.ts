import { pagePath, type SiteContent } from './content';
export const rollout = '2026-12-28';
export function snapshots(site: SiteContent) {
  const pages = site.pages.filter((p) => p.published);
  const byType = (type: string) =>
    pages.filter((p) => p.type === type).map((p) => [p.slug, p.title, p.summary]);
  const common = [site.menu, site.tagline, site.contactEmail];
  const values: Record<string, unknown> = {
    '/': [site.sections, site.hero, site.seo, byType('service')],
    '/expert-talks': true,
    '/services': byType('service'),
    '/industries': byType('industry'),
    '/contact': [site.contactNote, byType('service'), byType('industry')],
    '/case-studies/automotive-packaging': true,
  };
  if (byType('article').length) values['/insights'] = byType('article');
  for (const p of pages)
    values[pagePath(p)] = [
      p,
      site.sections.filter(
        (s) =>
          s.enabled &&
          ((p.slug === 'about' && s.type === 'about') ||
            (['about', 'approach'].includes(p.slug) && s.type === 'method')),
      ),
    ];
  return Object.fromEntries(
    Object.entries(values).map(([path, val]) => [path, JSON.stringify([common, val])]),
  );
}
export function modifiedDates(
  before: SiteContent,
  after: SiteContent,
  prior: Record<string, string>,
  today: string,
) {
  const old = snapshots(before);
  return Object.fromEntries(
    Object.entries(snapshots(after)).map(([path, content]) => [
      path,
      old[path] === content ? prior[path] || rollout : today,
    ]),
  );
}
