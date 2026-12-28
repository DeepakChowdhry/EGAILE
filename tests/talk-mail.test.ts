import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { blankTalk, start, publishingProblem, submission } from '../src/lib/talks';
import { acceptTalk, saveSession, guests, changeGuest, publicSessions } from '../src/server/talks';
import { processGuest, compose, sendMail, type MailJob } from '../src/server/talk-mail';

process.env.EGAILE_DATA_DIR = '.data/test-talk-mail-' + randomUUID();
if (process.env.EGAILE_BACKEND === 'firebase') assert.ok(process.env.FIRESTORE_EMULATOR_HOST);
delete process.env.TALK_RESEND_API_KEY;
delete process.env.RESEND_API_KEY;
const input = {
  ...blankTalk(),
  date: '2035-02-15',
  time: '16:30',
  speaker: 'Example speaker',
  specialty: 'Inventory',
  title: 'Understanding stock levels',
  description: 'Inventory thresholds on the shop floor.',
  meeting: 'https://meet.google.com/example',
};
const minute = 60_000,
  day = 1440 * minute;
async function fixture() {
  const t = await saveSession(input, true);
  await acceptTalk(
    submission.parse({
      type: 'seat',
      session: t.id,
      version: t.version,
      name: 'Visitor',
      company: '',
      email: 'visitor@example.invalid',
      website: '',
      privacy: true,
    }),
    randomUUID(),
  );
  const [g] = await guests(t.id);
  const sent: ReturnType<typeof compose>[] = [];
  const delayed: { job: MailJob; seconds: number }[] = [];
  const job = { id: g.id, created: g.created };
  const deps = {
    now: () => start(t) - 2 * day,
    send: async (m: ReturnType<typeof compose>) => {
      sent.push(m);
    },
    schedule: async (job: MailJob, seconds = 0) => {
      delayed.push({ job, seconds });
    },
  };
  return {
    g,
    t,
    job,
    sent,
    delayed,
    deps,
    run: async (now: number) => processGuest(job, { ...deps, now: () => now }),
  };
}
test('Publishing open EGAILE registration needs a joining URL, while past and hosted talks are supported', () => {
  const empty = { ...input, meeting: '' };
  assert.match(publishingProblem(empty), /private meeting link/);
  assert.equal(publishingProblem({ ...empty, hostRegistration: 'https://example.com/signup' }), '');
  assert.equal(publishingProblem({ ...empty, stream: 'https://youtube.com/live/abcDEF12345' }), '');
  assert.equal(publishingProblem({ ...empty, date: '2020-05-10' }), '');
});
test('One confirmation and one reminder at T-15, including the private joining details and IST', async () => {
  const f = await fixture(),
    when = start(f.t);
  await f.run(when - 3 * day);
  await f.run(when - 2 * day);
  assert.equal(f.sent.length, 1);
  assert.match(f.sent[0].subject, /confirmed/);
  assert.match(f.sent[0].text, /4:30.*IST/);
  assert.equal(f.sent[0].to, f.g.email);
  assert.ok(f.sent[0].text.includes(input.meeting));
  assert.deepEqual(f.delayed, [{ job: f.job, seconds: (3 * day - 15 * minute) / 1000 }]);
  const visible = (await publicSessions()).talks.find((t) => t.id === f.t.id);
  assert.ok(visible);
  assert.doesNotMatch(JSON.stringify(visible), /meet\.google|mailRevision|visitor@/);
  await f.run(when - 15 * minute - 1);
  assert.equal(f.sent.length, 1);
  await f.run(when - 15 * minute);
  await f.run(when - minute);
  assert.equal(f.sent.length, 2);
  assert.match(f.sent[1].subject, /Starting soon/);
  assert.ok(f.sent[1].text.includes(input.meeting));
  assert.notEqual(f.sent[1].key, f.sent[0].key);
});
test('A registration months ahead is requeued in bounded steps, with only the guest reference', async () => {
  const f = await fixture(),
    when = start(f.t);
  await f.run(when - 40 * day);
  assert.deepEqual(f.delayed, [{ job: f.job, seconds: 6 * 86400 }]);
  await f.run(when - 34 * day);
  assert.equal(f.sent.length, 1);
  assert.equal(f.delayed.length, 2);
});
test('Late confirmations are not immediately followed by reminders, and no emails go out after start', async () => {
  const f = await fixture(),
    when = start(f.t);
  await f.run(when - 10 * minute);
  await f.run(when - 5 * minute);
  await f.run(when);
  assert.equal(f.sent.length, 1);
  assert.equal(f.delayed.length, 0);
  const second = await fixture();
  await second.run(when);
  assert.equal(second.sent.length, 0);
});
test('Rescheduling refreshes the join details and suppresses the stale reminder', async () => {
  const f = await fixture(),
    when = start(f.t);
  await f.run(when - day);
  const edited = await saveSession(
    { ...input, time: '18:30', meeting: '', stream: 'https://youtube.com/live/abcDEF12345' },
    true,
    f.t,
  );
  await f.run(when - 20 * minute);
  assert.equal(f.sent.length, 2);
  assert.match(f.sent[1].subject, /Updated/);
  assert.ok(f.sent[1].text.includes(edited.stream));
  assert.ok(!f.sent[1].text.includes(input.meeting));
  await f.run(when - 15 * minute);
  assert.equal(f.sent.length, 2);
  await f.run(start(edited) - 15 * minute);
  assert.equal(f.sent.length, 3);
  assert.ok(f.sent[2].text.includes(edited.stream));
});
test('Cancelled, removed, withdrawn or superseded registrations cannot send queued mail', async () => {
  const f = await fixture(),
    when = start(f.t);
  await processGuest({ ...f.job, created: 'old' }, f.deps);
  assert.equal(f.sent.length, 0);
  await f.run(when - day);
  await changeGuest(f.g.id, 'Cancelled');
  await f.run(when - 15 * minute);
  await changeGuest(f.g.id, 'remove');
  await f.run(when - 14 * minute);
  assert.equal(f.sent.length, 1);
  const hidden = await fixture();
  await saveSession(input, false, hidden.t);
  await hidden.run(when - day);
  assert.equal(hidden.sent.length, 0);
});
test('Retries use the same sender key and preserve successful confirmation if scheduling fails', async () => {
  const f = await fixture();
  let key = '';
  await assert.rejects(
    processGuest(f.job, {
      ...f.deps,
      send: async (message) => {
        key = message.key;
        throw new Error('MAIL_PROVIDER_429');
      },
    }),
    /MAIL_RETRY/,
  );
  assert.match((await guests(f.t.id))[0].mail?.issue || '', /429/);
  await assert.rejects(
    processGuest(f.job, {
      ...f.deps,
      schedule: async () => {
        throw new Error('offline');
      },
    }),
    /MAIL_RETRY/,
  );
  await processGuest(f.job, f.deps);
  assert.equal(key, f.sent[0].key);
  assert.equal(f.sent.length, 1);
  assert.equal(f.delayed.length, 1);
  assert.equal((await guests(f.t.id))[0].mail?.issue, '');
});
test('Provider request has one recipient, EGAILE reply address and a stable idempotency key', async (t) => {
  const f = await fixture(),
    message = compose(f.t, f.g, 'confirmation');
  await assert.rejects(sendMail(message), /MAIL_CONFIGURATION/);
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(new Headers(init.headers).get('Idempotency-Key'), message.key);
    const parsed = JSON.parse(String(init.body));
    assert.equal(parsed.reply_to, 'Support@egaile.com');
    assert.deepEqual(parsed.to, [f.g.email]);
    return new Response('{}', { status: 200 });
  });
  process.env.TALK_RESEND_API_KEY = 'test-only';
  try {
    await sendMail(message);
    assert.equal(mock.mock.callCount(), 1);
  } finally {
    delete process.env.TALK_RESEND_API_KEY;
  }
});
