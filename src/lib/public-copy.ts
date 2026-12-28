import { defaultSite, type SiteContent } from './content';

const summaries: Record<string, string> = {
  'process-gap-assessment': 'Map one workflow to find delays, repeated work and unclear ownership.',
  'ai-opportunity-assessment':
    'Check data quality, system access and human review needs before choosing an AI tool.',
  'workflow-automation': 'Automate routine handoffs and flag exceptions for people to review.',
  'software-delivery-productivity':
    'Find where work waits between coding, review, testing and release.',
  'tools-integration-advisory':
    'Identify where existing systems can share data and reduce manual entry.',
  'implementation-adoption': 'Pilot a change with the team, review results and plan the rollout.',
};
const answers: Record<string, string> = {
  'Do we need to choose an AI tool first?':
    'No. Start with one task. Check the data it needs, where errors occur and who will review the output. Then decide whether AI is a good fit.',
  'Can you work with our existing systems?':
    'Yes. We review how your current tools and legacy systems share data. An SME can test AI readiness with a small pilot using existing reports or an approved integration before considering replacement.',
  'Are savings guaranteed?':
    'No. We agree on a baseline, such as time per order or hours spent on rework, and compare pilot results with it before recommending a wider rollout.',
};
const titles: Record<string, string> = {
  smes: 'IT & AI Advisory for Indian SMEs | EGAILE',
  'it-services': 'Software Delivery Consulting in India | EGAILE',
  approach: 'Our Approach to Process Improvement | EGAILE',
  about: 'About EGAILE | IT & AI Process Consultancy in India',
};
// Upgrade only unchanged defaults, including older Firestore publications.
// No draft or database writes. Editor-provided copy always wins.
export function publicCopy(site: SiteContent): SiteContent {
  const originalFaq = defaultSite.sections.find((s) => s.type === 'faq');
  return {
    ...site,
    seo: {
      title:
        site.seo.title === defaultSite.seo.title
          ? 'IT & AI Process Consultancy for SMEs in India | EGAILE'
          : site.seo.title,
      description:
        site.seo.description === defaultSite.seo.description
          ? 'EGAILE offers workflow automation and software delivery consulting for Indian SMEs and software teams. Assess process gaps and AI readiness.'
          : site.seo.description,
    },
    sections: site.sections.map((s) => {
      if (
        s.type === 'services' &&
        s.title === defaultSite.sections.find((x) => x.type === 'services')?.title
      )
        return { ...s, title: 'Process assessment, AI and workflow automation.' };
      if (s.type !== 'faq') return s;
      return {
        ...s,
        items: s.items.map((i) =>
          originalFaq?.items.some((o) => o.title === i.title && o.body === i.body) &&
          answers[i.title]
            ? { ...i, body: answers[i.title] }
            : i,
        ),
      };
    }),
    pages: site.pages.map((p) => {
      const old = defaultSite.pages.find((o) => o.id === p.id && o.slug === p.slug);
      if (!old) return p;
      const summary = summaries[p.slug] || p.summary;
      return {
        ...p,
        summary: p.summary === old.summary ? summary : p.summary,
        seoTitle: titles[p.slug] && old.seoTitle === p.seoTitle ? titles[p.slug] : p.seoTitle,
        seoDescription:
          summaries[p.slug] && old.seoDescription === p.seoDescription ? summary : p.seoDescription,
      };
    }),
  };
}
