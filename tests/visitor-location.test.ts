import test from 'node:test';
import assert from 'node:assert/strict';
import { visitorLocation, visitCounters } from '../src/server/visitor-location';
import { blank, report, total } from '../src/lib/audience';
import { previousConsentKey, consentKey, savedChoice } from '../src/lib/traffic-policy';

function location(country: string, city: string, region = '') {
  return visitorLocation(
    new Headers({
      'x-vercel-ip-country': country,
      'x-vercel-ip-country-region': region,
      'x-vercel-ip-city': city,
      'x-forwarded-for': '192.0.2.1',
      'x-vercel-ip-latitude': '26.23456',
      'x-vercel-ip-longitude': '77.12345',
    }),
  );
}
test('stores only coarse Vercel geography with international names and bounded region codes', () => {
  assert.equal(location('in', 'New%20Delhi', 'DL'), 'IN|DL|New Delhi');
  assert.equal(location('BR', 'S%C3%A3o+Paulo', 'SP'), 'BR|SP|São Paulo');
  assert.equal(location('IN', encodeURIComponent('लखनऊ'), 'UP'), 'IN|UP|लखनऊ');
  assert.equal(location('US', 'St.%20Louis', 'MO'), 'US|MO|St. Louis');
  assert.equal(location('IN', 'Noida', 'UP|x'), 'IN||Noida');
  for (const city of ['', '%FF', 'Noida|x', 'x'.repeat(81), '%0D%0A', '<script>', '192.0.2.1'])
    assert.equal(location('IN', city), 'IN');
  for (const code of ['', 'ZZ', 'USA', 'A|']) assert.equal(location(code, 'Example'), '');
  assert.deepEqual(visitCounters(4, ''), [['gaps', '4']]);
});
test('each browser counts once, at the first location in the selected period', () => {
  const days = Array.from({ length: 30 }, (_, i) => blank(String(i)));
  days[0].gaps = { '30': 1 };
  days[0].locations = { '30|IN|UP|Noida': 1 };
  days[23].gaps = { '23': 1 };
  days[23].locations = { '23|IN|HR|Gurugram': 1 };
  days[29].gaps = { '6': 1, '30': 2 };
  days[29].locations = { '6|US|CA|Oakland': 1, '30|IN': 1 };
  const month = report(days);
  assert.deepEqual(month.sums.locations, { 'IN|UP|Noida': 1, IN: 1, '': 1 });
  assert.deepEqual(report(days.slice(-7)).sums.locations, { 'IN|HR|Gurugram': 1, IN: 1, '': 1 });
  assert.deepEqual(report(days.slice(-1)).sums.locations, { 'US|CA|Oakland': 1, IN: 1, '': 1 });
  for (const n of [1, 7, 30]) {
    const data = report(days.slice(-n));
    assert.equal(total(data.sums.locations), data.visitors);
    assert.equal(data.visitors, 3);
  }
});
test('older consent never enables location, and refusals stay in effect', () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null };
  const choice = (choice: string) => JSON.stringify({ choice, time: Date.now() });
  data.set(previousConsentKey, choice('declined'));
  assert.equal(savedChoice(storage), 'declined');
  data.set(previousConsentKey, choice('accepted'));
  assert.equal(savedChoice(storage), null);
  data.set(consentKey, choice('accepted'));
  assert.equal(savedChoice(storage), 'accepted');
  data.set(consentKey, choice('declined'));
  assert.equal(savedChoice(storage), 'declined');
});
