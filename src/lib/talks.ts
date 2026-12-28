import { z } from 'zod';
export const duration = 30 * 60000;
export const states = ['Registered', 'Invited', 'Attended', 'No show', 'Cancelled'] as const;
export type Guest = {
  mail?: {
    confirmation?: string;
    reminder?: number;
    reminderSent?: number;
    due?: number;
    wake?: number;
    issue?: string;
    leasedUntil?: number;
    lease?: string;
  };
  id: string;
  session: string;
  name: string;
  email: string;
  company: string;
  status: (typeof states)[number];
  created: string;
};
const line = (n: number) =>
  z
    .string()
    .trim()
    .max(n)
    .regex(/^[^\x00-\x1f\x7f]*$/);
export function youtube(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
    const parts = url.pathname.split('/').filter(Boolean);
    const id =
      url.hostname === 'youtu.be'
        ? parts[0]
        : ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(
              url.hostname,
            )
          ? parts[0] === 'watch'
            ? url.searchParams.get('v')
            : ['live', 'embed', 'shorts'].includes(parts[0])
              ? parts[1]
              : ''
          : '';
    return id && /^[\w-]{11}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}
const video = line(600).refine((s) => !s || !!youtube(s), 'Use a valid HTTPS YouTube video link.');
function secure(s: string) {
  if (!s) return true;
  try {
    const u = new URL(s);
    return (
      u.protocol === 'https:' && !u.username && !u.password && !u.port && u.hostname.includes('.')
    );
  } catch {
    return false;
  }
}
const link = line(1000).refine(secure, 'Use a valid HTTPS address.');
export const talkFields = z.strictObject({
  title: line(104).min(1, 'Enter a session title.'),
  date: z.union([z.literal(''), z.iso.date()]),
  time: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
  description: z.string().trim().max(450),
  speaker: line(85),
  specialty: line(100),
  bio: z.string().trim().max(320),
  teaser: video,
  stream: video,
  replay: video,
  meeting: link,
  hostRegistration: link,
  replayPlanned: z.boolean(),
  closed: z.boolean(),
});
export type TalkInput = z.infer<typeof talkFields>;
export type Session = TalkInput & {
  mailRevision?: string;
  id: string;
  version: number;
  published: boolean;
  updated: string;
  photo: string;
};
export type PublicTalk = Omit<Session, 'mailRevision' | 'meeting' | 'published' | 'updated'>;
export const blankTalk = (): TalkInput => ({
  title: '',
  date: '',
  time: '',
  description: '',
  speaker: '',
  specialty: '',
  bio: '',
  teaser: '',
  stream: '',
  replay: '',
  meeting: '',
  hostRegistration: '',
  replayPlanned: false,
  closed: false,
});
export const start = (t: Pick<TalkInput, 'date' | 'time'>) =>
  new Date(t.date + 'T' + t.time + ':00+05:30').getTime();
export function phase(t: TalkInput | PublicTalk, now: number) {
  const when = start(t);
  return !Number.isFinite(when)
    ? 'Unscheduled'
    : when > now
      ? 'Upcoming'
      : when + duration > now
        ? 'Live'
        : t.replay
          ? 'Recorded'
          : 'Ended';
}
export function publishingProblem(t: TalkInput) {
  if (
    !Number.isFinite(start(t)) ||
    !t.title.trim() ||
    !t.speaker.trim() ||
    !t.specialty.trim() ||
    !t.description.trim()
  )
    return 'Add a title, date, time, speaker, area of expertise and description before publishing.';
  if (
    !t.closed &&
    !t.meeting &&
    !t.stream &&
    !t.hostRegistration &&
    phase(t, Date.now()) === 'Upcoming'
  )
    return 'Add a private meeting link, YouTube Live link or provider registration page before opening registration.';
  if (t.meeting && t.stream) return 'Choose either a private meeting or a public YouTube stream.';
  if (t.hostRegistration && t.meeting && t.hostRegistration === t.meeting)
    return 'Keep the private joining link separate from the public registration page.';
  return '';
}
export function asPublic(t: Session, now: number): PublicTalk {
  const {
    id,
    version,
    title,
    date,
    time,
    description,
    speaker,
    specialty,
    bio,
    photo,
    teaser,
    replayPlanned,
    closed,
  } = t;
  const state = phase(t, now);
  return {
    id,
    version,
    title,
    date,
    time,
    description,
    speaker,
    specialty,
    bio,
    photo,
    teaser,
    replayPlanned,
    closed,
    replay: state === 'Recorded' ? t.replay : '',
    stream: state === 'Live' ? t.stream : '',
    hostRegistration: state === 'Upcoming' && !closed ? t.hostRegistration : '',
  };
}
const india = { timeZone: 'Asia/Kolkata' };
export function talkDate(t: Pick<TalkInput, 'date' | 'time'>) {
  return Number.isFinite(start(t))
    ? new Date(start(t)).toLocaleDateString('en-GB', {
        ...india,
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Date to be confirmed';
}
export function talkTime(t: Pick<TalkInput, 'date' | 'time'>) {
  const clock = (stamp: number) =>
    new Date(stamp)
      .toLocaleTimeString('en-US', { ...india, hour: 'numeric', minute: '2-digit', hour12: true })
      .toLowerCase();
  return Number.isFinite(start(t))
    ? clock(start(t)) + ' – ' + clock(start(t) + duration) + ' IST'
    : '';
}
const common = {
  name: line(90).min(2),
  email: z
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  company: line(130),
  privacy: z.literal(true),
  website: z.literal(''),
};
export const submission = z.discriminatedUnion('type', [
  z.strictObject({
    ...common,
    type: z.literal('seat'),
    session: z.uuid(),
    version: z.int().positive(),
  }),
  z.strictObject({
    ...common,
    type: z.enum(['private', 'topic']),
    message: z.string().trim().min(8).max(1300),
    preferred: line(90),
    key: z.uuid(),
  }),
]);
export type Submission = z.infer<typeof submission>;
export function calendar(t: PublicTalk) {
  const stamp = (v: number) => new Date(v).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const escape = (v: string) => v.replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const fold = (s: string) => {
    let result = '',
      part = '';
    const enc = new TextEncoder();
    for (const char of s) {
      if (enc.encode(part + char).length > 74) {
        result += part + '\r\n ';
        part = '';
      }
      part += char;
    }
    return result + part;
  };
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EGAILE//Expert Talks//EN',
    'BEGIN:VEVENT',
    'UID:' + t.id + '@egaile.com',
    'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(start(t)),
    'DTEND:' + stamp(start(t) + duration),
    'SUMMARY:' + escape('EGAILE | ' + t.title),
    'DESCRIPTION:' +
      escape(
        'With ' +
          t.speaker +
          '. Visit the Expert Talks page when the session starts or use your private invitation.',
      ),
    'URL:https://www.egaile.com/expert-talks#session-' + t.id,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT15M',
    'DESCRIPTION:EGAILE Expert Talk starts in 15 minutes',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
