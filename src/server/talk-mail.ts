import { getVercelOidcToken } from '@vercel/oidc';
import { QueueClient } from '@vercel/queue';
import { createHash, randomUUID } from 'node:crypto';
import { supportEmail } from '../lib/enquiry-options';
import { start, talkDate, talkTime, type Guest, type Session, type TalkInput } from '../lib/talks';
import { readStore, transaction } from './db';

const minute = 60_000;
const day = 1440 * minute;
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export const mailTopic = 'expert-talk-mail';
export const mailKey = () => process.env.TALK_RESEND_API_KEY || process.env.RESEND_API_KEY;
export function mailEnabled() {
  return (
    process.env.VERCEL_ENV === 'production' &&
    process.env.EGAILE_BACKEND === 'firebase' &&
    !!mailKey()
  );
}
export const deliveryRevision = (s: TalkInput) =>
  hash(JSON.stringify([s.title, s.speaker, s.date, s.time, s.meeting, s.stream]));
export type GuestJob = Pick<Guest, 'id' | 'created'>;
export type MailJob = GuestJob | { session: string; version: number } | { probe: string };
type Kind = 'confirmation' | 'update' | 'reminder';
type Message = { subject: string; text: string; to: string; key: string };
export function compose(t: Session, g: Guest, kind: Kind): Message {
  const label =
    kind === 'confirmation'
      ? 'Registration confirmed'
      : kind === 'update'
        ? 'Updated joining details'
        : 'Starting soon';
  const greeting =
    kind === 'confirmation'
      ? 'Your seat is reserved for this 30-minute Expert Talk.'
      : kind === 'update'
        ? 'The details of your Expert Talk have changed. Please use the updated time and link below.'
        : 'Your 30-minute Expert Talk is starting soon.';
  // No visitor-controlled text in the subject or message body.
  return {
    to: g.email,
    subject: label + ' | EGAILE · ' + t.title,
    key: hash([g.id, g.created, kind, t.mailRevision || deliveryRevision(t)].join('|')),
    text: [
      'Hello,',
      '',
      greeting,
      '',
      t.title,
      'With ' + t.speaker,
      talkDate(t) + ' · ' + talkTime(t),
      '',
      'Join the talk',
      t.meeting || t.stream,
      t.meeting
        ? 'Please keep this joining link private.'
        : 'Open the stream at the scheduled time.',
      '',
      'To cancel your registration or ask for help, reply to this email.',
      '',
      'EGAILE Support Team',
      supportEmail,
      'https://www.egaile.com/expert-talks',
    ].join('\n'),
  };
}
export async function sendMail(message: Message) {
  const key = mailKey();
  if (!key) throw new Error('MAIL_CONFIGURATION');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      'Idempotency-Key': message.key,
    },
    body: JSON.stringify({
      from:
        process.env.TALK_NOTIFICATION_FROM ||
        process.env.NOTIFICATION_FROM ||
        'EGAILE Expert Talks <' + supportEmail + '>',
      reply_to: supportEmail,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('MAIL_PROVIDER_' + response.status);
}
// Resolve the publisher identity during a request, never at build time.
export async function mailQueue() {
  const token = await getVercelOidcToken();
  const region = 'bom1';
  // Use the established deployment-scoped API. This project does not support
  // the new environment-level Vqs-Routing header.
  return new QueueClient({ region, token, deploymentId: process.env.VERCEL_DEPLOYMENT_ID || null });
}
export function queueProblem(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  const text = error instanceof Error ? error.message : '';
  const code = error instanceof Error && error.cause instanceof Error ? error.cause.name : '';
  if (/oidc|token/i.test(text)) return 'Vercel identity unavailable';
  if (/deployment ID/i.test(text)) return 'Deployment ID unavailable';
  if (/consumer|trigger/i.test(text + name)) return 'Consumer discovery failed';
  if (/routing/i.test(text + name)) return 'Queue routing unavailable';
  if (/network|fetch failed/i.test(text)) return 'Queue connection failed';
  if (/permission|PERMISSION_DENIED/i.test(text)) return 'Access denied';
  if (/module|import/i.test(text)) return 'Queue package unavailable';
  if (/retention|delay|ttl/i.test(text)) return 'Queue timing rejected';
  if (/region/i.test(text)) return 'Unsupported region';
  const status = text.match(/\b[45]\d\d\b/)?.[0] || '';
  const safe = [name, code].filter((v) => /^[A-Z][a-zA-Z]{1,34}Error$/.test(v)).join(' ');
  return (safe + ' ' + status).trim() || 'Service unavailable';
}
export async function schedule(job: MailJob, delaySeconds = 0, dedup?: string) {
  const queue = await mailQueue();
  await queue.send(mailTopic, job, {
    ...(delaySeconds ? { delaySeconds, retentionSeconds: 7 * 86400 } : {}),
    idempotencyKey: dedup,
  });
}
export async function requestMail(job: MailJob) {
  if (!mailEnabled()) return false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await schedule(job);
      return true;
    } catch (e) {
      if (attempt === 2) console.error('Expert talk queue', queueProblem(e));
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
  if ('id' in job)
    await transaction(async (db) => {
      const g = await db.get<Guest>('talkGuests', job.id);
      if (g && g.created === job.created && !g.mail?.confirmation)
        await db.set('talkGuests', g.id, { ...g, mail: { ...g.mail, issue: 'Queue unavailable' } });
    }).catch(() => {});
  return false;
}
function active(g: Guest, t: Session, now: number) {
  return (
    (g.status === 'Registered' || g.status === 'Invited') &&
    t.published &&
    !t.hostRegistration &&
    !!(t.meeting || t.stream) &&
    start(t) > now
  );
}
// Keep contact data and private URLs in Firestore. Jobs identify one generation of a registration.
export async function processGuest(
  job: GuestJob,
  deps = { now: Date.now, send: sendMail, schedule },
) {
  const lease = randomUUID();
  const work = await transaction(async (db) => {
    const g = await db.get<Guest>('talkGuests', job.id);
    if (!g || g.created !== job.created) return null;
    const t = await db.get<Session>('talkSessions', g.session),
      now = deps.now();
    if (!t || !active(g, t, now)) return null;
    const mail = g.mail || {};
    const revision = t.mailRevision || deliveryRevision(t);
    const when = start(t),
      due = when - 15 * minute;
    const needsConfirmation = mail.confirmation !== revision;
    const reminder = mail.reminder !== when && Date.parse(g.created) < due;
    const kind: Kind | undefined = needsConfirmation
      ? mail.confirmation
        ? 'update'
        : 'confirmation'
      : reminder && now >= due
        ? 'reminder'
        : undefined;
    const wake =
      reminder && now < due && (mail.due !== due || (mail.wake || 0) <= now)
        ? Math.min(now + 6 * day, due)
        : 0;
    if (!kind && !wake) return null;
    if ((mail.leasedUntil || 0) > now) throw new Error('MAIL_BUSY');
    await db.set('talkGuests', g.id, { ...g, mail: { ...mail, lease, leasedUntil: now + minute } });
    return { g, t, kind, wake, due, revision, when };
  });
  if (!work) return;
  const { g, t, kind, wake, due, revision, when } = work;
  const patch: NonNullable<Guest['mail']> = { issue: '', lease: '', leasedUntil: 0 };
  try {
    if (kind) {
      await deps.send(compose(t, g, kind));
      if (kind === 'reminder') {
        patch.reminder = when;
        patch.reminderSent = when;
      } else {
        patch.confirmation = revision;
        // A late confirmation or reschedule already includes all the joining information.
        if (deps.now() >= due) patch.reminder = when;
      }
    }
    if (wake && patch.reminder !== when) {
      const delay = Math.max(1, Math.ceil((wake - deps.now()) / 1000));
      await deps.schedule(
        { id: g.id, created: g.created },
        delay,
        hash([g.id, g.created, revision, due, wake].join('|')),
      );
      patch.wake = wake;
      patch.due = due;
    }
  } catch (error) {
    patch.issue =
      error instanceof Error && /^MAIL_PROVIDER_\d+$/.test(error.message)
        ? 'Sender error ' + error.message.slice(-3)
        : 'Email or scheduling service unavailable';
    throw new Error('MAIL_RETRY');
  } finally {
    await transaction(async (db) => {
      const row = await db.get<Guest>('talkGuests', job.id);
      if (row && row.created === job.created && row.mail?.lease === lease)
        await db.set('talkGuests', job.id, { ...row, mail: { ...row.mail, ...patch } });
    });
  }
}
export async function processSession(job: { session: string; version: number }, messageId: string) {
  const db = await readStore();
  const t = await db.get<Session>('talkSessions', job.session);
  if (!t || !t.published || t.hostRegistration || start(t) <= Date.now()) return;
  const guests = await db.find<Guest>('talkGuests', 'session', '==', job.session, 1000);
  const queue = await mailQueue();
  for (let i = 0; i < guests.length; i += 100) {
    const jobs = guests
      .slice(i, i + 100)
      .filter((g) => active(g, t, Date.now()))
      .map((g) => ({
        payload: { id: g.id, created: g.created },
        idempotencyKey: hash(messageId + g.id + g.created),
      }));
    if (jobs.length && (await queue.sendBatch(mailTopic, jobs)).some((r) => r.status === 'failed'))
      throw new Error('MAIL_RETRY');
  }
}
