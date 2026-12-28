import Link from 'next/link';
import { schemaFor } from '@/lib/search';
import { SearchSchema } from './SearchSchema';
import type { ContentPage, SiteContent, Section } from '@/lib/content';
import { pagePath } from '@/lib/content';
import { Header } from './Header';
import { Hero } from './Hero';
import { RequestCount } from './RequestCount';
import { TrafficAnalytics } from './TrafficAnalytics';
import { AboutEgaile } from './AboutEgaile';
import { TransformationJourney } from './TransformationJourney';
import { BrandLogo } from './BrandLogo';
import { SupportContact } from './SupportContact';
export function Shell({
  site,
  children,
  path,
  preview = false,
}: {
  site: SiteContent;
  children: React.ReactNode;
  path: string;
  preview?: boolean;
}) {
  return (
    <div data-theme={site.theme}>
      {preview && (
        <div className="preview-banner">
          Draft preview — visible only to the signed-in owner.{' '}
          <Link href="/admin">Return to editor ↗</Link>
        </div>
      )}
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {!preview && <RequestCount path={path} />}
      {!preview && <SearchSchema json={schemaFor(site, path)} />}
      <Header site={site} />
      <main id="main">{children}</main>
      <Footer site={site} />
      {!preview && (
        <TrafficAnalytics
          publicPaths={[
            '/',
            '/services',
            '/industries',
            '/approach',
            '/about',
            '/contact',
            '/insights',
            '/expert-talks',
            '/case-studies/automotive-packaging',
            '/privacy',
            '/cookies',
            ...site.pages.filter((p) => p.published).map(pagePath),
          ]}
        />
      )}
    </div>
  );
}
export function Footer({ site }: { site: SiteContent }) {
  return (
    <footer className="footer">
      <div className="container footer-top">
        <Link href="/" className="footer-brand" aria-label="EGAILE home">
          <BrandLogo variant="footer" />
        </Link>
        <p>
          {site.tagline}
          <small>Process insight. Practical AI. Better ways of working.</small>
        </p>
        <Link
          href="/contact"
          className="footer-conversation"
          aria-label="Let’s start a conversation with EGAILE"
        >
          Let’s start a conversation ↗
        </Link>
      </div>
      <div className="container">
        <SupportContact />
      </div>
      <div className="container footer-bottom">
        <span>India</span>
        <div>
          <Link href="/expert-talks">Expert talks</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/cookies">Cookies</Link>
          <Link href="/admin/login">Admin login ↗</Link>
        </div>
      </div>
      <div className="container footer-legal">© {new Date().getFullYear()} EGAILE.</div>
    </footer>
  );
}
type CardPhoto = {
  path: string;
  alt: string;
};
const cardPhotos: Record<string, CardPhoto> = {
  'process-gap-assessment': {
    path: '/images/services/process-gap-assessment',
    alt: 'A textile worker checks fabric beside a production machine',
  },
  'ai-opportunity-assessment': {
    path: '/images/services/ai-opportunity-assessment',
    alt: 'A workshop team reviews a laptop alongside products and orders',
  },
  'workflow-automation': {
    path: '/images/services/workflow-automation',
    alt: 'Warehouse staff coordinate the movement of boxed orders',
  },
  'software-delivery-productivity': {
    path: '/images/services/software-delivery-productivity',
    alt: 'Developers working on code at adjacent workstations',
  },
  'tools-integration-advisory': {
    path: '/images/services/tools-integration-advisory',
    alt: 'Colleagues reviewing software together on a shared screen',
  },
  'implementation-adoption': {
    path: '/images/services/implementation-adoption',
    alt: 'Team members planning a change to their working process',
  },
};
export function ServicePhoto({ page }: { page: ContentPage }) {
  const photo =
    cardPhotos[page.slug] ||
    (page.slug === 'it-services'
      ? cardPhotos['software-delivery-productivity']
      : page.slug === 'smes'
        ? cardPhotos['ai-opportunity-assessment']
        : cardPhotos['implementation-adoption']);
  const imageUrl = (width: number) => `${photo.path}-${width}.webp`;
  return (
    <div className="service-photo">
      <img
        src={imageUrl(800)}
        srcSet={`${imageUrl(480)} 480w, ${imageUrl(800)} 800w, ${imageUrl(1200)} 1200w`}
        sizes="(max-width: 700px) calc(100vw - 48px), (max-width: 1000px) 45vw, 31vw"
        alt={photo.alt}
        width={1200}
        height={
          photo.path.endsWith('implementation-adoption')
            ? 900
            : photo.path.endsWith('software-delivery-productivity')
              ? 801
              : 800
        }
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
export function ServiceCards({
  pages,
  heading: Heading = 'h2',
}: {
  pages: ContentPage[];
  heading?: 'h2' | 'h3';
}) {
  return (
    <div className="service-grid">
      {pages.map((page, i) => (
        <Link
          href={pagePath(page)}
          aria-label={`Explore ${page.title}`}
          className="service-card"
          key={page.id}
        >
          <ServicePhoto page={page} />
          <div className="service-card-body">
            <p className="card-index">
              0{i + 1} / {page.type === 'service' ? 'CAPABILITY' : page.type.toUpperCase()}
            </p>
            <Heading>{page.title}</Heading>
            <p>{page.summary}</p>
            <span className="card-link">
              Explore {page.type === 'service' ? 'the service' : page.type}
              <span className="round-arrow" aria-hidden="true">
                ↗
              </span>
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
export function Home({ site, preview = false }: { site: SiteContent; preview?: boolean }) {
  return (
    <Shell site={site} path="/" preview={preview}>
      <Hero hero={site.hero} />
      <div className="market-strip">
        <div className="container">
          <span>PROCESS FIRST. TECHNOLOGY WITH PURPOSE.</span>
          <span>Built around your business. Designed for what comes next.</span>
        </div>
      </div>
      <div id="explore">
        {site.sections
          .filter((s) => s.enabled)
          .map((section) => (
            <ContentSection key={section.id} section={section} site={site} />
          ))}
      </div>
    </Shell>
  );
}
export function ContentSection({ section: s, site }: { section: Section; site: SiteContent }) {
  if (s.type === 'about') return <AboutEgaile section={s} />;
  if (s.type === 'method') return <TransformationJourney section={s} />;
  if (s.type === 'cta')
    return (
      <section className="closing">
        <div className="container closing-inner">
          <div>
            <p className="eyebrow light">{s.eyebrow}</p>
            <h2>{s.title}</h2>
            <p>{s.body}</p>
          </div>
          <Link className="button white" href={s.linkHref}>
            {s.linkLabel}
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>
    );
  if (s.type === 'spotlight')
    return (
      <section className="spotlight">
        <div className="container spotlight-grid">
          <div className="spotlight-image">
            <img
              src={site.hero.image || '/hero.jpg'}
              alt={site.hero.imageDecorative ? '' : site.hero.imageAlt}
              loading="lazy"
              width="1672"
              height="941"
            />
            <span>TRANSFORM THE PROCESS. THEN THE POSSIBILITIES.</span>
          </div>
          <div className="spotlight-copy">
            <p className="eyebrow">{s.eyebrow}</p>
            <h2>{s.title}</h2>
            <p className="section-description">{s.body}</p>
            <div className="spotlight-items">
              {s.items.map((x, i) => (
                <div key={i}>
                  <h3>{x.title}</h3>
                  <p>{x.body}</p>
                </div>
              ))}
            </div>
            <Link className="text-link" href={s.linkHref}>
              {s.linkLabel} ↗
            </Link>
          </div>
        </div>
      </section>
    );
  return (
    <section className={`section section-${s.type}`}>
      <div className="container">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{s.eyebrow}</p>
            <h2>{s.title}</h2>
          </div>
          <div>
            {s.type !== 'text' && <p className="section-description">{s.body}</p>}
            {s.linkLabel && (
              <Link className="text-link" href={s.linkHref}>
                {s.linkLabel} ↗
              </Link>
            )}
          </div>
        </div>
        {s.type === 'services' && (
          <ServiceCards
            heading="h3"
            pages={site.pages.filter((p) => p.type === 'service' && p.published)}
          />
        )}
        {s.type === 'faq' && (
          <div className="faq-list">
            {s.items.map((x, i) => (
              <details key={i}>
                <summary>
                  {x.title}
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{x.body}</p>
              </details>
            ))}
          </div>
        )}
        {s.type === 'text' && (
          <div className="rich-content">
            {s.body.split('\n\n').map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {s.items.map((x, i) => (
              <article key={i}>
                <h3>{x.title}</h3>
                <p>{x.body}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
export function PageDetail({
  site,
  page,
  preview = false,
}: {
  site: SiteContent;
  page: ContentPage;
  preview?: boolean;
}) {
  return (
    <Shell site={site} path={pagePath(page)} preview={preview}>
      <section className="page-hero">
        <div className="container">
          <nav aria-label="Breadcrumb" className="breadcrumb">
            <Link href="/">Home</Link> /{' '}
            {page.type === 'service' ? (
              <Link href="/services">Solutions</Link>
            ) : page.type === 'industry' ? (
              <Link href="/industries">Industries</Link>
            ) : (
              'EGAILE'
            )}
          </nav>
          <p className="eyebrow">
            {page.type === 'service'
              ? 'OUR CAPABILITIES'
              : page.type === 'industry'
                ? 'INDUSTRY PERSPECTIVE'
                : page.type === 'article'
                  ? 'EGAILE INSIGHTS'
                  : 'OUR PERSPECTIVE'}
          </p>
          <h1>{page.title}</h1>
          <p className="page-summary">{page.summary}</p>
        </div>
      </section>
      <section className="section">
        <div className="container detail-grid">
          <article className="rich-content">
            {page.body.split('\n\n').map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </article>
          <aside className="detail-aside">
            <p className="eyebrow">
              {page.deliverables.length ? 'WHAT WE EXPLORE' : 'YOUR NEXT STEP'}
            </p>
            {page.deliverables.length > 0 && (
              <ul>
                {page.deliverables.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
            <h3>Start with your business question.</h3>
            <Link
              className="button primary"
              aria-label={`Let’s talk about ${page.title}`}
              href={'/contact?service=' + (page.type === 'service' ? page.slug : '')}
            >
              Let’s talk ↗
            </Link>
          </aside>
        </div>
      </section>
      {page.slug === 'about' &&
        site.sections
          .filter((s) => s.enabled && s.type === 'about')
          .map((s) => <AboutEgaile key={s.id} section={s} />)}
      {['about', 'approach'].includes(page.slug) &&
        site.sections
          .filter((s) => s.enabled && s.type === 'method')
          .map((s) => <TransformationJourney key={s.id} section={s} />)}
      <Closing />
    </Shell>
  );
}
export function Closing() {
  return (
    <section className="closing">
      <div className="container closing-inner">
        <div>
          <p className="eyebrow light">LET’S LOOK AHEAD</p>
          <h2>
            A clearer question.
            <br />A better next step.
          </h2>
        </div>
        <Link
          className="button white"
          href="/contact"
          aria-label="Start a conversation with EGAILE"
        >
          Start a conversation ↗
        </Link>
      </div>
    </section>
  );
}
