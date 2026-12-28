import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { can, roles } from '../src/lib/permissions';
import {
  blankTalk,
  talkFields,
  publishingProblem,
  start,
  duration,
  phase,
  youtube,
  calendar,
  submission,
  asPublic,
} from '../src/lib/talks';
import {
  saveSession,
  removeSession,
  publicSessions,
  getPhoto,
  guests,
  changeGuest,
  acceptTalk,
} from '../src/server/talks';

process.env.EGAILE_DATA_DIR = '.data/talk-test-' + randomUUID();
if (process.env.EGAILE_BACKEND === 'firebase') assert.ok(process.env.FIRESTORE_EMULATOR_HOST);

const input = {
  ...blankTalk(),
  title: 'Spotting weld defects',
  date: '2031-01-21',
  time: '16:00',
  description: 'What to check before starting the next shift.',
  speaker: 'Demo speaker',
  specialty: 'Quality engineering',
  meeting: 'https://meet.google.com/private',
};
const video = 'https://www.youtube.com/live/abcDEF12345';
const visitor = {
  name: 'Test guest',
  email: 'Guest@example.com',
  company: '',
  privacy: true,
  website: '',
};

test('Only the owner manages Expert Talks, and publishing requires a complete session', () => {
  assert.equal(can(null, 'talks.manage'), false);
  for (const role of roles)
    assert.equal(
      can({ uid: 'test', email: 'test@example.com', roles: [role] }, 'talks.manage'),
      role === 'owner',
    );
  assert.ok(publishingProblem(blankTalk()));
  assert.ok(publishingProblem({ ...input, stream: video }));
  assert.ok(publishingProblem({ ...input, hostRegistration: input.meeting }));
  assert.equal(publishingProblem(talkFields.parse(input)), '');
  assert.equal(youtube(video), 'abcDEF12345');
  assert.equal(youtube('https://youtu.be/abcDEF12345?si=sample'), 'abcDEF12345');
  assert.equal(youtube('https://youtube.com.example.com/watch?v=abcDEF12345'), '');
  assert.equal(talkFields.safeParse({ ...input, replay: 'javascript:alert(1)' }).success, false);
  assert.equal(talkFields.safeParse({ ...input, date: '2031-02-30' }).success, false);
});

test('A 30-minute IST session releases the live link and recording in separate windows', () => {
  const t = {
    ...input,
    meeting: '',
    stream: video,
    replay: video,
    id: randomUUID(),
    version: 1,
    updated: '',
    photo: '',
    published: true,
  };
  const when = start(t);
  assert.equal(phase(t, when - 1), 'Upcoming');
  assert.equal(asPublic(t, when - 1).stream, '');
  assert.equal(asPublic(t, when).stream, video);
  assert.equal(asPublic(t, when + duration - 1).replay, '');
  assert.equal(asPublic(t, when + duration).replay, video);
  assert.equal(asPublic(t, when + duration).stream, '');
  const ics = calendar(asPublic(t, when - 1));
  assert.match(ics, /DTSTART:20310121T103000Z/);
  assert.match(ics, /DTEND:20310121T110000Z/);
  assert.match(ics, /TRIGGER:-PT15M/);
  assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
});

test('Drafts, private links, portraits and registrations respect publication and ownership', async () => {
  const draft = await saveSession(input, false, undefined, 'portrait');
  const visible = async () => (await publicSessions()).talks.find((t) => t.id === draft.id);
  const seat = (version: number) => ({ ...visitor, type: 'seat', session: draft.id, version });
  const submit = (version: number) => acceptTalk(submission.parse(seat(version)), '127.0.0.1');
  assert.equal(await visible(), undefined);
  assert.equal(await getPhoto(draft.id, false), null);
  assert.equal(await getPhoto(draft.id, true), 'portrait');
  await assert.rejects(submit(draft.version), /INVALID_TRANSITION/);
  const live = await saveSession(input, true, draft);
  assert.ok(await visible());
  assert.doesNotMatch(JSON.stringify(await visible()), /meeting|meet\.google/);
  assert.equal(await getPhoto(live.id, false), 'portrait');
  await assert.rejects(saveSession(input, true, draft), /VERSION_CONFLICT/);
  await assert.rejects(removeSession(live.id, live.version), /INVALID_TRANSITION/);
  assert.equal(submission.safeParse({ ...seat(live.version), privacy: false }).success, false);
  assert.equal(submission.safeParse({ ...seat(live.version), website: 'bot' }).success, false);
  await Promise.all([submit(live.version), submit(live.version)]);
  const rows = await guests(live.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, 'guest@example.com');
  await changeGuest(rows[0].id, 'Cancelled');
  await assert.rejects(submit(live.version), /INVALID_TRANSITION/);
  await changeGuest(rows[0].id, 'Attended');
  assert.equal((await guests(live.id))[0].status, 'Attended');
  const closed = await saveSession({ ...input, closed: true }, true, live);
  await assert.rejects(submit(closed.version), /INVALID_TRANSITION/);
  const external = await saveSession(
    { ...input, hostRegistration: 'https://example.com/event' },
    true,
    closed,
  );
  await assert.rejects(submit(external.version), /INVALID_TRANSITION/);
  const hidden = await saveSession(input, false, external);
  assert.equal(await visible(), undefined);
  assert.equal(await getPhoto(live.id, false), null);
  await assert.rejects(removeSession(hidden.id, hidden.version), /INVALID_TRANSITION/);
  await changeGuest(rows[0].id, 'remove');
  await removeSession(hidden.id, hidden.version);
  assert.equal(await getPhoto(live.id, true), null);
});
