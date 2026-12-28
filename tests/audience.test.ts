import { visitCounters } from '../src/server/visitor-location';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { blank, dayKey, dayNumber, report, visitGap } from '../src/lib/audience';
import { can, roles } from '../src/lib/permissions';
import { classify, increment, readAudience, requestCounts, enabled } from '../src/server/audience';

process.env.EGAILE_DATA_DIR = '.data/traffic-' + randomUUID();

test('only the owner can read reports and collection is disabled off the live domain', () => {
  for (const role of roles)
    assert.equal(
      can({ uid: 'test', email: 'test@example.invalid', roles: [role] }, 'analytics.read'),
      role === 'owner',
    );
  assert.equal(enabled('127.0.0.1'), false);
  assert.equal(enabled('www.egaile.com.attacker.invalid'), false);
});
test('AI crawlers have canonical labels and stay separate from search and browser traffic', () => {
  for (const ua of [
    'OAI-SearchBot',
    'Claude-User',
    'GPTBot',
    'ChatGPT-User',
    'Claude-SearchBot',
    'PerplexityBot',
    'Perplexity-User',
    'ClaudeBot',
  ]) {
    assert.deepEqual(classify('Mozilla/5.0 (compatible; ' + ua.toLowerCase() + '/1.0)'), {
      kind: 'ai',
      agent: ua,
    });
  }
  for (const ua of ['Googlebot', 'bingbot', 'Google-InspectionTool'])
    assert.equal(classify(ua).kind, 'search');
  for (const ua of ['', 'curl/7', 'Mozilla/5.0 HeadlessChrome', 'UnknownBot'])
    assert.equal(classify(ua).kind, 'other');
});
test('only approved aggregate labels survive, prefetch, session cookies and app routes are ignored', () => {
  const h = new Headers({
    'user-agent': 'Mozilla/5.0',
    referer: 'https://chatgpt.com/c/example?q=secret',
    'x-forwarded-for': '192.0.2.45',
  });
  assert.deepEqual(requestCounts('/about', h), [
    ['browsers', '/about'],
    ['referrals', 'ChatGPT'],
  ]);
  h.set('referer', 'https://chatgpt.com.evil.invalid/');
  assert.deepEqual(requestCounts('/', h), [['browsers', '/']]);
  for (const [name, value] of [
    ['next-router-prefetch', '1'],
    ['rsc', '1'],
    ['sec-purpose', 'prefetch'],
    ['cookie', 'egaile_session=test'],
    ['sec-fetch-dest', 'iframe'],
  ]) {
    h.set(name, value);
    assert.deepEqual(requestCounts('/', h), []);
    h.delete(name);
  }
});
test('India midnight and per-period visitor deduplication', () => {
  const today = dayNumber(Date.parse('2026-12-28T18:30:00Z'));
  assert.equal(dayKey(today), '2026-12-29');
  assert.equal(dayKey(dayNumber(Date.parse('2026-12-28T18:29:59Z'))), '2026-12-28');
  assert.equal(visitGap(null, today), 30);
  assert.equal(visitGap(String(today), today), 0);
  assert.equal(visitGap(String(today - 3), today), 3);
  const days = Array.from({ length: 30 }, (_, i) => blank(dayKey(today - 29 + i)));
  days[0].gaps = { '30': 1 };
  days[27].gaps = { '27': 1 };
  days[29].gaps = { '2': 1, '30': 2 };
  for (const n of [1, 3, 7, 30]) assert.equal(report(days.slice(-n)).visitors, 3);
});
test('concurrent updates preserve page, agent and visit counts in local storage and the Firebase emulator', async () => {
  if (process.env.EGAILE_BACKEND === 'firebase') assert.ok(process.env.FIRESTORE_EMULATOR_HOST);
  const today = dayNumber();
  const h = new Headers({ 'user-agent': 'Mozilla/5.0 GPTBot/1.2' });
  await Promise.all([
    increment(requestCounts('/', h)),
    increment(requestCounts('/services/workflow-automation', h)),
    increment(visitCounters(30, 'US|MO|St. Louis')),
    increment(requestCounts('/', h)),
  ]);
  const rows = await readAudience(today);
  assert.equal(rows.length, 30);
  const { sums, visitors } = report(rows);
  assert.equal(visitors, 1);
  assert.equal(sums.locations['US|MO|St. Louis'], 1);
  assert.equal(sums.agents.GPTBot, 3);
  assert.equal(sums.ai['/'], 2);
  assert.equal(sums.ai['/services/workflow-automation'], 1);
});
