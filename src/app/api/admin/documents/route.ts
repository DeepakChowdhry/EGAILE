import { letterSchema } from '@/lib/document-email';
import { z } from 'zod';
import { requirePermission, checkOrigin, readJson, safeError } from '@/server/auth';
import { businessDocument, documentProblem } from '@/lib/business-document';
import {
  canSend,
  openDocument,
  recentDocuments,
  saveDocument,
  removeDocument,
  sendDocument,
} from '@/server/business-documents';

const headers = { 'Cache-Control': 'private, no-store' };
const saved = { id: z.uuid(), version: z.int().positive() };
const action = z.union([
  z.strictObject({
    action: z.literal('save'),
    doc: businessDocument,
    previous: z.strictObject(saved).optional(),
  }),
  z.strictObject({ action: z.literal('delete'), ...saved }),
  z.strictObject({
    action: z.literal('send'),
    doc: businessDocument,
    letter: letterSchema,
    confirm: z.literal(true),
    requestId: z.uuid(),
  }),
]);
function problem(message: string, status = 422) {
  return Response.json({ message }, { status, headers });
}
export async function GET(req: Request) {
  try {
    await requirePermission('documents.manage');
    const params = new URL(req.url).searchParams;
    const id = params.get('id');
    if (id !== null) {
      if (!z.uuid().safeParse(id).success) throw new Error('INVALID_BODY');
      return Response.json(await openDocument(id), { headers });
    }
    const after = params.get('after') ?? undefined;
    if (after !== undefined && !z.uuid().safeParse(after).success) throw new Error('INVALID_BODY');
    return Response.json({ ...(await recentDocuments(after)), canSend: canSend() }, { headers });
  } catch (error) {
    return safeError(error);
  }
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await requirePermission('documents.manage');
    const input = action.safeParse(await readJson(req));
    if (!input.success) return problem('Check the document fields, dates and email address.');
    const data = input.data;
    if (data.action === 'delete') {
      await removeDocument(data.id, data.version);
      return Response.json({ removed: true }, { headers });
    }
    const { doc } = data;
    if (data.action === 'save')
      return Response.json(await saveDocument(doc, data.previous?.id, data.previous?.version), {
        headers,
      });
    const issue = documentProblem(doc);
    if (issue) return problem(issue);
    if (!canSend())
      return problem('Direct sending is unavailable. Download the email draft instead.', 503);
    const { makePdf } = await import('@/server/document-pdf');
    const pdf = await makePdf(doc);
    try {
      await sendDocument(data.letter, doc, pdf, data.requestId);
    } catch {
      return problem('Email could not be confirmed. Check delivery before trying again.', 502);
    }
    return Response.json({ accepted: true }, { headers });
  } catch (error) {
    return safeError(error);
  }
}
