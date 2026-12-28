import { randomUUID } from 'node:crypto';
import { mailEnabled, requestMail, schedule, queueProblem } from '@/server/talk-mail';
import { readStore } from '@/server/db';
import { z } from 'zod';
import { checkOrigin, readJson, requirePermission, safeError } from '@/server/auth';
import { states, talkFields, publishingProblem, submission } from '@/lib/talks';
import {
  listSessions,
  saveSession,
  removeSession,
  guests,
  changeGuest,
  acceptTalk,
} from '@/server/talks';
const headers = { 'Cache-Control': 'private, no-store' };
const result = (data: unknown, status = 200) => Response.json(data, { status, headers });
const ref = z.strictObject({ id: z.uuid(), version: z.int().positive() });
const actions = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('checkQueue') }),
  z.strictObject({ action: z.literal('retryMail'), previous: ref }),
  z.strictObject({
    action: z.literal('save'),
    input: talkFields,
    published: z.boolean(),
    previous: ref.optional(),
    photo: z.string().max(550000).optional(),
  }),
  z.strictObject({ action: z.literal('remove'), previous: ref }),
  z.strictObject({
    action: z.literal('guest'),
    id: z.string().regex(/^[0-9a-f]{64}$/),
    status: z.enum([...states, 'remove']),
  }),
  z.strictObject({ action: z.literal('add'), entry: submission }),
]);
export async function GET(req: Request) {
  try {
    await requirePermission('talks.manage');
    const session = new URL(req.url).searchParams.get('session');
    if (session !== null) {
      if (!z.uuid().safeParse(session).success) throw new Error('INVALID_BODY');
      return result({ guests: await guests(session) });
    }
    const check = await (await readStore()).get<{ checked?: string }>('talkSettings', 'mailProbe');
    return result({
      sessions: await listSessions(),
      email: mailEnabled(),
      canCheck: process.env.VERCEL_ENV === 'production',
      checked: check?.checked,
    });
  } catch (e) {
    return safeError(e);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await requirePermission('talks.manage');
    const parsed = actions.safeParse(await readJson(req, 580000));
    if (!parsed.success) return result({ message: parsed.error.issues[0].message }, 422);
    const a = parsed.data;
    switch (a.action) {
      case 'checkQueue': {
        if (process.env.VERCEL_ENV !== 'production') throw new Error('FORBIDDEN');
        const probe = randomUUID();
        let stage = 'Saving the queue check';
        try {
          await (await readStore()).set('talkSettings', 'mailProbe', { probe });
          stage = 'Starting the queue';
          await schedule({ probe }, 5);
        } catch (e) {
          return result({ message: stage + ' failed. ' + queueProblem(e) + '.' }, 503);
        }
        break;
      }
      case 'retryMail': {
        if (!(await requestMail({ session: a.previous.id, version: a.previous.version })))
          return result(
            { message: 'Email is unavailable. Check the sender and queue settings.' },
            503,
          );
        break;
      }
      case 'save': {
        const issue = publishingProblem(a.input);
        if (a.published && issue) return result({ message: issue }, 422);
        let photo = a.photo;
        if (photo) {
          const { default: sharp } = await import('sharp');
          try {
            const image = sharp(Buffer.from(photo, 'base64'), { limitInputPixels: 2000000 });
            const { format } = await image.metadata();
            if (!format || !['jpeg', 'webp', 'png'].includes(format)) throw new Error();
            photo = (
              await image
                .rotate()
                .resize(400, 400, { fit: 'cover' })
                .webp({ quality: 85 })
                .toBuffer()
            ).toString('base64');
          } catch {
            return result({ message: 'Choose a different JPG, PNG or WebP portrait.' }, 422);
          }
        }
        return result({ session: await saveSession(a.input, a.published, a.previous, photo) });
      }
      case 'remove':
        await removeSession(a.previous.id, a.previous.version);
        break;
      case 'guest':
        await changeGuest(a.id, a.status);
        break;
      case 'add':
        if (a.entry.type !== 'seat') throw new Error('INVALID_BODY');
        await acceptTalk(a.entry, 'owner', true);
        break;
    }
    return result({ ok: true });
  } catch (e) {
    return safeError(e);
  }
}
