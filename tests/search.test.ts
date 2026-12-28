import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSite, pagePath } from '../src/lib/content';
import {
  schemaFor,
  metadataFor,
  detailMetadata,
  fixedMetadata,
  fixed,
  origin,
} from '../src/lib/search';
import { publicCopy } from '../src/lib/public-copy';
import { modifiedDates, rollout } from '../src/lib/last-modified';
test('Search titles, descriptions, social cards and canonical URLs are distinct', () => {
  const site = publicCopy(defaultSite);
  const meta = metadataFor('/', site.seo.title, site.seo.description);
  assert.ok(site.seo.title.length < 60 && site.seo.description.length < 155);
  const list = [
    meta,
    ...Object.keys(fixed).map((k) => fixedMetadata(k as keyof typeof fixed)),
    ...site.pages.map(detailMetadata),
  ];
  for (const field of ['title', 'description', 'alternates'] as const)
    assert.equal(new Set(list.map((m) => JSON.stringify(m[field]))).size, list.length);
  for (const m of list) {
    assert.ok(String(m.alternates?.canonical).startsWith(origin + '/'));
    assert.equal(m.openGraph?.url, m.alternates?.canonical);
    assert.ok(m.twitter?.images && m.openGraph?.images);
  }
});
test('JSON-LD follows visible answers, escapes script breaks and excludes unpublished services', () => {
  const site = publicCopy(structuredClone(defaultSite));
  const faq = site.sections.find((s) => s.type === 'faq')!;
  site.pages[0].published = false;
  faq.items[0].body = 'Custom </script> answer';
  const json = schemaFor(site, '/');
  assert.ok(!json.includes('<'));
  const [org, questions] = JSON.parse(json)['@graph'];
  assert.equal(org.hasOfferCatalog.itemListElement.length, 5);
  assert.deepEqual(
    questions.mainEntity.map((q: { acceptedAnswer: { text: string } }) => q.acceptedAnswer.text),
    faq.items.map((i) => i.body),
  );
  faq.enabled = false;
  assert.equal(JSON.parse(schemaFor(site, '/'))['@graph'].length, 1);
  const path = pagePath(site.pages[1]);
  const crumbs = JSON.parse(schemaFor(site, path))['@graph'][1].itemListElement;
  assert.deepEqual(
    crumbs.map((c: { item: string }) => c.item),
    [origin + '/', origin + '/services', origin + path],
  );
});
test('Updating one service body preserves unrelated lastmod values and editorial copy', () => {
  const site = structuredClone(defaultSite);
  site.pages[0].body += ' New paragraph';
  const dates = modifiedDates(defaultSite, site, {}, '2027-01-01');
  assert.equal(dates[pagePath(site.pages[0])], '2027-01-01');
  assert.equal(dates[pagePath(site.pages[1])], rollout);
  site.seo.title = 'Editorial title';
  site.pages[0].summary = 'Our custom summary';
  assert.equal(publicCopy(site).seo.title, site.seo.title);
  assert.equal(publicCopy(site).pages[0].summary, site.pages[0].summary);
});
