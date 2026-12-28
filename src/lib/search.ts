import type { Metadata } from 'next';
import { pagePath, type ContentPage, type SiteContent } from './content';
import { supportEmail } from './enquiry-options';

export const origin = 'https://www.egaile.com';
export const study = '/case-studies/automotive-packaging';
export const fixed = {
  '/expert-talks': [
    '30-Minute Industrial Expert Talks for Indian SMEs',
    'Join a 30-minute industrial talk, explore factory quality, production and logistics, or request a private discussion with an EGAILE expert.',
  ],
  '/services': [
    'IT & AI Consulting Services for Indian SMEs',
    'Explore process assessment, AI readiness, workflow automation, software delivery, systems integration and implementation support.',
  ],
  '/industries': [
    'Consulting for SMEs & Software Teams in India',
    'See how EGAILE helps Indian SMEs simplify operations and software teams improve code review, testing and delivery.',
  ],
  '/contact': [
    'Contact EGAILE India',
    'Talk to EGAILE about a workflow, an AI opportunity or a software delivery challenge. Share your current process and what you want to improve.',
  ],
  '/insights': [
    'Process & Technology Insights',
    'Explore EGAILE perspectives on practical process improvement, AI adoption and automation for SMEs and software teams.',
  ],
  '/privacy': [
    'Privacy Information',
    'Read how EGAILE handles enquiries, website analytics, cookies and access to information.',
  ],
  '/case-studies/automotive-packaging': [
    'Automotive Packaging Case Study',
    'See how an Indian manufacturer checks welds in-house, plans truck capacity and tracks dispatch follow-ups with a tool integrated with Tally.',
  ],
} as const;
export function metadataFor(
  path: string,
  label: string,
  description: string,
  index = true,
): Metadata {
  const name = label.replace(/\s+/g, ' ').trim();
  const title = /\bEGAILE\b/i.test(name) ? name : name + ' | EGAILE';
  const url = origin + path;
  const image =
    path === study
      ? {
          url: origin + study + '/fabrication.jpg',
          width: 1024,
          height: 576,
          alt: 'Motorcycle shipping frames on the factory floor',
        }
      : {
          url: origin + '/hero.jpg',
          width: 1672,
          height: 941,
          alt: 'EGAILE – connected layers representing a business workflow',
        };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: { index, follow: true },
    openGraph: {
      title,
      description,
      url,
      siteName: 'EGAILE',
      locale: 'en_IN',
      type: path === study || path.startsWith('/insights/') ? 'article' : 'website',
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}
export function fixedMetadata(path: keyof typeof fixed, index = true) {
  const [title, desc] = fixed[path];
  return metadataFor(path, title, desc, index);
}
export function detailMetadata(page: ContentPage) {
  return metadataFor(
    pagePath(page),
    page.seoTitle || page.title,
    page.seoDescription || page.summary,
  );
}
export function schemaFor(site: SiteContent, path: string) {
  const published = site.pages.filter((p) => p.published);
  const org = origin + '/#organization';
  const graph: object[] = [
    {
      '@type': 'Organization',
      '@id': org,
      name: 'EGAILE',
      url: origin + '/',
      logo: origin + '/brand/egaile-mark.png',
      areaServed: 'India',
      telephone: '+91-9310424041',
      email: supportEmail,
      description: site.seo.description,
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Consulting services',
        itemListElement: published
          .filter((p) => p.type === 'service')
          .map((p) => ({
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: p.title,
              description: p.summary,
              url: origin + pagePath(p),
              provider: { '@id': org },
              areaServed: 'India',
            },
          })),
      },
    },
  ];
  if (path === '/') {
    const faq = site.sections.filter((s) => s.enabled && s.type === 'faq').flatMap((s) => s.items);
    if (faq.length)
      graph.push({
        '@type': 'FAQPage',
        '@id': origin + '/#faq',
        mainEntity: faq.map((i) => ({
          '@type': 'Question',
          name: i.title,
          acceptedAnswer: { '@type': 'Answer', text: i.body },
        })),
      });
  } else {
    const page = published.find((p) => pagePath(p) === path);
    const crumbs = [['Home', '/']];
    if (page?.type === 'service') crumbs.push(['Services', '/services']);
    if (page?.type === 'industry') crumbs.push(['Who we help', '/industries']);
    if (page?.type === 'article') crumbs.push(['Insights', '/insights']);
    const label = page?.title || fixed[path as keyof typeof fixed]?.[0];
    if (label) {
      crumbs.push([label.replace(/\s+/g, ' '), path]);
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map(([name, href], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item: origin + href,
        })),
      });
    }
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /</g,
    '\\u003c',
  );
}
