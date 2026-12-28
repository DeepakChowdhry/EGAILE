import { mailQueue } from '@/server/talk-mail';
import { z } from 'zod';
import { transaction } from '@/server/db';
import { mailEnabled, mailTopic, processGuest, processSession } from '@/server/talk-mail';
const jobs = z.union([
  z.strictObject({ id: z.string().regex(/^[0-9a-f]{64}$/), created: z.iso.datetime() }),
  z.strictObject({ session: z.uuid(), version: z.number().int().positive() }),
  z.strictObject({ probe: z.uuid() }),
]);
export async function POST(req: Request) {
  if (process.env.VERCEL_ENV !== 'production') return new Response(null, { status: 404 });
  const queue = await mailQueue();
  const consume = queue.handleCallback(
    async (payload, meta) => {
      if (meta.topicName !== mailTopic) return;
      const job = jobs.parse(payload);
      if ('probe' in job) {
        await transaction(async (db) => {
          const state = await db.get<{ probe: string }>('talkSettings', 'mailProbe');
          if (state?.probe === job.probe)
            await db.set('talkSettings', 'mailProbe', {
              ...state,
              checked: new Date().toISOString(),
            });
        });
        return;
      }
      if (!mailEnabled()) throw new Error('MAIL_CONFIGURATION');
      if ('session' in job) await processSession(job, meta.messageId);
      else await processGuest(job);
    },
    {
      retry: (_error, meta) =>
        meta.deliveryCount >= 12
          ? { acknowledge: true }
          : { afterSeconds: Math.min(300, 5 * 2 ** (meta.deliveryCount - 1)) },
    },
  );
  return consume(req);
}
