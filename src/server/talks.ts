import { randomUUID, createHash, createHmac, randomBytes } from 'node:crypto';
import { deliveryRevision, requestMail, type GuestJob } from './talk-mail';
import { readStore, transaction, type Store } from './db';
import {
  asPublic,
  phase,
  publishingProblem,
  type TalkInput,
  type Guest,
  type Session,
  type Submission,
} from '../lib/talks';
const sessions = 'talkSessions',
  registrations = 'talkGuests',
  photos = 'talkPhotos';
const localSecret = randomBytes(32);
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export async function listSessions() {
  return (await readStore()).list<Session>(sessions, 200, 'updated');
}
export async function publicSessions() {
  const rows = await (await readStore()).find<Session>(sessions, 'published', '==', true, 200);
  const now = Date.now();
  return { now, talks: rows.map((t) => asPublic(t, now)) };
}
export async function seriesUpdated() {
  return (await (await readStore()).get<{ updated: string }>('talkSettings', 'series'))?.updated;
}
async function current(db: Store, id: string, version: number) {
  const row = await db.get<Session>(sessions, id);
  if (!row || row.version !== version) throw new Error('VERSION_CONFLICT');
  return row;
}
export async function saveSession(
  input: TalkInput,
  published: boolean,
  previous?: { id: string; version: number },
  photo?: string,
) {
  if (published && publishingProblem(input)) throw new Error('INVALID_BODY');
  const id = previous?.id ?? randomUUID();
  const result = await transaction(async (db) => {
    const old = previous ? await current(db, id, previous.version) : null;
    if (!old && (await db.list(sessions, 200)).length >= 200) throw new Error('CONTENT_LIMIT');
    const version = (old?.version ?? 0) + 1,
      updated = new Date().toISOString();
    const changed = !old || deliveryRevision(old) !== deliveryRevision(input);
    const saved: Session = {
      mailRevision: changed ? randomUUID() : old.mailRevision || deliveryRevision(old),
      ...input,
      id,
      published,
      version,
      updated,
      photo:
        photo === undefined
          ? old?.photo || ''
          : photo
            ? '/api/expert-talks/photo?id=' + id + '&v=' + version
            : '',
    };
    if (photo) await db.set(photos, id, { data: photo });
    else if (photo === '') await db.delete(photos, id);
    await db.set(sessions, id, saved);
    if (published || old?.published) await db.set('talkSettings', 'series', { updated });
    return {
      saved,
      notify:
        !!old &&
        published &&
        !input.hostRegistration &&
        phase(input, Date.now()) === 'Upcoming' &&
        (changed || !old.published || !!old.hostRegistration),
    };
  });
  if (result.notify) await requestMail({ session: id, version: result.saved.version });
  return result.saved;
}
export async function removeSession(id: string, version: number) {
  return transaction(async (db) => {
    const row = await current(db, id, version);
    if (row.published || (await db.find(registrations, 'session', '==', id, 1)).length)
      throw new Error('INVALID_TRANSITION');
    await db.delete(photos, id);
    await db.delete(sessions, id);
  });
}
export async function getPhoto(id: string, owner: boolean) {
  const db = await readStore(),
    row = await db.get<Session>(sessions, id);
  if (!row?.photo || (!row.published && !owner)) return null;
  return (await db.get<{ data: string }>(photos, id))?.data;
}
export async function guests(id: string) {
  return (await (await readStore()).find<Guest>(registrations, 'session', '==', id, 1000)).sort(
    (a, b) => b.created.localeCompare(a.created),
  );
}
export async function changeGuest(id: string, status: Guest['status'] | 'remove') {
  const restored = await transaction(async (db) => {
    const row = await db.get<Guest>(registrations, id);
    if (!row) throw new Error('NOT_FOUND');
    if (status === 'remove') {
      const stats = await db.get<{ count: number }>('talkCounts', row.session);
      await db.set('talkCounts', row.session, { count: Math.max(0, (stats?.count || 1) - 1) });
      await db.delete(registrations, id);
    } else {
      const restore =
        !['Registered', 'Invited'].includes(row.status) &&
        ['Registered', 'Invited'].includes(status);
      await db.set(registrations, id, {
        ...row,
        status,
        ...(restore ? { mail: { ...row.mail, wake: 0 } } : {}),
      });
      if (restore) return { id, created: row.created };
    }
  });
  if (restored) await requestMail(restored);
}
export async function acceptTalk(data: Submission, address: string, manual = false) {
  const now = Date.now(),
    created = new Date(now).toISOString(),
    window = Math.floor(now / 600000);
  const key =
    'talk-' +
    createHmac('sha256', process.env.RATE_LIMIT_SECRET || localSecret)
      .update(window + ':' + address)
      .digest('hex');
  const result = await transaction(async (db) => {
    let job: GuestJob | undefined;
    const rate = await db.get<{ count: number }>('rateLimits', key);
    if (!manual && (rate?.count || 0) >= 12) throw new Error('RATE_LIMITED');
    const { name, email, company } = data;
    if (data.type === 'seat') {
      const row = await current(db, data.session, data.version);
      if (
        !manual &&
        (!row.published ||
          row.closed ||
          row.hostRegistration ||
          phase(row, Date.now()) !== 'Upcoming')
      )
        throw new Error('INVALID_TRANSITION');
      const id = hash(data.session + ':' + email);
      const exists = await db.get<Guest>(registrations, id);
      if (exists && manual) throw new Error('IDEMPOTENCY_CONFLICT');
      if (exists?.status === 'Cancelled') throw new Error('INVALID_TRANSITION');
      if (
        row.published &&
        !row.hostRegistration &&
        (row.meeting || row.stream) &&
        phase(row, now) === 'Upcoming' &&
        (!exists || exists.mail?.issue === 'Queue unavailable')
      )
        job = { id, created: exists?.created ?? created };
      if (!exists) {
        const stats = await db.get<{ count: number }>('talkCounts', data.session);
        if ((stats?.count ?? 0) >= 1000) throw new Error('CONTENT_LIMIT');
        await db.set(registrations, id, {
          id,
          session: data.session,
          name,
          email,
          company,
          created,
          status: 'Registered',
          privacyVersion: manual ? 'owner-entry' : 'talks-v1',
        });
        await db.set('talkCounts', data.session, { count: (stats?.count ?? 0) + 1 });
      }
    } else {
      const id = data.key;
      if (!(await db.get('enquiries', id))) {
        const serviceLabel =
          data.type === 'private' ? 'Private expert talk' : 'Expert talk topic suggestion';
        await db.set('enquiries', id, {
          reference: 'ET-' + id.slice(0, 12).toUpperCase(),
          body: {
            name,
            email,
            company,
            serviceLabel,
            message:
              serviceLabel +
              '\n' +
              data.message +
              (data.preferred ? '\nPreferred time (IST) — ' + data.preferred : ''),
            sourcePath: '/expert-talks',
            privacy: true,
            privacyVersion: 'talks-v1',
          },
          status: 'New',
          created_at: created,
        });
      }
    }
    if (!manual)
      await db.set('rateLimits', key, {
        count: (rate?.count || 0) + 1,
        expires_at: new Date(now + 600000).toISOString(),
      });
    return job;
  });
  return result ? await requestMail(result) : false;
}
